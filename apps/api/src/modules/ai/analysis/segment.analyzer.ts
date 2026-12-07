import { evidenceContext } from "./analysis-evidence";
import { callGeminiJson } from "./analysis-gemini";
import { z } from "zod";
import { ServiceError } from "../../../platform/common/service-error";
import { analyzerSpec, validateResult } from "./analyzers";
import {
  riskChecklistSchema,
  riskTierSchema,
  type RiskChecklist,
  type RiskTier,
  type Transcript,
} from "./analysis.types";
import { IMMEDIATE_CRISIS_CLAUSE_IDS } from "./ongi-risk-v2";
import {
  STANDARD_LETTER_CATEGORIES,
  normalizeLetterCategories,
} from "../letter-categories";
import type { RagReference } from "../rag/rag.types";
const baseOutput = z
  .object({
    recommendation: z.enum([
      "reply_needed",
      "possibly_not_needed",
      "undetermined",
      "priority_review",
      "no_signal_detected",
    ]),
    confidence: z.number().int().min(0).max(100).nullable().optional(),
    summary: z.string().min(1).max(2000),
    evidence: z
      .array(
        z
          .object({
            segmentId: z.string().min(1),
            guidelineClauseId: z.string(),
            reason: z.string().trim().min(1).max(200).optional(),
            referenceId: z
              .string()
              .trim()
              .min(1)
              .max(120)
              .nullable()
              .optional(),
            referenceSummary: z
              .string()
              .trim()
              .min(1)
              .max(260)
              .nullable()
              .optional(),
          })
          .strict(),
      )
      .max(3),
  })
  .strict();
const riskOutput = z
  .object({
    checklist: riskChecklistSchema.optional(),
    riskTier: riskTierSchema.optional(),
    ...baseOutput.shape,
  })
  .strict();
const output = baseOutput;
const responseSchema = z.toJSONSchema(output);
delete responseSchema.$schema;
export interface SegmentPolicy {
  kind: "risk" | "replyNecessity";
  guideline: { version: string; clauses: { id: string; text: string }[] };
  instruction: string;
  analyzerVersion: string;
  promptVersion: string;
  extractKeywords?: boolean;
  ragReferences?: RagReference[];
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
  const { selected, restore } = evidenceContext(inputs);
  const schema =
    kind === "risk"
      ? riskOutput
      : policy.extractKeywords
        ? output.extend({
            keywords: z.array(z.string().trim().min(1).max(30)).max(5),
          })
        : output;
  const requestSchema =
    kind === "risk" || policy.extractKeywords
      ? z.toJSONSchema(schema)
      : JSON.parse(JSON.stringify(responseSchema));
  delete requestSchema.$schema;
  if (kind === "risk") {
    requestSchema.required = [
      "checklist",
      "riskTier",
      "recommendation",
      "confidence",
      "summary",
      "evidence",
    ];
  }
  if (policy.extractKeywords && requestSchema.properties?.keywords) {
    requestSchema.properties.keywords = {
      type: "array",
      items: {
        type: "string",
        enum: [...STANDARD_LETTER_CATEGORIES],
      },
      minItems: 1,
      maxItems: 3,
    };
  }
  requestSchema.properties.recommendation.enum =
    kind === "risk"
      ? ["priority_review", "no_signal_detected", "undetermined"]
      : ["reply_needed", "possibly_not_needed", "undetermined"];
  const ragReferences = policy.ragReferences ?? [];
  const riskIndicatorRefs = ragReferences.filter(
    (ref) => ref.polarity === "risk_indicator",
  );
  const riskIndicatorIds = riskIndicatorRefs.map((ref) => ref.id);
  requestSchema.properties.evidence.items.properties.segmentId.enum =
    selected.map((s) => s.id);
  requestSchema.properties.evidence.items.properties.guidelineClauseId.enum =
    guideline.clauses.map((c) => c.id);
  if (kind === "risk" && riskIndicatorIds.length > 0) {
    requestSchema.properties.evidence.items.properties.referenceId = {
      anyOf: [{ type: "string", enum: riskIndicatorIds }, { type: "null" }],
    };
    requestSchema.properties.evidence.items.properties.referenceSummary = {
      anyOf: [
        { type: "string", minLength: 1, maxLength: 240 },
        { type: "null" },
      ],
    };
    requestSchema.properties.evidence.items.required = [
      "segmentId",
      "guidelineClauseId",
      "reason",
      "referenceId",
      "referenceSummary",
    ];
  } else {
    delete requestSchema.properties.evidence.items.properties.referenceId;
    delete requestSchema.properties.evidence.items.properties.referenceSummary;
    requestSchema.properties.evidence.items.required = [
      "segmentId",
      "guidelineClauseId",
      "reason",
    ];
  }
  const raw = await callGeminiJson(
    {
      systemInstruction: {
        parts: [
          {
            text:
              instruction +
              " 판단을 직접 뒷받침하는 근거 문장만 최소한으로 선택하고, 본문 전체나 관련 없는 앞뒤 문장은 선택하지 마라. 각 근거 항목의 reason에는 해당 문장이 왜 그 조항의 근거인지 짧은 한 줄 설명(예: '삶에 대한 심한 무기력 표현', '순수 광고·판매 유도 문구')을 작성하라.\n" +
              (ragReferences.length
                ? "참고: 함께 제공되는 referenceKnowledge는 외부 공신력 가이드라인 및 연구 사례에서 검색된 참고 기준이다. 판단 시 문맥 비교용으로만 활용하고, 특히 polarity가 boundary_non_risk인 반례와 유사한 일상적 과장·비유·과거 회상·제3자 언급은 고위험으로 단정하지 마라. 최종 근거(segmentId)는 반드시 편지 원문 구간에서만 선택하며 의료적 진단명을 생성하지 마라." +
                  (riskIndicatorIds.length > 0
                    ? " 각 근거 항목의 referenceId에는 그 문장이 직접 해당하는 risk_indicator 참고 기준의 id 1개를 연결하고, 직접 해당하는 참고 기준이 없으면 null로 두라. referenceId를 연결한 경우 referenceSummary에는 그 외부 기준의 핵심 내용이 이 편지의 해당 문장에 어떻게 적용되는지 직원이 한눈에 이해할 수 있는 자연스러운 한국어 1~2문장(160자 이내)으로 요약하라(이 편지와 무관한 일반론·번역투 금지, referenceId가 null이면 referenceSummary도 null).\n"
                    : "\n")
                : "") +
              JSON.stringify(guideline),
          },
        ],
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
                ...(ragReferences.length
                  ? {
                      referenceKnowledge: ragReferences.map((ref) => ({
                        id: ref.id,
                        riskDomain: ref.riskDomain,
                        polarity: ref.polarity,
                        title: ref.title,
                        sourceOrg: ref.sourceOrg,
                        sourceTitle: ref.sourceTitle,
                        summary: ref.summary,
                        decisionPoint: ref.decisionPoint,
                        similarity: ref.similarity,
                      })),
                    }
                  : {}),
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
    },
    key,
    model,
    signal,
    fetcher,
  );
  let parsed: z.infer<typeof baseOutput> & {
    keywords?: string[];
    checklist?: RiskChecklist;
    riskTier?: RiskTier;
  };
  try {
    parsed = schema.parse(raw);
  } catch {
    throw new ServiceError("ANALYSIS_INVALID_OUTPUT");
  }
  const riskIndicatorIdSet = new Set(riskIndicatorIds);
  const evidence = parsed.evidence.map((item) =>
    restore({
      ...item,
      referenceId:
        item.referenceId && riskIndicatorIdSet.has(item.referenceId)
          ? item.referenceId
          : null,
    }),
  );
  if (
    ["reply_needed", "possibly_not_needed", "priority_review"].includes(
      parsed.recommendation,
    ) &&
    !evidence.length
  )
    throw new ServiceError("ANALYSIS_INVALID_EVIDENCE");
  const {
    keywords,
    checklist,
    riskTier: rawRiskTier,
    ...classification
  } = parsed;
  const confidence =
    parsed.recommendation === "undetermined"
      ? null
      : typeof parsed.confidence === "number"
        ? parsed.confidence
        : null;
  const normalizedRiskTier: RiskTier | undefined =
    kind !== "risk"
      ? undefined
      : parsed.recommendation !== "priority_review"
        ? rawRiskTier
          ? "none"
          : undefined
        : rawRiskTier && rawRiskTier !== "none"
          ? rawRiskTier
          : evidence.some((e) =>
                IMMEDIATE_CRISIS_CLAUSE_IDS.has(e.guidelineClauseId),
              )
            ? "immediate_crisis"
            : "mental_health_review";
  const linkedRefIds = new Set(
    evidence
      .map((item) => item.referenceId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  const exposedRagRefs =
    kind === "risk" && parsed.recommendation === "priority_review"
      ? riskIndicatorRefs.filter((ref) => linkedRefIds.has(ref.id))
      : [];
  const result = validateResult(
    kind,
    {
      ...classification,
      confidence,
      evidence,
      ...(normalizedRiskTier ? { riskTier: normalizedRiskTier } : {}),
      ...(kind === "risk" && checklist ? { checklist } : {}),
      ...(exposedRagRefs.length ? { ragReferences: exposedRagRefs } : {}),
    },
    inputs,
    spec,
  );
  return {
    analyzer: spec,
    result,
    ...(policy.extractKeywords
      ? { keywords: normalizeLetterCategories(keywords, true) }
      : {}),
  };
}
