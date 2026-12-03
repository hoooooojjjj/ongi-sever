import { createHash } from "node:crypto";
import { z } from "zod";

export const RAG_EMBEDDING_DIMENSION = 768;

export const ragSourceTypeSchema = z.enum([
  "official_guideline",
  "academic_case",
  "staff_confirmed_case",
]);

export const ragPolaritySchema = z.enum([
  "risk_indicator",
  "boundary_non_risk",
]);

export const riskKnowledgeSeedCardSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9-]+$/),
    source_type: ragSourceTypeSchema,
    risk_domain: z.string().trim().min(1).max(80),
    polarity: ragPolaritySchema,
    title: z.string().trim().min(1).max(80),
    source_org: z.string().trim().min(1).max(120),
    source_title: z.string().trim().min(1).max(240),
    source_url: z.url().nullable(),
    summary: z.string().trim().min(1).max(600),
    decision_point: z.string().trim().min(1).max(600),
    example_expressions: z
      .array(z.string().trim().min(1).max(300))
      .min(1)
      .max(10),
    counter_examples: z.array(z.string().trim().min(1).max(300)).max(10),
  })
  .strict();

export const riskKnowledgeSeedListSchema = z
  .array(riskKnowledgeSeedCardSchema)
  .min(1)
  .superRefine((cards, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < cards.length; i++) {
      if (seen.has(cards[i].id)) {
        ctx.addIssue({
          code: "custom",
          path: [i, "id"],
          message: `Duplicate knowledge card id: ${cards[i].id}`,
        });
      }
      seen.add(cards[i].id);
    }
  });

export type RiskKnowledgeSeedCard = z.infer<typeof riskKnowledgeSeedCardSchema>;

export const ragReferenceSchema = z
  .object({
    id: z.string().min(1).max(120),
    sourceType: ragSourceTypeSchema,
    riskDomain: z.string().min(1).max(80),
    polarity: ragPolaritySchema,
    title: z.string().min(1).max(80),
    sourceOrg: z.string().min(1).max(120),
    sourceTitle: z.string().min(1).max(240),
    sourceUrl: z.url().nullable().optional(),
    summary: z.string().min(1).max(600),
    decisionPoint: z.string().min(1).max(600),
    similarity: z.number().min(0).max(1),
  })
  .strict();

export type RagReference = z.infer<typeof ragReferenceSchema>;

export interface RagMatchRow {
  id: string;
  source_type: "official_guideline" | "academic_case" | "staff_confirmed_case";
  risk_domain: string;
  polarity: "risk_indicator" | "boundary_non_risk";
  title: string;
  source_org: string;
  source_title: string;
  source_url: string | null;
  summary: string;
  decision_point: string;
  example_expressions?: unknown;
  counter_examples?: unknown;
  similarity: number;
}

export function buildKnowledgeEmbeddingText(
  card: RiskKnowledgeSeedCard,
): string {
  const sections = [
    `[${card.risk_domain}] ${card.title}`,
    `구분: ${card.polarity === "risk_indicator" ? "고위험 우선 검토 신호" : "비위험 경계·오탐 주의 반례"}`,
    `요약: ${card.summary}`,
    `판단 포인트: ${card.decision_point}`,
    `대표 표현: ${card.example_expressions.join(" / ")}`,
  ];
  return sections.join("\n");
}

export function knowledgeCardHash(card: RiskKnowledgeSeedCard): string {
  return createHash("sha256").update(JSON.stringify(card)).digest("hex");
}

export function formatPgVector(values: readonly number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? Number(v.toFixed(8)) : 0)).join(",")}]`;
}
