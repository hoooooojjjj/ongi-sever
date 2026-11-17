import { usePrototype } from "./PrototypeContext";
import { latestMvp } from "./api-service";
import { apiMode } from "./api-mode";
export function MvpAnalysisPanel({ id }: { id: string }) {
  usePrototype();
  if (!apiMode() || !latestMvp) return null;
  const docs = latestMvp.documents.filter(
    (d) => d.letterId === id || d.replyId === id,
  );
  const ids = new Set(docs.map((d) => d.id));
  const runs = latestMvp.runs.filter((r) => ids.has(r.documentId));
  const labels = {
    ocr: "텍스트 추출",
    risk: "고위험 검토",
    replyNecessity: "답장 필요성",
    rewrite: "재작성 검수",
  };
  return (
    <section>
      <h3>처리 결과 · 임시 가이드 기준</h3>
      {runs.map((run) => (
        <details key={run.id}>
          <summary>
            {labels[run.kind]} · {run.status}{" "}
            {run.output?.result.recommendation}
          </summary>
          {run.error && <p role="alert">{run.error}</p>}
          <p>{run.output?.result.summary}</p>
          {run.output?.result.checks?.map((c) => (
            <p key={c.criterionId}>
              {c.criterionId} · {c.status} · {c.explanation}
            </p>
          ))}
          {run.output?.result.evidence.map((e, index) => (
            <blockquote key={index}>
              {String(e.source) === "incoming" ? "원 사연" : "답장"} · “
              {String(e.quote)}”
            </blockquote>
          ))}
        </details>
      ))}
    </section>
  );
}
