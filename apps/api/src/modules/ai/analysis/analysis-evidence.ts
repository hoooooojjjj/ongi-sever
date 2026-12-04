import { ServiceError } from "../../../platform/common/service-error";
import type { Transcript } from "./analysis.types";
export function evidenceContext(inputs: Transcript[]) {
  const pages = inputs.flatMap((i) => i.pages);
  const segments = pages.flatMap((page) => {
    const result: {
      id: string;
      pageId: string;
      quote: string;
      start: number;
      end: number;
    }[] = [];
    for (const match of page.text.matchAll(/[^\r\n]+/gu)) {
      // A paragraph may contain the whole letter. Give the model individual
      // sentences to select, retaining exact Unicode offsets into the source.
      for (const sentence of new Intl.Segmenter("ko", {
        granularity: "sentence",
      }).segment(match[0])) {
        const leading =
          sentence.segment.length - sentence.segment.trimStart().length;
        const chars = Array.from(sentence.segment.trim());
        const start = Array.from(
          page.text.slice(0, match.index + sentence.index + leading),
        ).length;
        for (let i = 0; i < chars.length; i += 400) {
          const quote = chars.slice(i, i + 400).join("");
          if (!quote.trim()) continue;
          result.push({
            id: `${page.pageId}:${start + i}`,
            pageId: page.pageId,
            quote,
            start: start + i,
            end: start + i + Array.from(quote).length,
          });
        }
      }
    }
    return result;
  });
  const selected = segments.map((segment, index) => ({
    ...segment,
    source: inputs.find((i) =>
      i.pages.some((p) => p.pageId === segment.pageId),
    )!.ref.role,
    id: `S${index + 1}`,
  }));
  const restore = (e: {
    segmentId: string;
    guidelineClauseId: string;
    reason?: string;
    referenceId?: string | null;
    referenceSummary?: string | null;
  }) => {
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
    const reason = e.reason?.trim();
    const referenceId = e.referenceId?.trim();
    const referenceSummary = e.referenceSummary?.trim();
    return {
      quote,
      guidelineClauseId: e.guidelineClauseId,
      pageId: segment.pageId,
      source: segment.source,
      start: Array.from(page.text.slice(0, start)).length,
      end: Array.from(page.text.slice(0, end)).length,
      ...(reason ? { reason } : {}),
      ...(referenceId ? { referenceId } : {}),
      ...(referenceId && referenceSummary ? { referenceSummary } : {}),
    };
  };
  return { pages, selected, restore };
}
