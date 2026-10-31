import { callGemini, PROMPT_VERSION } from "./gemini";
import { randomUUID } from "node:crypto";
import { Config } from "./config";
import { OcrProvider, OcrResult, Region, ServiceError } from "./types";
export class MockOcrProvider implements OcrProvider {
  async recognize(_image: Buffer, pageId: string): Promise<OcrResult> {
    return {
      provider: "mock",
      providerVersion: "synthetic-v1",
      text: "[MOCK] 합성 테스트 문장입니다.",
      regions: [
        {
          id: pageId + ":r1",
          text: "[MOCK] 합성 테스트 문장입니다.",
          confidence: null,
          vertices: [],
          lineBreak: true,
          needsReview: true,
        },
      ],
      quality: "needs_review",
      warnings: ["MOCK_NOT_TRANSCRIPTION"],
      coordinateSpace: "processed_image_pixels",
    };
  }
}
export function providerFailure(status: number, code?: string): ServiceError {
  if (status === 401 || status === 403 || code === "0002")
    return new ServiceError("PROVIDER_AUTH");
  if (["0001", "0011", "0021", "0022", "0028", "1021"].includes(code ?? ""))
    return new ServiceError("PROVIDER_CONFIG_OR_INPUT");
  if (code === "0023") return new ServiceError("PROVIDER_QUOTA");
  if (status === 429 || code === "0025")
    return new ServiceError("PROVIDER_RATE_LIMIT", true);
  if (status >= 500 || ["0500", "0501", "1022"].includes(code ?? ""))
    return new ServiceError("PROVIDER_UNAVAILABLE", true);
  return new ServiceError("PROVIDER_REJECTED");
}
// Only normalized fields leave this adapter. Never log the raw response/message.
export function normalizeClova(body: any, pageId: string): OcrResult {
  const image = body?.images?.[0];
  if (
    body?.version !== "V2" ||
    !Array.isArray(body?.images) ||
    body.images.length !== 1 ||
    !image
  )
    throw new ServiceError("PROVIDER_BAD_RESPONSE");
  if (image.inferResult !== "SUCCESS")
    throw new ServiceError(
      image.inferResult === "ERROR"
        ? "PROVIDER_RECOGNITION_ERROR"
        : "PROVIDER_RECOGNITION_FAILED",
      image.inferResult === "ERROR",
    );
  if (!Array.isArray(image.fields))
    throw new ServiceError("PROVIDER_BAD_RESPONSE");
  const regions: Region[] = image.fields.map((f: any, i: number) => {
    if (typeof f.inferText !== "string")
      throw new ServiceError("PROVIDER_BAD_RESPONSE");
    const confidence =
      typeof f.inferConfidence === "number" &&
      f.inferConfidence >= 0 &&
      f.inferConfidence <= 1
        ? f.inferConfidence
        : null;
    const vertices = Array.isArray(f.boundingPoly?.vertices)
      ? f.boundingPoly.vertices
      : [];
    if (
      vertices.some((v: any) => !Number.isFinite(v.x) || !Number.isFinite(v.y))
    )
      throw new ServiceError("PROVIDER_BAD_RESPONSE");
    return {
      id: pageId + ":r" + (i + 1),
      text: f.inferText,
      confidence,
      vertices: vertices.map((v: any) => ({ x: v.x, y: v.y })),
      lineBreak: f.lineBreak === true,
      needsReview: confidence === null || confidence < 0.8 || !vertices.length,
    };
  });
  const text = regions
    .map(
      (r, i) =>
        r.text + (i === regions.length - 1 ? "" : r.lineBreak ? "\n" : " "),
    )
    .join("");
  return {
    provider: "clova",
    providerVersion: "General-V2",
    text,
    regions,
    quality: !text.trim()
      ? "no_text_detected"
      : regions.some((r) => r.needsReview)
        ? "needs_review"
        : "unverified",
    warnings: !text.trim() ? ["NO_TEXT_DETECTED_NOT_EMPTY_LETTER"] : [],
    coordinateSpace: "processed_image_pixels",
  };
}
export class ClovaOcrProvider implements OcrProvider {
  constructor(
    private c: Config,
    private fetcher: typeof fetch = fetch,
  ) {}
  async recognize(image: Buffer, pageId: string): Promise<OcrResult> {
    try {
      const res = await this.fetcher(this.c.CLOVA_INVOKE_URL, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(this.c.CLOVA_TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "X-OCR-SECRET": this.c.CLOVA_SECRET,
        },
        body: JSON.stringify({
          version: "V2",
          requestId: randomUUID(),
          timestamp: Date.now(),
          lang: "ko",
          images: [
            { format: "png", name: pageId, data: image.toString("base64") },
          ],
          enableTableDetection: false,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.code)
        throw providerFailure(res.status, String(body?.code ?? ""));
      return normalizeClova(body, pageId);
    } catch (e) {
      if (e instanceof ServiceError) throw e;
      throw new ServiceError(
        e instanceof Error && ["TimeoutError", "AbortError"].includes(e.name)
          ? "PROVIDER_TIMEOUT"
          : "PROVIDER_NETWORK",
        true,
      );
    }
  }
}

// Final text has no word-level alignment to CLOVA polygons. Preserve those only in sourceOcr.
export class ClovaGeminiOcrProvider implements OcrProvider {
  private clova: ClovaOcrProvider;
  constructor(
    private c: Config,
    private fetcher: typeof fetch = fetch,
  ) {
    this.clova = new ClovaOcrProvider(c, fetcher);
  }
  async recognize(image: Buffer, pageId: string): Promise<OcrResult> {
    const draft = await this.clova.recognize(image, pageId);
    // Even an empty CLOVA draft is passed with the image; Gemini may read missed handwriting.
    const final = await callGemini(
      {
        model: this.c.GEMINI_MODEL,
        key: this.c.GEMINI_API_KEY,
        timeoutMs: this.c.GEMINI_TIMEOUT_MS,
        maxOutputTokens: this.c.GEMINI_MAX_OUTPUT_TOKENS,
      },
      image,
      draft.text,
      this.fetcher,
    );
    const { text, uncertain } = final.output;
    const warnings = [
      "LLM_TRANSCRIPTION_UNVERIFIED",
      "FINAL_TEXT_WITHOUT_BOUNDING_BOXES",
    ];
    if (uncertain.length || text.includes("[판독불가]"))
      warnings.push("UNCERTAIN_TRANSCRIPTION");
    if (!text.trim()) warnings.push("NO_TEXT_DETECTED_NOT_EMPTY_LETTER");
    return {
      provider: "clova_gemini",
      providerVersion: `General-V2+${final.modelVersion ?? this.c.GEMINI_MODEL}`,
      promptVersion: PROMPT_VERSION,
      text,
      uncertain,
      sourceOcr: draft,
      regions: text
        .split("\n")
        .filter((line) => line.trim())
        .map((line, i) => ({
          id: `${pageId}:r${i + 1}`,
          text: line,
          confidence: null,
          vertices: [],
          lineBreak: true,
          needsReview: true,
        })),
      quality: "needs_review",
      warnings,
      coordinateSpace: "processed_image_pixels",
    };
  }
}
export function createOcrProvider(
  c: Config,
  fetcher: typeof fetch = fetch,
): OcrProvider {
  if (c.OCR_PROVIDER === "mock") return new MockOcrProvider();
  if (c.OCR_PROVIDER === "clova") return new ClovaOcrProvider(c, fetcher);
  return new ClovaGeminiOcrProvider(c, fetcher);
}
