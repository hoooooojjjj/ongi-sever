import type { MvpDocument, MvpRun } from "@ongi/contracts";

export interface AnalysisDeferralItem {
  kind: "risk" | "replyNecessity";
  label: string;
  statusLabel: string;
  deferred: boolean;
  summary: string;
}

export interface UndeterminedDetails {
  items: AnalysisDeferralItem[];
  hasUncertainOcr: boolean;
}

function recommendationLabel(
  kind: "risk" | "replyNecessity",
  recommendation?: string,
): string {
  if (kind === "risk") {
    if (recommendation === "priority_review") return "고위험 의심";
    if (recommendation === "no_signal_detected") return "위험 신호 미검출";
    if (recommendation === "undetermined") return "판단 유보";
  } else {
    if (recommendation === "reply_needed") return "답장 필요";
    if (recommendation === "possibly_not_needed") return "답장 불필요 검토";
    if (recommendation === "undetermined") return "판단 유보";
  }
  return "확인 필요";
}

export function buildUndeterminedDetails(
  document?: MvpDocument,
  runs?: MvpRun[],
): UndeterminedDetails {
  const items: AnalysisDeferralItem[] = [];
  if (document && runs?.length) {
    for (const kind of ["risk", "replyNecessity"] as const) {
      const matching = runs.filter(
        (run) =>
          run.documentId === document.id &&
          run.kind === kind &&
          run.status === "completed" &&
          run.output?.result,
      );
      const latest = matching[matching.length - 1];
      if (!latest?.output?.result) continue;
      const recommendation = latest.output.result.recommendation;
      const summary = (latest.output.result.summary ?? "").trim();
      items.push({
        kind,
        label: kind === "risk" ? "고위험 신호 분석" : "답장 필요성 분석",
        statusLabel: recommendationLabel(kind, recommendation),
        deferred: recommendation === "undetermined",
        summary,
      });
    }
  }
  const hasUncertainOcr = Boolean(
    document?.pages.some(
      (page) =>
        page.warnings?.includes("UNCERTAIN_TRANSCRIPTION") ||
        (page.uncertain?.length ?? 0) > 0 ||
        page.text.includes("[판독불가]"),
    ),
  );
  return { items, hasUncertainOcr };
}

export function resolveDisplayConfidence(
  fallbackConfidence: number | null | undefined,
  document?: MvpDocument,
  runs?: MvpRun[],
): number | null {
  const values: number[] = [];
  if (document && runs?.length) {
    for (const kind of ["risk", "replyNecessity"] as const) {
      const matching = runs.filter(
        (run) =>
          run.documentId === document.id &&
          run.kind === kind &&
          run.status === "completed" &&
          run.output?.result,
      );
      const latest = matching[matching.length - 1];
      const value = latest?.output?.result?.confidence;
      if (typeof value === "number" && Number.isFinite(value)) {
        values.push(value);
      }
    }
  }
  if (values.length) {
    const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
    return Math.min(99, Math.round(avg));
  }
  if (
    typeof fallbackConfidence === "number" &&
    Number.isFinite(fallbackConfidence)
  ) {
    return Math.min(99, Math.round(fallbackConfidence));
  }
  return null;
}
