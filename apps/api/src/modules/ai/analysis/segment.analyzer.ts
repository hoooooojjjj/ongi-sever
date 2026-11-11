import { z } from "zod";
import { ServiceError } from "../../../platform/common/service-error";
import { analyzerSpec, validateResult } from "./analyzers";
import type { Transcript } from "./analysis.types";
const output = z
  .object({
    recommendation: z.enum([
      "reply_needed",
      "possibly_not_needed",
      "undetermined",
      "priority_review",
      "no_signal_detected",
    ]),
    summary: z.string().min(1).max(2000),
    evidence: z
      .array(
        z
          .object({
            segmentId: z.string().min(1),
            guidelineClauseId: z.string(),
          })
          .strict(),
      )
      .max(3),
  })
  .strict();
const responseSchema = z.toJSONSchema(output);
delete responseSchema.$schema;
export interface SegmentPolicy {
  kind: "risk" | "replyNecessity";
  guideline: { version: string; clauses: { id: string; text: string }[] };
  instruction: string;
  analyzerVersion: string;
  promptVersion: string;
}
export async function judgeSegments(
  policy: SegmentPolicy,
  inputs: Transcript[],
  key: string,
  model: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  const { kind, guideline, instruction } = policy;
  const spec = analyzerSpec({
    definition: {
      analyzerVersion: policy.analyzerVersion,
      guidelineVersion: guideline.version,
      promptVersion: policy.promptVersion,
      model,
      clauses: guideline.clauses,
    },
    analyze: async () => null,
  })!;
  const pages = inputs.flatMap((i) => i.pages);
  if (pages.reduce((n, p) => n + Array.from(p.text).length, 0) > 20000)
    throw new ServiceError("ANALYSIS_INPUT_LIMIT");
  if (!pages.some((p) => p.text.replace(/\[판독불가\]/g, "").trim())) {
    if (kind === "risk")
      return {
        analyzer: spec,
        result: validateResult(
          "risk",
          {
            recommendation: "undetermined",
            summary: "입력 내용을 읽을 수 없어 직원 확인이 필요합니다.",
            confidence: null,
            evidence: [],
          },
          inputs,
          spec,
        ),
      };
    throw new ServiceError("INPUT_UNREADABLE");
  }
  // Keep exact source ranges; the model selects IDs rather than rewriting quotations.
  const segments = pages.flatMap((page) => {
    const result: {
      id: string;
      pageId: string;
      quote: string;
      start: number;
      end: number;
    }[] = [];
    for (const match of page.text.matchAll(/[^\r\n]+/gu)) {
      const chars = Array.from(match[0]);
      let start = Array.from(page.text.slice(0, match.index)).length;
      for (let i = 0; i < chars.length; i += 400) {
        const quote = chars.slice(i, i + 400).join("");
        if (quote.trim())
          result.push({
            id: `${page.pageId}:${start}`,
            pageId: page.pageId,
            quote,
            start,
            end: start + Array.from(quote).length,
          });
        start += Array.from(quote).length;
      }
    }
    return result;
  });
  const selected = segments.map((segment, index) => ({
    ...segment,
    id: `S${index + 1}`,
  }));
  const requestSchema = JSON.parse(JSON.stringify(responseSchema));
  requestSchema.properties.recommendation.enum =
    kind === "risk"
      ? ["priority_review", "no_signal_detected", "undetermined"]
      : ["reply_needed", "possibly_not_needed", "undetermined"];
  requestSchema.properties.evidence.items.properties.segmentId.enum =
    selected.map((s) => s.id);
  requestSchema.properties.evidence.items.properties.guidelineClauseId.enum =
    guideline.clauses.map((c) => c.id);
  let response: Response;
  try {
    response = await fetcher(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: instruction + "\n" + JSON.stringify(guideline) }],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: JSON.stringify({
                    pages: pages.map((p) => ({
                      pageId: p.pageId,
                      segments: selected
                        .filter((s) => s.pageId === p.pageId)
                        .map((s) => ({ segmentId: s.id, text: s.quote })),
                      quality: p.quality,
                      warnings: p.warnings,
                      uncertain: p.uncertain,
                    })),
                  }),
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 2048,
            responseMimeType: "application/json",
            responseJsonSchema: requestSchema,
          },
        }),
      },
    );
  } catch {
    throw new ServiceError(
      signal.aborted ? "ANALYSIS_TIMEOUT" : "ANALYSIS_NETWORK",
    );
  }
  if (!response.ok)
    throw new ServiceError(
      response.status === 401 || response.status === 403
        ? "ANALYSIS_AUTH"
        : response.status === 429
          ? "ANALYSIS_RATE_OR_QUOTA"
          : "ANALYSIS_PROVIDER_ERROR",
    );
  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new ServiceError("ANALYSIS_INVALID_OUTPUT");
  }
  if (signal.aborted) throw new ServiceError("ANALYSIS_TIMEOUT");
  if (
    data.candidates?.length !== 1 ||
    data.candidates[0].finishReason !== "STOP"
  )
    throw new ServiceError("ANALYSIS_BLOCKED_OR_TRUNCATED");
  let parsed: z.infer<typeof output>;
  try {
    parsed = output.parse(
      JSON.parse(
        data.candidates[0].content.parts
          .filter((p: any) => !p.thought && typeof p.text === "string")
          .map((p: any) => p.text)
          .join(""),
      ),
    );
  } catch {
    throw new ServiceError("ANALYSIS_INVALID_OUTPUT");
  }
  const evidence = parsed.evidence.map((e) => {
    const segment = selected.find((s) => s.id === e.segmentId);
    if (!segment) throw new ServiceError("ANALYSIS_EVIDENCE_SEGMENT_UNKNOWN");
    const page = pages.find((p) => p.pageId === segment.pageId)!;
    if (segment.quote.includes("[판독불가]"))
      throw new ServiceError("ANALYSIS_UNCERTAIN_EVIDENCE");
    const quote = segment.quote;
    const start = Array.from(page.text).slice(0, segment.start).join("").length;
    const end = start + quote.length;
    // Any overlap with model-reported uncertain source text invalidates the evidence.
    for (const u of page.uncertain) {
      if (!u.quote) continue;
      let at = page.text.indexOf(u.quote);
      while (at !== -1) {
        if (start < at + u.quote.length && end > at)
          throw new ServiceError("ANALYSIS_UNCERTAIN_EVIDENCE");
        at = page.text.indexOf(u.quote, at + 1);
      }
    }
    return {
      quote,
      guidelineClauseId: e.guidelineClauseId,
      pageId: segment.pageId,
      source: "incoming" as const,
      start: Array.from(page.text.slice(0, start)).length,
      end: Array.from(page.text.slice(0, end)).length,
    };
  });
  if (
    ["reply_needed", "possibly_not_needed", "priority_review"].includes(
      parsed.recommendation,
    ) &&
    !evidence.length
  )
    throw new ServiceError("ANALYSIS_INVALID_EVIDENCE");
  if (
    kind === "risk" &&
    parsed.recommendation === "no_signal_detected" &&
    pages.some((p) => p.text.includes("[판독불가]") || p.uncertain.length > 0)
  ) {
    parsed.recommendation = "undetermined";
    parsed.summary =
      "판독 불가·불확실 구간이 남아 있어 신호 미검출로 확정할 수 없습니다. 직원 확인이 필요합니다.";
  }
  const result = validateResult(
    kind,
    { ...parsed, confidence: null, evidence },
    inputs,
    spec,
  );
  return { analyzer: spec, result };
}
