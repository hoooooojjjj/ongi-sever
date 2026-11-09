import { createHash } from "node:crypto";
import { z } from "zod";
import { ServiceError } from "../../../platform/common/service-error";
import {
  AnalysisKind,
  Analyzer,
  AnalyzerSpec,
  resultSchemas,
  Transcript,
} from "./analysis.types";
// PostgreSQL JSONB reorders object keys. Fingerprints must survive DB round trips.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, v]) => [key, canonical(v)]),
    );
  return value;
}
export const hash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
const definition = z
  .object({
    analyzerVersion: z.string().min(1).max(128),
    guidelineVersion: z.string().min(1).max(128),
    promptVersion: z.string().min(1).max(128),
    model: z.string().min(1).max(128).nullable(),
    clauses: z
      .array(
        z
          .object({
            id: z.string().min(1).max(128),
            text: z.string().min(1).max(10000),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();
export function analyzerSpec(analyzer?: Analyzer): AnalyzerSpec | null {
  if (!analyzer) return null;
  const d = definition.parse(analyzer.definition);
  const clauses = [...d.clauses].sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(clauses.map((c) => c.id)).size !== clauses.length)
    throw new Error("Duplicate guideline clause IDs");
  return {
    analyzerVersion: d.analyzerVersion,
    guidelineVersion: d.guidelineVersion,
    guidelineHash: hash(clauses),
    promptVersion: d.promptVersion,
    model: d.model,
    clauseIds: clauses.map((c) => c.id),
  };
}
export function validateResult(
  kind: AnalysisKind,
  output: unknown,
  inputs: Transcript[],
  spec: AnalyzerSpec,
) {
  const parsed = resultSchemas[kind].safeParse(output);
  const invalid = () => new ServiceError("ANALYSIS_INVALID_OUTPUT");
  if (!parsed.success) throw invalid();
  const result = parsed.data;
  const evidence = [
    ...result.evidence,
    ...("checks" in result ? result.checks.flatMap((c) => c.evidence) : []),
  ];
  for (const e of evidence) {
    const source = inputs.find((i) => i.ref.role === e.source);
    const page = source?.pages.find((p) => p.pageId === e.pageId);
    if (
      !page ||
      (kind !== "rewrite" && e.source !== "incoming") ||
      !spec.clauseIds.includes(e.guidelineClauseId) ||
      e.end <= e.start ||
      e.end > Array.from(page.text).length ||
      Array.from(page.text).slice(e.start, e.end).join("") !== e.quote ||
      e.quote.includes("[판독불가]")
    )
      throw invalid();
  }
  if (
    ["priority_review", "possibly_not_needed", "rewrite_review"].includes(
      result.recommendation,
    ) &&
    evidence.length === 0
  )
    throw invalid();
  if ("checks" in result) {
    const checked = result.checks.map((c) => c.criterionId);
    if (
      checked.length !== spec.clauseIds.length ||
      new Set(checked).size !== checked.length ||
      checked.some((id) => !spec.clauseIds.includes(id))
    )
      throw invalid();
    if (
      result.recommendation === "pass_suggested" &&
      result.checks.some((c) =>
        ["unknown", "needs_revision"].includes(c.status),
      )
    )
      throw invalid();
  }
  return result;
}
export function jobStatus(tasks: { status: string }[]) {
  if (tasks.some((t) => t.status === "running")) return "running";
  if (tasks.some((t) => t.status === "queued"))
    return tasks.every((t) => t.status === "queued") ? "queued" : "running";
  if (tasks.every((t) => t.status === "completed")) return "completed";
  if (tasks.some((t) => t.status === "completed")) return "partial_completed";
  if (tasks.some((t) => t.status === "failed")) return "failed";
  return "blocked";
}
