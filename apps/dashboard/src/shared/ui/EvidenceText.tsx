/** Exact quotation matches only: never infer evidence from keywords or whole lines. */
export interface EvidencePosition {
  start: number;
  end: number;
  quote: string;
}
/** Map stored page-local Unicode offsets to the displayed text. */
export function evidencePositions(
  text: string,
  pages: { id: string; text: string }[],
  records: Record<string, unknown>[],
): EvidencePosition[] {
  const starts = new Map<string, number>();
  let cursor = 0;
  for (const page of pages) {
    const at = text.indexOf(page.text, cursor);
    if (at < 0) continue;
    starts.set(page.id, at);
    cursor = at + page.text.length;
  }
  return records.flatMap((record) => {
    const page = pages.find((p) => p.id === record.pageId);
    const base = page && starts.get(page.id);
    if (
      !page ||
      base === undefined ||
      typeof record.start !== "number" ||
      typeof record.end !== "number" ||
      !Number.isInteger(record.start) ||
      !Number.isInteger(record.end) ||
      record.start < 0 ||
      record.end <= record.start ||
      typeof record.quote !== "string"
    )
      return [];
    const chars = Array.from(page.text);
    if (chars.slice(record.start, record.end).join("") !== record.quote)
      return [];
    return [
      {
        start: base + chars.slice(0, record.start).join("").length,
        end: base + chars.slice(0, record.end).join("").length,
        quote: record.quote,
      },
    ];
  });
}
export function evidenceRanges(
  text: string,
  evidence: string[],
  positions?: EvidencePosition[],
) {
  const ranges: { start: number; end: number }[] = [];
  if (positions)
    ranges.push(
      ...positions.filter(
        (p) =>
          p.start >= 0 &&
          p.end > p.start &&
          text.slice(p.start, p.end) === p.quote,
      ),
    );
  else
    for (const quote of new Set(evidence.filter((value) => value.trim()))) {
      let at = text.indexOf(quote);
      while (at !== -1) {
        ranges.push({ start: at, end: at + quote.length });
        at = text.indexOf(quote, at + 1);
      }
    }
  const merged: typeof ranges = [];
  for (const range of ranges.sort(
    (a, b) => a.start - b.start || a.end - b.end,
  )) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end)
      previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}
export function EvidenceText({
  text,
  evidence = [],
  positions,
  numberedEvidence = false,
  analysisNotes = [],
  evidenceNotes = {},
}: {
  text: string;
  evidence?: string[];
  positions?: EvidencePosition[];
  numberedEvidence?: boolean;
  analysisNotes?: string[];
  evidenceNotes?: Record<string, string>;
}) {
  const ranges = evidenceRanges(text, evidence, positions);
  const firstHighlightedAt =
    numberedEvidence && analysisNotes.length > 0 ? ranges[0]?.start : undefined;
  let offset = 0;
  return (
    <article className="paper">
      {!text && (
        <p role="status">
          OCR 텍스트가 아직 없습니다. 처리 상태를 확인하거나 사본을 직접 읽어
          주세요.
        </p>
      )}
      {text.split("\n").map((line, index) => {
        const start = offset;
        const end = start + line.length;
        offset = end + 1;
        let cursor = start;
        const parts = [];
        for (const range of ranges.filter(
          (r) => r.start < end && r.end > start,
        )) {
          const from = Math.max(start, range.start),
            to = Math.min(end, range.end);
          parts.push(text.slice(cursor, from));
          parts.push(
            <mark
              className="evidence-highlight"
              key={from}
              data-evidence-number={
                numberedEvidence && from === range.start
                  ? (() => {
                      const quote = text.slice(range.start, range.end);
                      const number = evidence.findIndex(
                        (item) => item === quote,
                      );
                      return number >= 0 ? `근거 ${number + 1}` : undefined;
                    })()
                  : undefined
              }
            >
              {text.slice(from, to)}
            </mark>,
          );
          cursor = to;
        }
        parts.push(text.slice(cursor, end));
        const linkedNotes = ranges
          .filter((range) => range.start >= start && range.start < end)
          .map((range) => evidenceNotes[text.slice(range.start, range.end)])
          .filter((note): note is string => !!note);
        return (
          <div className="paper-line" key={index}>
            <p>{parts}</p>
            {firstHighlightedAt !== undefined &&
              firstHighlightedAt >= start &&
              firstHighlightedAt < end && (
                <div className="document-analysis-note">
                  <strong>AI 분석</strong>
                  <span>{analysisNotes.join(" · ")}</span>
                </div>
              )}
            {linkedNotes.map((note, noteIndex) => (
              <div
                className="document-analysis-note"
                key={`${index}:${noteIndex}`}
              >
                <strong>AI 분석</strong>
                <span>{note}</span>
              </div>
            ))}
          </div>
        );
      })}
    </article>
  );
}
