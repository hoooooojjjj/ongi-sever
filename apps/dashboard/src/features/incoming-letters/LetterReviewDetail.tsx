import { useEffect, useState } from "react";
import type { Letter } from "../prototype/model";
import { statusLabels } from "../prototype/model";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { Button, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import { evidencePositions } from "../../shared/ui/EvidenceText";
import { latestMvp } from "../prototype/api-service";
import { PrototypeProcessingPanel } from "../prototype/PrototypeProcessingPanel";
import { formatFolderDisplayTitle } from "./IntakeFoldersTable";

type Decision = "normal" | "risk" | "discard";
export function LetterReviewDetail({
  letter: l,
  next,
  canPrevious,
  canNext,
  onBack,
}: {
  letter: Letter;
  next: (offset: number) => void;
  canPrevious: boolean;
  canNext: boolean;
  onBack: () => void;
}) {
  const { state, data } = usePrototype();
  const document = latestMvp?.documents.find((d) => d.letterId === l.id);
  const records = document
    ? latestMvp?.runs
        .filter(
          (run) =>
            run.documentId === document.id &&
            run.status === "completed" &&
            run.kind !== "ocr",
        )
        .flatMap((run) => run.output?.result.evidence ?? [])
    : undefined;
  const task = useTask();
  const unreadable =
    ["unreadable", "failed"].includes(l.processing.ocrStatus) ||
    l.analysis.kind === "unreadable";
  const ocrFailed = l.processing.ocrStatus === "failed";
  const risk = l.analysis.kind === "risk";
  const editable = l.status === "pending" && !l.decision;
  const [labels, setLabels] = useState(l.keywords ?? []);
  const [labelsEdited, setLabelsEdited] = useState(false);
  useEffect(() => {
    if (!labelsEdited) setLabels(l.keywords ?? []);
  }, [l.keywords, labelsEdited]);
  const [input, setInput] = useState("");
  const [editing, setEditing] = useState(unreadable);
  const [signal, setSignal] = useState("");
  const [memo, setMemo] = useState(l.memo);
  const [decision, setDecision] = useState<Decision | "">("");
  const [confirm, setConfirm] = useState<Decision>();
  const folder = state.folders.find((f) => f.id === l.folderId);
  const folderTitle = folder
    ? formatFolderDisplayTitle(folder.collectedAt, folder.region)
    : l.folderId;
  const confidence = l.analysis.confidence;
  async function save(value: Decision) {
    const ok = await task.run(() =>
      data.classify({
        ids: [l.id],
        decision: value,
        keywords: labels,
        memo,
        riskSignal: unreadable ? signal : l.riskSignal,
        manualReview: true,
      }),
    );
    if (ok) {
      setConfirm(undefined);
      if (canNext) next(1);
      else onBack();
    }
  }
  const invalid =
    unreadable &&
    (!labels.length ||
      !signal ||
      (signal === "모르겠음" && decision === "normal"));
  return (
    <div className="review-detail">
      <nav className="review-crumb">
        <button onClick={onBack}>고민 편지 분류</button>
        <span>›</span>
        <button onClick={onBack}>{folderTitle}</button>
        <span>› #{l.id}</span>
      </nav>
      <header className="review-heading">
        <h1>#{l.id}</h1>
        <span className="review-chip">{l.region}</span>
        <span className="review-chip">
          {new Date(l.receivedAt).toLocaleDateString("ko-KR", {
            month: "2-digit",
            day: "2-digit",
          })}{" "}
          접수
        </span>
        <div className="review-navigation">
          <button
            aria-label="이전 편지"
            disabled={!canPrevious}
            onClick={() => next(-1)}
          >
            ‹
          </button>
          <span>편지 검토</span>
          <button
            aria-label="다음 편지"
            disabled={!canNext}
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
            pages={l.pages}
            text={l.text}
            unreadable={unreadable}
            evidence={l.analysis.evidence}
            evidencePositions={
              document && records
                ? evidencePositions(l.text, document.pages, records)
                : undefined
            }
            initialTab={unreadable ? "image" : "text"}
            showEvidenceList={false}
          />
        </section>
        <section className="review-panel">
          <header>
            <h2>{unreadable ? "직원 판독" : "AI 사전 분석"}</h2>
            <span className={`review-chip ${unreadable ? "unreadable" : ""}`}>
              {unreadable ? "판독 불가" : "참고용"}
            </span>
          </header>
          {unreadable ? (
            <div className="review-unreadable">
              {ocrFailed
                ? "OCR 처리 중 오류가 발생했어요. 원인은 처리 상태에서 확인해 주세요."
                : "AI가 글씨를 읽지 못해 분석하지 않았어요."}
              <br />
              원본을 직접 읽고 분류해 주세요.
            </div>
          ) : (
            <>
              <div className={`review-result ${risk ? "risk" : "normal"}`}>
                <strong>
                  {risk
                    ? "고위험 의심"
                    : l.analysis.kind === "unnecessary"
                      ? "답장 불필요 검토"
                      : l.analysis.kind === "normal"
                        ? "일반 편지"
                        : l.processing.aiStatus === "failed"
                          ? "AI 분석 실패"
                          : l.analysis.kind === "awaiting"
                            ? "AI 분석 대기·진행 중"
                            : "AI 판단 유보 · 직원 확인 필요"}
                </strong>
                {confidence != null && (
                  <div className="review-confidence">
                    <span>신뢰도 {confidence}%</span>
                    <progress max={100} value={confidence} />
                  </div>
                )}
              </div>
              {l.analysis.kind === "undetermined" && (
                <p className="review-muted">
                  고위험 신호 또는 답장 필요성 분석에서 판단을 유보했습니다.
                  원문과 근거를 확인하고 직원이 분류해 주세요.
                </p>
              )}
              <p className="review-label">근거 문장</p>
              {l.analysis.evidence.length ? (
                l.analysis.evidence.map((e, i) => (
                  <blockquote key={i}>“{e}”</blockquote>
                ))
              ) : (
                <p className="review-muted">제공된 근거 문장이 없습니다.</p>
              )}
            </>
          )}
          {(ocrFailed || l.processing.aiStatus === "failed") && (
            <PrototypeProcessingPanel
              job={l.processing}
              target="letter"
              id={l.id}
              canRetry={editable}
            />
          )}
          <fieldset disabled={!editable || task.busy} className="review-form">
            <p className="review-label">
              카테고리 (
              {unreadable ? "직접 선택 · 복수" : "AI 추천 · 수정 가능"})
            </p>
            <div className="review-labels">
              {!labels.length && (
                <span className="review-muted">
                  {unreadable
                    ? "카테고리를 직접 입력해 주세요."
                    : "저장된 AI 카테고리가 없습니다."}
                </span>
              )}
              {labels.map((label) => (
                <button
                  key={label}
                  className="review-chip"
                  onClick={() =>
                    editing &&
                    (setLabelsEdited(true),
                    setLabels(labels.filter((v) => v !== label)))
                  }
                  aria-label={editing ? `${label} 삭제` : label}
                >
                  {label}
                  {editing ? " ×" : ""}
                </button>
              ))}
              <button
                className="review-chip outline"
                onClick={() => setEditing(!editing)}
              >
                + 라벨 수정
              </button>
            </div>
            {editing && (
              <div className="review-label-editor">
                <input
                  aria-label="새 카테고리"
                  placeholder="카테고리 입력 (최대 5개)"
                  maxLength={30}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                />
                <Button
                  disabled={
                    !input.trim() ||
                    labels.length >= 5 ||
                    labels.includes(input.trim())
                  }
                  onClick={() => {
                    setLabelsEdited(true);
                    setLabels([...labels, input.trim()]);
                    setInput("");
                  }}
                >
                  추가
                </Button>
              </div>
            )}
            {unreadable && (
              <>
                <p className="review-label">고위험 신호</p>
                <div className="review-signals">
                  {["없음", "있음", "모르겠음"].map((v) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name="signal"
                        checked={signal === v}
                        onChange={() => setSignal(v)}
                      />
                      {v === "모르겠음" ? "모르겠음 → 고위험군" : v}
                    </label>
                  ))}
                </div>
              </>
            )}
            <div className="review-classification">
              <p className="review-label">분류 선택</p>
              <div className="review-decisions">
                {(
                  [
                    ["risk", "고위험군", ""],
                    ["normal", "일반 편지", "우체부 앱 등록"],
                    ["discard", "폐기", "답장 불필요"],
                  ] as const
                ).map(([value, title, hint]) => (
                  <label
                    className={decision === value ? "selected" : ""}
                    key={value}
                  >
                    <input
                      type="radio"
                      name="decision"
                      checked={decision === value}
                      onChange={() => setDecision(value)}
                    />
                    <strong>{title}</strong>
                    {hint && <small>{hint}</small>}
                  </label>
                ))}
              </div>
              <textarea
                aria-label="직원 메모"
                placeholder="직원 메모 (선택)"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
              />
              <div className="review-actions">
                <Button onClick={() => setConfirm("risk")}>보류</Button>
                <Button
                  variant="primary"
                  disabled={!decision || !!invalid}
                  onClick={() => decision && setConfirm(decision)}
                >
                  분류 확정 · 다음 편지 →
                </Button>
              </div>
            </div>
          </fieldset>
          {!editable && (
            <p className="review-muted">
              {statusLabels[l.status]} · 처리 완료된 편지입니다.
            </p>
          )}
          <details className="review-history">
            <summary>분류·수정 이력 {l.history.length}건</summary>
            {l.history.map((h, i) => (
              <p key={i}>
                {h.action}
                <small>{h.note}</small>
              </p>
            ))}
          </details>
        </section>
      </div>
      {confirm && (
        <Modal
          title={
            confirm === "risk"
              ? "고위험군으로 확정할까요?"
              : "분류를 확정할까요?"
          }
          onClose={() => !task.busy && setConfirm(undefined)}
        >
          <p>
            {confirm === "normal"
              ? risk
                ? "고위험 의심 편지를 일반 편지로 변경합니다. 우체부 앱에 즉시 등록됩니다."
                : "일반 편지로 확정하여 우체부 앱에 즉시 등록합니다."
              : confirm === "risk"
                ? "고위험군으로 확정하고 다음 편지로 이동합니다."
                : "폐기 분류로 기록합니다. 원본과 이력은 유지됩니다."}
          </p>
          <TaskFeedback {...task} />
          <Button
            variant="primary"
            disabled={task.busy}
            onClick={() => void save(confirm)}
          >
            확정
          </Button>
        </Modal>
      )}
    </div>
  );
}
