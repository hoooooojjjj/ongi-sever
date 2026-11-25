import { useState } from "react";
import type { Letter, Reply } from "../prototype/model";
import { statusLabels } from "../prototype/model";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { latestMvp } from "../prototype/api-service";
import { apiMode } from "../prototype/api-mode";
import { mvpGuidelineItems } from "../prototype/mvp-guidelines";
import { guidelineItems, revisionOptions } from "../prototype/fixtures";
import {
  revisionRequestError,
  requiresRevisionMessage,
} from "../prototype/revision-feedback";
import { selectReplies } from "./mailboxes";
import { Button, Field, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import {
  evidencePositions,
  evidenceRanges,
} from "../../shared/ui/EvidenceText";
import backIcon from "../../assets/icons/figma-detail-back.svg";
import leftIcon from "../../assets/icons/figma-detail-left.svg";
import rightIcon from "../../assets/icons/figma-detail-right.svg";
import checkIcon from "../../assets/icons/figma-reply-check.svg";
import alertIcon from "../../assets/icons/figma-reply-alert.svg";
import manualCheckIcon from "../../assets/icons/figma-reply-manual-check.svg";
import closeIcon from "../../assets/icons/figma-reply-close.svg";
import successIcon from "../../assets/icons/figma-reply-success.svg";
type Decision = "pass" | "revision" | "reject";
type ReviewResult = {
  decision: Decision;
  remaining?: number;
  nextId?: string;
};
export function ReplyReviewDetail({
  reply: r,
  letter: l,
  onBack,
  next,
  previous,
  following,
  onProcessed,
  position,
  total,
}: {
  reply: Reply;
  letter?: Letter;
  onBack: () => void;
  next: (offset: number) => void;
  previous: boolean;
  following: boolean;
  onProcessed: (nextId?: string) => void;
  position: number;
  total: number;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [decision, setDecision] = useState<Decision>();
  const [modal, setModal] = useState(false);
  const [memo, setMemo] = useState(r.memo);
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<string[]>([]);
  const [processed, setProcessed] = useState<ReviewResult>();
  const [evaluation, setEvaluation] = useState<(boolean | undefined)[]>(
    Array(4).fill(undefined),
  );
  const unreadable =
    r.recommendation === "unreadable" ||
    ["failed", "unreadable"].includes(r.processing.ocrStatus);
  const ocrUnavailable = ["failed", "unreadable"].includes(
    r.processing.ocrStatus,
  );
  const ocrFailed = r.processing.ocrStatus === "failed";
  const aiFailed = r.processing.aiStatus === "failed";
  const needsOriginalReview = unreadable || aiFailed;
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
      source:
        r.text.includes(quote) && !l?.text.includes(quote)
          ? "reply"
          : l?.text.includes(quote) && !r.text.includes(quote)
            ? "incoming"
            : "unknown",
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
  const replyPositions =
    replyDocument && result
      ? evidencePositions(
          r.text,
          replyDocument.pages,
          result.evidence.filter((e) => e.source === "reply"),
        )
      : undefined;
  const incomingPositions =
    incomingDocument && result && l
      ? evidencePositions(
          l.text,
          incomingDocument.pages,
          result.evidence.filter((e) => e.source === "incoming"),
        )
      : undefined;
  const evidenceNotes = Object.fromEntries(
    (result?.checks ?? []).flatMap((check) =>
      check.explanation
        ? check.evidence.flatMap((item) =>
            item.source === "reply" && typeof item.quote === "string"
              ? [[item.quote, check.explanation!]]
              : [],
          )
        : [],
    ),
  );
  const unplacedEvidence = evidenceRecords.filter((item) => {
    const sourceText =
      item.source === "reply"
        ? r.text
        : item.source === "incoming"
          ? l?.text
          : undefined;
    if (sourceText === undefined) return true;
    const positions =
      item.source === "reply" ? replyPositions : incomingPositions;
    return !evidenceRanges(
      sourceText,
      [item.quote],
      positions?.filter((position) => position.quote === item.quote),
    ).length;
  });
  const checks = apiMode() ? mvpGuidelineItems : guidelineItems.slice(0, 4);
  const ready = !manual || evaluation.every((v) => v !== undefined);
  const revisionError = revisionRequestError(issues, message);
  async function save() {
    if (
      !decision ||
      task.busy ||
      processed ||
      (decision === "revision" && revisionError)
    )
      return;
    const ok = await task.run(() =>
      data.reviewReply({
        ids: [r.id],
        decision,
        memo,
        message,
        issues: decision === "revision" ? issues : [],
        evaluation: manual ? (evaluation as boolean[]) : [],
        manualReview: manual,
        versions: { [r.id]: r.version },
      }),
    );
    if (ok) {
      const snapshot = data.getSnapshot();
      const expectedStatus =
        decision === "pass"
          ? "shipping"
          : decision === "revision"
            ? "revision"
            : "rejected";
      const changed = snapshot.replies.find((item) => item.id === r.id);
      const refreshed =
        changed?.status === expectedStatus && changed.version === r.version;
      const candidates = refreshed
        ? selectReplies(snapshot.replies, "review", { sort: "priority" })
        : [];
      setModal(false);
      setProcessed({
        decision,
        remaining: refreshed
          ? snapshot.replies.filter((item) => item.status === "review").length
          : undefined,
        nextId: candidates[0]?.id,
      });
    }
  }
  return (
    <div
      className={`review-detail reply-detail ${needsOriginalReview ? "reply-detail-unreadable" : ""}`}
    >
      <nav className="review-crumb">
        <button className="review-back" onClick={onBack}>
          <img src={backIcon} alt="" />
          목록으로
        </button>
        <span>답장 검수&nbsp; › &nbsp;{r.id}</span>
      </nav>
      <header className="review-heading">
        <h1>{r.id}</h1>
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
            <img src={leftIcon} alt="" />
          </button>
          <span>
            {editable ? "확정 필요" : "처리 완료"} {position} / {total}
          </span>
          <button
            aria-label="다음 답장"
            disabled={!following}
            onClick={() => next(1)}
          >
            <img src={rightIcon} alt="" />
          </button>
        </div>
      </header>
      {!processed && <TaskFeedback {...task} />}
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
                    positions: incomingPositions,
                  }
                : undefined
            }
            title="촬영본"
            unreadable={ocrUnavailable}
            evidence={replyEvidence}
            evidencePositions={replyPositions}
            evidenceNotes={evidenceNotes}
            initialTab={ocrUnavailable ? "image" : "text"}
            showEvidenceList={false}
            textFirst
            originalAsAction
            numberedEvidence={!manual}
          />
        </section>
        <section className="review-panel">
          <header>
            <h2>{manual ? "직원 판독" : "AI 검수 결과"}</h2>
            <span
              className={`review-chip ${needsOriginalReview ? "unreadable" : ""}`}
            >
              {ocrFailed
                ? "OCR 실패"
                : ocrUnavailable || r.recommendation === "unreadable"
                  ? "판독 불가"
                  : aiFailed
                    ? "AI 분석 실패"
                    : manual
                      ? "AI 분석 중"
                      : "참고용"}
            </span>
          </header>
          {manual ? (
            <div className="review-unreadable">
              {ocrFailed
                ? "OCR 처리에 실패해 답장 텍스트를 확인할 수 없어요."
                : ocrUnavailable
                  ? "OCR이 답장 글씨를 판독하지 못했어요."
                  : aiFailed
                    ? "AI 검수 중 오류가 발생했어요."
                    : r.recommendation === "unreadable"
                      ? "AI가 답장을 읽지 못해 검수하지 못했어요."
                      : "AI 검수가 아직 완료되지 않았어요."}
              <br />
              원본을 읽고 가이드라인을 직접 확인해 주세요.
            </div>
          ) : (
            <div className="reply-detail-result">
              <strong>
                {r.recommendation === "pass"
                  ? "통과 추천"
                  : r.recommendation === "rewrite"
                    ? "재작성 검토"
                    : "판단 보류"}
              </strong>
              {r.confidence != null && (
                <p>
                  이 AI 분석의 신뢰도는 <strong>{r.confidence}%</strong>예요
                </p>
              )}
            </div>
          )}
          <fieldset
            className={`reply-guidelines ${manual ? "manual" : ""}`}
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
              const evidenceNumbers = !manual
                ? (check?.evidence ?? []).flatMap((item) => {
                    if (item.source !== "reply") return [];
                    const number =
                      replyEvidence.indexOf(String(item.quote)) + 1;
                    return number > 0 ? [number] : [];
                  })
                : [];
              return (
                <div className="reply-guideline" key={g.title}>
                  {manual ? (
                    <>
                      <label className="reply-manual-check">
                        <input
                          type="checkbox"
                          aria-label={`${g.title} 직접 평가`}
                          checked={evaluation[i] === true}
                          ref={(element) => {
                            if (element)
                              element.indeterminate =
                                evaluation[i] === undefined;
                          }}
                          onChange={(event) =>
                            setEvaluation((current) =>
                              current.map((value, index) =>
                                index === i ? event.target.checked : value,
                              ),
                            )
                          }
                        />
                        <span
                          className="reply-manual-check-box"
                          aria-hidden="true"
                        >
                          <img src={manualCheckIcon} alt="" />
                        </span>
                        <span>{g.title}</span>
                      </label>
                      <small className="reply-manual-state">
                        {evaluation[i] === undefined
                          ? "미확인"
                          : evaluation[i]
                            ? "충족"
                            : "미충족"}
                      </small>
                    </>
                  ) : (
                    <>
                      <span
                        className={`reply-guideline-icon ${status === "met" ? "met" : status === "needs_revision" ? "unmet" : "unknown"}`}
                      >
                        {(status === "met" || status === "needs_revision") && (
                          <img
                            src={status === "met" ? checkIcon : alertIcon}
                            alt=""
                          />
                        )}
                      </span>
                      <span className="reply-guideline-title">{g.title}</span>
                      {evidenceNumbers.length > 0 && (
                        <span className="review-evidence-badge">
                          근거 {evidenceNumbers.join("·")}
                        </span>
                      )}
                      <strong
                        className={
                          status === "met"
                            ? "met"
                            : status === "needs_revision"
                              ? "unmet"
                              : "unknown"
                        }
                      >
                        {status === "met"
                          ? "충족"
                          : status === "needs_revision"
                            ? "미충족"
                            : "확인 필요"}
                      </strong>
                    </>
                  )}
                  {check?.explanation && <small>{check.explanation}</small>}
                </div>
              );
            })}
          </fieldset>
          {!manual && unplacedEvidence.length > 0 && (
            <div className="reply-evidence">
              <strong>원문에서 표시하지 못한 근거</strong>
              {unplacedEvidence.map((e, i) => {
                const sourceNumber =
                  e.source === "reply"
                    ? replyEvidence.indexOf(e.quote) + 1
                    : e.source === "incoming"
                      ? incomingEvidence.indexOf(e.quote) + 1
                      : 0;
                return (
                  <blockquote key={i}>
                    {sourceNumber > 0 && (
                      <span className="review-evidence-badge">
                        근거 {sourceNumber}
                      </span>
                    )}
                    <span>
                      <small>
                        {e.source === "incoming"
                          ? "원 고민 편지"
                          : e.source === "reply"
                            ? "답장"
                            : "출처 확인 필요"}
                      </small>
                      “{e.quote}”
                    </span>
                  </blockquote>
                );
              })}
            </div>
          )}
          <Field label="메모 (내부용)">
            <textarea
              disabled={!editable || task.busy}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </Field>
          {needsOriginalReview && (
            <p className="review-muted">
              읽기 어려운 구간은 원본을 확인한 뒤 직원이 최종 판단해 주세요.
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
                      value={id}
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
                  ? "통과 확정 · 다음 답장 →"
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
          title={`${r.id} · ${decision === "revision" ? "수정 요청" : decision === "reject" ? "반려" : "통과 확정"}`}
          className="reply-action-dialog"
          closeIcon={closeIcon}
          onClose={() => !task.busy && setModal(false)}
        >
          <div className="reply-decision-modal">
            {decision === "revision" ? (
              <>
                <fieldset className="reply-revision-options">
                  <legend>우체부에게 전달할 요청 사항</legend>
                  <p>간단히 고쳐 다시 보낼 수 있는 항목을 선택해 주세요.</p>
                  {revisionOptions.map((option) => (
                    <label
                      className={issues.includes(option) ? "selected" : ""}
                      key={option}
                    >
                      <input
                        type="checkbox"
                        checked={issues.includes(option)}
                        disabled={task.busy}
                        onChange={(event) =>
                          setIssues((current) =>
                            event.target.checked
                              ? [...current, option]
                              : current.filter((item) => item !== option),
                          )
                        }
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </fieldset>
                <Field label="추가 메시지 (선택)">
                  <textarea
                    value={message}
                    maxLength={4000}
                    disabled={task.busy}
                    required={requiresRevisionMessage(issues)}
                    aria-describedby="reply-revision-help"
                    placeholder="우체부에게 전할 내용을 입력해 주세요."
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </Field>
                <p id="reply-revision-help" className="reply-modal-help">
                  {revisionError ||
                    "선택한 항목은 같은 우체부에게 전달됩니다. 어조·내용 문제는 반려로 검토해 주세요."}
                </p>
              </>
            ) : decision === "reject" ? (
              <>
                <Field label="반려 메모 (선택 · 내부용)">
                  <textarea
                    value={memo}
                    disabled={task.busy}
                    onChange={(e) => setMemo(e.target.value)}
                  />
                </Field>
                <p className="reply-modal-help">
                  반려하면 고민 편지는 다른 우체부의 선택 목록으로 돌아가고,
                  기존 우체부의 선택 잠금이 해제됩니다.
                </p>
              </>
            ) : (
              <p className="reply-modal-help">
                직원 검수를 통과로 확정하고 발송 대기로 보냅니다. 실제 발송은
                하지 않습니다.
              </p>
            )}
            <TaskFeedback {...task} />
            <div className="row reply-modal-actions">
              <Button disabled={task.busy} onClick={() => setModal(false)}>
                취소
              </Button>
              <Button
                variant="primary"
                disabled={
                  task.busy || (decision === "revision" && !!revisionError)
                }
                onClick={() => void save()}
              >
                {task.busy
                  ? "처리 중…"
                  : decision === "revision"
                    ? "수정 요청 보내기"
                    : decision === "reject"
                      ? "반려하기"
                      : "통과 확정"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {processed && (
        <Modal
          title="답장 검수 처리 결과"
          showHeader={false}
          className="reply-result-dialog"
          onClose={() => {}}
        >
          <div className="reply-result-modal">
            <img className="reply-result-icon" src={successIcon} alt="" />
            <div className="reply-result-copy">
              <h2>
                {processed.decision === "pass"
                  ? "통과가 확정됐어요"
                  : processed.decision === "revision"
                    ? "수정 요청이 전달됐어요"
                    : "반려가 확정됐어요"}
              </h2>
              <p>
                {processed.decision === "pass"
                  ? "이 답장은 발송 대기 목록에 들어갔어요. 실제 발송은 하지 않았어요."
                  : processed.decision === "revision"
                    ? "같은 우체부가 수정본을 다시 제출하면 검수 목록에 나타나요."
                    : "이 고민 편지는 다른 우체부에게 다시 올라가요. 반려된 우체부에게는 다시 보이지 않아요."}
              </p>
            </div>
            <dl className="reply-result-summary">
              <div>
                <dt>답장</dt>
                <dd>{r.id}</dd>
              </div>
              <div>
                <dt>처리</dt>
                <dd>
                  {processed.decision === "pass"
                    ? "통과"
                    : processed.decision === "revision"
                      ? "수정 요청"
                      : "반려"}
                </dd>
              </div>
              <div>
                <dt>남은 확정 필요</dt>
                <dd>
                  {processed.remaining === undefined
                    ? "확인 필요"
                    : `${processed.remaining}통`}
                </dd>
              </div>
            </dl>
            {processed.remaining === 0 && (
              <p className="reply-result-empty">
                확정이 필요한 답장이 없습니다.
              </p>
            )}
            {!processed.nextId &&
              processed.remaining !== undefined &&
              processed.remaining > 0 && (
                <p className="reply-result-empty">
                  다음 답장은 분석이 끝난 뒤 검수할 수 있습니다.
                </p>
              )}
            <div className="reply-result-actions">
              <Button onClick={() => onProcessed()}>목록으로 돌아가기</Button>
              <Button
                variant="primary"
                disabled={!processed.nextId}
                onClick={() => onProcessed(processed.nextId)}
              >
                다음 답장 검수하기 →
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
