/** Exact quotation matches only: never infer evidence from keywords or whole lines. */
export interface EvidencePosition {
  start: number;
  end: number;
  quote: string;
}
export interface EvidenceNote {
  title: string;
  text?: string;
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
  for (const quote of new Set(evidence.filter((value) => value.trim()))) {
    // Keep a stored offset authoritative for repeated phrases, but still show
    // an exact quote when OCR offsets are absent or could not be mapped.
    if (ranges.some((range) => text.slice(range.start, range.end) === quote))
      continue;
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
function renderPlainSegment(segment: string, keyPrefix: string) {
  if (!segment.includes("[판독불가]")) return segment;
  return segment.split(/(\[판독불가\])/g).map((chunk, i) =>
    chunk === "[판독불가]" ? (
      <span
        className="evidence-unreadable"
        key={`${keyPrefix}:u:${i}`}
        title="OCR이 글씨를 판독하지 못한 구간"
      >
        [판독불가]
      </span>
    ) : (
      chunk
    ),
  );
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
  evidenceNotes?: Record<string, string | EvidenceNote | EvidenceNote[]>;
}) {
  const ranges = evidenceRanges(text, evidence, positions);
  const alignedSignals =
    numberedEvidence && analysisNotes.length === evidence.length;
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
          parts.push(
            renderPlainSegment(text.slice(cursor, from), `${index}:${cursor}`),
          );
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
        parts.push(
          renderPlainSegment(text.slice(cursor, end), `${index}:${cursor}`),
        );
        const linkedNotes = ranges
          .filter((range) => range.start >= start && range.start < end)
          .flatMap((range) => {
            const quote = text.slice(range.start, range.end);
            const number = evidence.indexOf(quote) + 1;
            const linked = evidenceNotes[quote];
            const notes = linked
              ? Array.isArray(linked)
                ? linked
                : [linked]
              : alignedSignals && number > 0 && analysisNotes[number - 1]
                ? [{ title: analysisNotes[number - 1] }]
                : range === ranges[0] && analysisNotes.length > 0
                  ? [{ title: "AI 분석", text: analysisNotes.join(" · ") }]
                  : numberedEvidence && number > 0
                    ? [
                        {
                          title: "개별 근거 설명 없음",
                          text: "분석 결과에 이 구절의 설명이 저장되지 않았습니다. 원문을 직접 확인해 주세요.",
                        },
                      ]
                    : [];
            return notes.map((note) => ({
              number,
              note:
                typeof note === "string"
                  ? { title: "AI 분석", text: note }
                  : note,
            }));
          });
        const lineEvidenceNumbers = numberedEvidence
          ? [
              ...new Set(
                ranges
                  .filter((range) => range.start >= start && range.start < end)
                  .map((range) =>
                    evidence.indexOf(text.slice(range.start, range.end)),
                  )
                  .filter((number) => number >= 0)
                  .map((number) => number + 1),
              ),
            ]
          : [];
        return (
          <div className="paper-line" key={index}>
            <div className="paper-line-content">
              <p>{parts}</p>
              {lineEvidenceNumbers.map((number) => (
                <span className="paper-evidence-number" key={number}>
                  근거 {number}
                </span>
              ))}
            </div>
            {linkedNotes.map(({ number, note }, noteIndex) => (
              <div
                className="document-analysis-note"
                key={`${index}:${noteIndex}`}
              >
                <div className="document-analysis-note-heading">
                  {number > 0 && (
                    <strong className="document-evidence-badge">
                      근거 {number}
                    </strong>
                  )}
                  <strong className="document-evidence-title">
                    {note.title}
                  </strong>
                </div>
                {note.text && <p>{note.text}</p>}
              </div>
            ))}
          </div>
        );
      })}
    </article>
  );
}
