import { useState } from "react";
import type { Letter, Reply } from "../prototype/model";
import { statusLabels } from "../prototype/model";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { latestMvp } from "../prototype/api-service";
import { apiMode } from "../prototype/api-mode";
import { mvpGuidelineItems } from "../prototype/mvp-guidelines";
import { guidelineItems } from "../prototype/fixtures";
import { Button, Field, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import { evidencePositions } from "../../shared/ui/EvidenceText";
type Decision = "pass" | "revision" | "reject";
export function ReplyReviewDetail({
  reply: r,
  letter: l,
  onBack,
  next,
  previous,
  following,
  onProcessed,
}: {
  reply: Reply;
  letter?: Letter;
  onBack: () => void;
  next: (offset: number) => void;
  previous: boolean;
  following: boolean;
  onProcessed: () => void;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [decision, setDecision] = useState<Decision>();
  const [modal, setModal] = useState(false);
  const [memo, setMemo] = useState(r.memo);
  const [message, setMessage] = useState("");
  const [evaluation, setEvaluation] = useState<(boolean | undefined)[]>(
    Array(4).fill(undefined),
  );
  const unreadable =
    r.recommendation === "unreadable" ||
    ["failed", "unreadable"].includes(r.processing.ocrStatus);
  const manual = unreadable || r.processing.aiStatus !== "completed";
  const editable = r.status === "review";
  const docs =
    latestMvp?.documents
      .filter((d) => d.replyId === r.id && d.version === r.version)
      .map((d) => d.id) ?? [];
  const result = latestMvp?.runs.find(
    (run) =>
      run.kind === "rewrite" &&
      docs.includes(run.documentId) &&
      run.status === "completed",
  )?.output?.result;
  const evidenceRecords =
    result?.evidence
      .filter(
        (e) =>
          typeof e.quote === "string" &&
          ["reply", "incoming"].includes(String(e.source)),
      )
      .map((e) => ({ quote: String(e.quote), source: String(e.source) })) ??
    r.evidence.map((quote) => ({
      quote,
      source: r.text.includes(quote) ? "reply" : "incoming",
    }));
  const replyEvidence = [
    ...new Set(
      evidenceRecords.filter((e) => e.source === "reply").map((e) => e.quote),
    ),
  ];
  const replyDocument = latestMvp?.documents.find(
    (d) => d.replyId === r.id && d.version === r.version,
  );
  const incomingDocument = latestMvp?.documents.find(
    (d) => d.id === replyDocument?.originalDocumentId,
  );
  const incomingEvidence = [
    ...new Set(
      evidenceRecords
        .filter((e) => e.source === "incoming")
        .map((e) => e.quote),
    ),
  ];
  const checks = apiMode() ? mvpGuidelineItems : guidelineItems.slice(0, 4);
  const ready = !manual || evaluation.every((v) => v !== undefined);
  async function save() {
    if (!decision) return;
    const ok = await task.run(() =>
      data.reviewReply({
        ids: [r.id],
        decision,
        memo,
        message,
        issues: decision === "revision" ? ["기타 (간단한 것)"] : [],
        evaluation: manual ? (evaluation as boolean[]) : [],
        manualReview: manual,
        versions: { [r.id]: r.version },
      }),
    );
    if (ok) {
      setModal(false);
      onProcessed();
    }
  }
  return (
    <div className="review-detail reply-detail">
      <nav className="review-crumb">
        <button onClick={onBack}>답장 검수</button>
        <span>› #{r.letterId} 답장</span>
      </nav>
      <header className="review-heading">
        <h1>#{r.letterId} 답장</h1>
        <span className="review-chip">{r.postmanId}</span>
        <span className="review-chip">
          {new Date(r.submittedAt).toLocaleDateString("ko-KR", {
            month: "2-digit",
            day: "2-digit",
          })}{" "}
          제출
        </span>
        <div className="review-navigation">
          <button
            aria-label="이전 답장"
            disabled={!previous}
            onClick={() => next(-1)}
          >
            ‹
          </button>
          <span>답장 검토</span>
          <button
            aria-label="다음 답장"
            disabled={!following}
            onClick={() => next(1)}
          >
            ›
          </button>
        </div>
      </header>
      <TaskFeedback {...task} />
      <div className="review-columns">
        <section className="review-document">
          <DocumentViewer
            pages={r.pages}
            text={r.text}
            original={
              l
                ? {
                    pages: l.pages,
                    text: l.text,
                    evidence: incomingEvidence,
                    positions:
                      incomingDocument && result
                        ? evidencePositions(
                            l.text,
                            incomingDocument.pages,
                            result.evidence.filter(
                              (e) => e.source === "incoming",
                            ),
                          )
                        : undefined,
                  }
                : undefined
            }
            title="답장 사본"
            unreadable={unreadable}
            evidence={replyEvidence}
            evidencePositions={
              replyDocument && result
                ? evidencePositions(
                    r.text,
                    replyDocument.pages,
                    result.evidence.filter((e) => e.source === "reply"),
                  )
                : undefined
            }
            initialTab={unreadable ? "image" : "text"}
            showEvidenceList={false}
          />
        </section>
        <section className="review-panel">
          <header>
            <h2>{manual ? "직원 판독" : "AI 검수 결과"}</h2>
            <span className={`review-chip ${unreadable ? "unreadable" : ""}`}>
              {unreadable ? "판독 불가" : "참고용"}
            </span>
          </header>
          {manual ? (
            <div className="review-unreadable">
              {unreadable
                ? "AI가 답장을 읽지 못해 검수하지 않았어요."
                : "AI 검수가 완료되지 않았어요."}
              <br />
              원본을 읽고 가이드라인을 직접 확인해 주세요.
            </div>
          ) : (
            <div className="reply-detail-result">
              {r.confidence != null ? (
                <>
                  <strong>{r.confidence}%</strong>
                  <span className={`reply-recommendation ${r.recommendation}`}>
                    {r.recommendation === "pass"
                      ? "통과 추천"
                      : r.recommendation === "rewrite"
                        ? "재작성 검토"
                        : "판단 보류"}
                  </span>
                </>
              ) : (
                <span
                  className={`reply-recommendation standalone ${r.recommendation}`}
                >
                  {r.recommendation === "pass"
                    ? "통과 추천"
                    : r.recommendation === "rewrite"
                      ? "재작성 검토"
                      : "판단 보류"}
                </span>
              )}
            </div>
          )}
          <fieldset
            className="reply-guidelines"
            disabled={!editable || task.busy}
          >
            <legend>
              {manual ? "가이드라인 직접 확인" : "가이드라인 항목별 결과"}
            </legend>
            {checks.map((g, i) => {
              const check = result?.checks?.find(
                (c) => c.criterionId === `W${i + 1}`,
              );
              const status = apiMode()
                ? check?.status
                : r.issues.includes(g.title)
                  ? "needs_revision"
                  : "met";
              return (
                <div className="reply-guideline" key={g.title}>
                  <span>{g.title}</span>
                  {manual ? (
                    <select
                      aria-label={`${g.title} 직접 평가`}
                      value={
                        evaluation[i] === undefined ? "" : String(evaluation[i])
                      }
                      onChange={(e) =>
                        setEvaluation(
                          evaluation.map((v, n) =>
                            n === i
                              ? e.target.value === ""
                                ? undefined
                                : e.target.value === "true"
                              : v,
                          ),
                        )
                      }
                    >
                      <option value="">선택</option>
                      <option value="true">충족</option>
                      <option value="false">미충족</option>
                    </select>
                  ) : (
                    <strong className={status === "met" ? "met" : "unmet"}>
                      {status === "met"
                        ? "충족"
                        : status === "needs_revision"
                          ? "미충족"
                          : "확인 필요"}
                    </strong>
                  )}
                  {check?.explanation && <small>{check.explanation}</small>}
                </div>
              );
            })}
          </fieldset>
          {!manual && (
            <div className="reply-evidence">
              <strong>AI 관련 근거</strong>
              {evidenceRecords.length ? (
                evidenceRecords.map((e, i) => (
                  <blockquote key={i}>
                    <small>
                      {e.source === "incoming" ? "원 고민 편지" : "답장"}
                    </small>
                    <br />
                    {e.quote}
                  </blockquote>
                ))
              ) : (
                <p>제공된 근거가 없습니다.</p>
              )}
            </div>
          )}
          <Field label="직원 메모 (선택 · 직원끼리만)">
            <textarea
              disabled={!editable || task.busy}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </Field>
          {unreadable && (
            <p className="review-muted">
              글씨를 읽기 어려워 사용할 수 없는 답장은 반려해 주세요.
            </p>
          )}
          <fieldset className="review-form" disabled={!editable || task.busy}>
            <div className="review-classification">
              <p className="review-label">처리 선택</p>
              <div className="review-decisions">
                {(
                  [
                    ["pass", "통과 · 발송 대기", "그대로 사연자에게"],
                    ["revision", "수정 요청", "같은 우체부 · 사소한 수정"],
                    ["reject", "반려", "다른 우체부가 새로 답장"],
                  ] as const
                ).map(([id, title, hint]) => (
                  <label key={id} className={decision === id ? "selected" : ""}>
                    <input
                      type="radio"
                      name="reply-decision"
                      checked={decision === id}
                      onChange={() => setDecision(id)}
                    />
                    <strong>{title}</strong>
                    <small>{hint}</small>
                  </label>
                ))}
              </div>
              <Button
                variant="primary"
                disabled={!decision || !ready}
                onClick={() => setModal(true)}
              >
                {decision === "pass"
                  ? "통과 확정"
                  : decision === "revision"
                    ? "수정 요청 확정"
                    : decision === "reject"
                      ? "반려 확정"
                      : "처리를 선택해 주세요"}
              </Button>
            </div>
          </fieldset>
          {!editable && (
            <p className="review-muted">{statusLabels[r.status]} · 처리 완료</p>
          )}
          <details className="review-history">
            <summary>검수 이력 {r.history.length}건</summary>
            {r.history.map((h, i) => (
              <p key={i}>
                {h.action}
                <small>{h.note}</small>
              </p>
            ))}
            {r.message && <blockquote>{r.message}</blockquote>}
            {r.evaluation.length > 0 && (
              <p>
                직원 직접 평가:{" "}
                {r.evaluation
                  .map(
                    (v, i) => `${checks[i]?.title}: ${v ? "충족" : "미충족"}`,
                  )
                  .join(" · ")}
              </p>
            )}
          </details>
        </section>
      </div>
      {modal && decision && (
        <Modal
          title={`#${r.letterId} ${decision === "revision" ? "수정 요청" : decision === "reject" ? "반려" : "통과 확정"}`}
          onClose={() => !task.busy && setModal(false)}
        >
          <div className="reply-decision-modal">
            {decision === "revision" ? (
              <>
                <Field label="수정 요청 사유">
                  <textarea
                    value={message}
                    maxLength={4000}
                    placeholder="우체부가 고쳐야 할 내용을 설명해 주세요."
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </Field>
                <p className="notice">
                  같은 우체부에게 전달됩니다. 어조·내용 문제나 읽기 어려운
                  글씨는 반려로 처리해 주세요.
                </p>
              </>
            ) : decision === "reject" ? (
              <>
                <Field label="반려 메모 (선택 · 내부용)">
                  <textarea
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                  />
                </Field>
                <p>
                  답장을 반려하고 고민 편지는 우체부 앱 목록으로 돌려보냅니다.
                  기존 선택 잠금이 해제됩니다.
                </p>
              </>
            ) : (
              <p>검수를 완료하여 발송 대기로 보냅니다.</p>
            )}
            <TaskFeedback {...task} />
            <div className="row">
              <Button disabled={task.busy} onClick={() => setModal(false)}>
                취소
              </Button>
              <Button
                variant={decision === "reject" ? "danger" : "primary"}
                disabled={
                  task.busy || (decision === "revision" && !message.trim())
                }
                onClick={() => void save()}
              >
                {decision === "revision"
                  ? "수정 요청 보내기"
                  : decision === "reject"
                    ? "반려하기"
                    : "통과 확정"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
