import { useRef, useState } from "react";
import type { Letter, Reply } from "../prototype/model";
import { statusLabels } from "../prototype/model";
import { postmanLabel } from "../prototype/postman-identity";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { latestMvp } from "../prototype/api-service";
import { PrototypeProcessingPanel } from "../prototype/PrototypeProcessingPanel";
import { apiMode } from "../prototype/api-mode";
import { mvpGuidelineItems } from "../prototype/mvp-guidelines";
import { guidelineItems } from "../prototype/fixtures";
import { revisionRequestError } from "../prototype/revision-feedback";
import { selectReplies } from "./mailboxes";
import { replyIndex } from "./replyIndex";
import { Button, Field, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import {
  evidencePositions,
  evidenceRanges,
} from "../../shared/ui/EvidenceText";
import type { EvidenceNote } from "../../shared/ui/EvidenceText";
import backIcon from "../../assets/icons/figma-detail-back.svg";
import leftIcon from "../../assets/icons/figma-detail-left.svg";
import rightIcon from "../../assets/icons/figma-detail-right.svg";
import checkIcon from "../../assets/icons/figma-reply-check.svg";
import alertIcon from "../../assets/icons/figma-reply-alert.svg";
import manualCheckIcon from "../../assets/icons/figma-reply-manual-check.svg";
import closeIcon from "../../assets/icons/figma-reply-close.svg";
import passResultIcon from "../../assets/icons/figma-w103-pass-check.svg";
import revisionResultIcon from "../../assets/icons/figma-w101-revision-check.svg";
import rejectResultIcon from "../../assets/icons/figma-w102-reject-check.svg";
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
  const { state, data } = usePrototype();
  const index = replyIndex(
    r,
    l,
    state.folders.find((folder) => folder.id === l?.folderId),
  );
  const task = useTask();
  const [decision, setDecision] = useState<Decision>();
  const [modal, setModal] = useState(false);
  const [memo, setMemo] = useState(r.memo);
  const [message, setMessage] = useState("");
  const [processed, setProcessed] = useState<ReviewResult>();
  const submitting = useRef(false);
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
  const undeterminedReply =
    r.processing.aiStatus === "completed" &&
    r.recommendation === "undetermined";
  const needsOriginalReview = unreadable || aiFailed;
  const manual =
    unreadable || r.processing.aiStatus !== "completed" || undeterminedReply;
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
  const evidenceNotes: Record<string, EvidenceNote[]> = {};
  for (const check of result?.checks ?? []) {
    if (!check.explanation) continue;
    const guideline = mvpGuidelineItems.find((item) =>
      item.title.startsWith(`${check.criterionId} `),
    );
    const label = guideline?.title ?? check.criterionId;
    const outcome =
      check.status === "needs_revision"
        ? "미충족"
        : check.status === "met"
          ? "충족"
          : check.status === "not_applicable"
            ? "해당 없음"
            : "확인 필요";
    for (const item of check.evidence) {
      if (item.source !== "reply" || typeof item.quote !== "string") continue;
      (evidenceNotes[item.quote] ??= []).push({
        title: `${label} · ${outcome}`,
        text: check.explanation,
      });
    }
  }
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
  const revisionError = revisionRequestError([], message);
  async function save() {
    if (
      !decision ||
      !editable ||
      !ready ||
      task.busy ||
      submitting.current ||
      processed ||
      (decision === "revision" && revisionError)
    )
      return;
    submitting.current = true;
    const selectedDecision = decision;
    try {
      const ok = await task.run(() =>
        data.reviewReply({
          ids: [r.id],
          decision: selectedDecision,
          memo,
          message: selectedDecision === "revision" ? message : "",
          issues: [],
          evaluation: manual ? (evaluation as boolean[]) : [],
          manualReview: manual,
          versions: { [r.id]: r.version },
        }),
      );
      if (ok) {
        const snapshot = data.getSnapshot();
        const expectedStatus =
          selectedDecision === "pass"
            ? "shipping"
            : selectedDecision === "revision"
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
          decision: selectedDecision,
          remaining: refreshed
            ? snapshot.replies.filter((item) => item.status === "review").length
            : undefined,
          nextId: candidates[0]?.id,
        });
      }
    } finally {
      submitting.current = false;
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
        <span>답장 검수&nbsp; › &nbsp;{index.title}</span>
      </nav>
      <header className="review-heading">
        <h1>{index.title}</h1>
        <span className="review-letter-code">{index.code}</span>
        <span className="review-chip">{postmanLabel(r.postmanId)}</span>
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
            compactTools={needsOriginalReview}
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
                    : undeterminedReply
                      ? "판단 보류"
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
                    : undeterminedReply
                      ? "AI가 일부 항목을 판단하기 어려워 보류했어요."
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
          {(["pending", "processing", "failed"].includes(
            r.processing.aiStatus,
          ) ||
            ["pending", "processing", "failed"].includes(
              r.processing.ocrStatus,
            )) && (
            <PrototypeProcessingPanel
              job={r.processing}
              target="reply"
              id={r.id}
              canRetry={editable}
            />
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
              const mockChecksComplete =
                r.processing.aiStatus === "completed" &&
                r.issues.every((issue) =>
                  checks.some((item) => item.title === issue),
                ) &&
                ((r.recommendation === "pass" && r.issues.length === 0) ||
                  (r.recommendation === "rewrite" && r.issues.length > 0));
              const status = apiMode()
                ? check?.status
                : mockChecksComplete
                  ? r.issues.includes(g.title)
                    ? "needs_revision"
                    : "met"
                  : undefined;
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
                            : status === "not_applicable"
                              ? "해당 없음"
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
                    ["pass", "통과 · 발송 대기", ""],
                    ["revision", "수정 요청", "해당 우체부에게 요청"],
                    ["reject", "반려", "새로 답장 필요"],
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
              <Field label="메모 (내부용)">
                <textarea
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                />
              </Field>
              <Button
                variant="primary"
                disabled={!decision || !ready}
                onClick={() =>
                  decision === "revision" ? setModal(true) : void save()
                }
              >
                처리 확정
              </Button>
            </div>
          </fieldset>
          {!editable && (
            <p className="review-muted">{statusLabels[r.status]} · 처리 완료</p>
          )}
        </section>
      </div>
      <details className="review-history reply-history">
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
              .map((v, i) => `${checks[i]?.title}: ${v ? "충족" : "미충족"}`)
              .join(" · ")}
          </p>
        )}
      </details>
      {modal && decision === "revision" && (
        <Modal
          title={`${index.title} · 수정 요청`}
          className="reply-action-dialog"
          closeIcon={closeIcon}
          onClose={() => !task.busy && setModal(false)}
        >
          <div className="reply-decision-modal">
            <Field label="우체부에게 전달할 요청 사항">
              <textarea
                value={message}
                maxLength={4000}
                disabled={task.busy}
                required
                onChange={(e) => setMessage(e.target.value)}
              />
            </Field>
            <TaskFeedback {...task} />
            <div className="row reply-modal-actions">
              <Button disabled={task.busy} onClick={() => setModal(false)}>
                취소
              </Button>
              <Button
                variant="primary"
                disabled={task.busy || !!revisionError}
                onClick={() => void save()}
              >
                {task.busy ? "처리 중…" : "수정 요청 보내기"}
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
          <div className={`reply-result-modal ${processed.decision}`}>
            <img
              className="reply-result-icon"
              src={
                processed.decision === "pass"
                  ? passResultIcon
                  : processed.decision === "revision"
                    ? revisionResultIcon
                    : rejectResultIcon
              }
              alt=""
            />
            <div className="reply-result-copy">
              <h2>
                {processed.decision === "pass" ? (
                  <>
                    <span>통과</span>가 확정됐어요
                  </>
                ) : processed.decision === "revision" ? (
                  <>
                    <span>수정 요청</span>이 확정됐어요
                  </>
                ) : (
                  <>
                    <span>반려</span>가 확정됐어요
                  </>
                )}
              </h2>
              <p>
                {processed.decision === "pass" ? (
                  <>
                    답장이 발송 대기로 이동해요.
                    <br />
                    발송 후에는 처리 완료 탭에서 확인할 수 있어요.
                  </>
                ) : processed.decision === "revision" ? (
                  <>
                    같은 우체부에게 요청 메모가 전달돼요.
                    <br />
                    수정본이 올라오면 답장 검수 목록에 다시 떠요.
                  </>
                ) : (
                  <>
                    이 고민 편지는 다른 우체부에게 다시 올라가요.
                    <br />
                    반려된 우체부에게는 다시 보이지 않아요.
                  </>
                )}
              </p>
            </div>
            <dl className="reply-result-summary">
              <div>
                <dt>답장</dt>
                <dd>{index.code}</dd>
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
