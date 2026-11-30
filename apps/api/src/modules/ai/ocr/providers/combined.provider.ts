import {
  callGemini,
  normalizeExtractedAddress,
  PROMPT_VERSION,
} from "./gemini.client";
import { ClovaOcrProvider } from "./clova.provider";
import { OcrConfig } from "../ocr.config";
import { OcrProvider, OcrResult } from "../ocr.types";
import { normalizeLetterCategories } from "../../letter-categories";
// Final text has no word-level alignment to CLOVA polygons. Preserve those only in sourceOcr.
export class ClovaGeminiOcrProvider implements OcrProvider {
  private clova: ClovaOcrProvider;
  constructor(
    private c: OcrConfig,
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
    const { uncertain } = final.output;
    const { senderAddress, senderPostalCode } = normalizeExtractedAddress(
      final.output.senderAddress,
      final.output.senderPostalCode,
    );
    let text = final.output.text;
    if (senderAddress) {
      const compactText = text.replace(/\s+/g, "");
      const compactAddress = senderAddress.replace(/\s+/g, "");
      const suffix = senderPostalCode
        ? `${senderAddress}(${senderPostalCode})`
        : senderAddress;
      if (!compactText.includes(compactAddress)) {
        text = text.trim() ? `${text.trimEnd()}\n${suffix}` : suffix;
      } else if (senderPostalCode && !compactText.includes(senderPostalCode)) {
        text = `${text.trimEnd()} (${senderPostalCode})`;
      }
    }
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
      keywords: normalizeLetterCategories(
        final.output.keywords,
        text.trim().length > 0,
      ),
      senderAddress,
      senderPostalCode,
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
