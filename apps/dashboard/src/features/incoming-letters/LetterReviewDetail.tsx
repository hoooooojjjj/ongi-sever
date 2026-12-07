import { useEffect, useRef, useState } from "react";
import type { Letter } from "../prototype/model";
import {
  categories,
  normalizeCategoryLabel,
  pending,
  priority,
  statusLabels,
  toStandardCategory,
} from "../prototype/model";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { letterReviewReady } from "../prototype/review-routing";
import { Button, Modal, TaskFeedback } from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import { evidencePositions } from "../../shared/ui/EvidenceText";
import { latestMvp } from "../prototype/api-service";
import { PrototypeProcessingPanel } from "../prototype/PrototypeProcessingPanel";
import { HeldLetterPanel } from "./HeldLetterPanel";
import { meetingIndex } from "../meetings/meetingIndex";
import {
  buildUndeterminedDetails,
  resolveDisplayConfidence,
} from "./undeterminedReason";
import { isLetterUrgent } from "./folders";
import { discardExpiryAt } from "../prototype/trash";
import backIcon from "../../assets/icons/figma-detail-back.svg";
import leftIcon from "../../assets/icons/figma-detail-left.svg";
import rightIcon from "../../assets/icons/figma-detail-right.svg";
import riskResultIcon from "../../assets/icons/figma-w041-risk-check.svg";
import normalResultIcon from "../../assets/icons/figma-w041-normal-check.svg";
import discardResultIcon from "../../assets/icons/figma-w041-discard-check.svg";
import removeLabelIcon from "../../assets/icons/figma-w04-label-remove.svg";
import addLabelIcon from "../../assets/icons/figma-w04-label-add.svg";
import normalCheckIcon from "../../assets/icons/figma-w042-normal-check.svg";

type Decision = "normal" | "risk" | "discard";
type ClassificationResult = {
  decision: Decision;
  remaining?: number;
  priorityRemaining?: number;
  nextId?: string;
};
export function LetterReviewDetail({
  letter: l,
  next,
  canPrevious,
  canNext,
  onBack,
  onNextProcessed,
  scopeFolderId,
  reviewOnly,
  trashView = false,
  position,
  total,
}: {
  letter: Letter;
  next: (offset: number) => void;
  canPrevious: boolean;
  canNext: boolean;
  onBack: () => void;
  onNextProcessed: (letterId: string) => void;
  scopeFolderId?: string;
  reviewOnly: boolean;
  trashView?: boolean;
  position: number;
  total: number;
}) {
  const { state, data } = usePrototype();
  const folder = state.folders.find((item) => item.id === l.folderId);
  const index = meetingIndex(l, folder);
  const mvpDocument = latestMvp?.documents.find((d) => d.letterId === l.id);
  const undetermined =
    l.analysis.kind === "undetermined"
      ? buildUndeterminedDetails(mvpDocument, latestMvp?.runs)
      : undefined;
  const targetRunKind =
    l.analysis.kind === "risk"
      ? "risk"
      : l.analysis.kind === "unnecessary"
        ? "replyNecessity"
        : undefined;
  const records =
    mvpDocument && targetRunKind
      ? latestMvp?.runs
          .filter(
            (run) =>
              run.documentId === mvpDocument.id &&
              run.status === "completed" &&
              run.kind === targetRunKind,
          )
          .flatMap((run) => run.output?.result.evidence ?? [])
      : undefined;
  const evidenceReasonMap: Record<string, string> = {
    ...(l.analysis.evidenceReasons ?? {}),
  };
  const evidenceReferenceMap: Record<
    string,
    NonNullable<Letter["analysis"]["ragReferences"]>[number]
  > = {
    ...(l.analysis.evidenceReferences ?? {}),
  };
  const ragRefById = new Map(
    (l.analysis.ragReferences ?? [])
      .filter((ref) => ref.polarity === "risk_indicator")
      .map((ref) => [ref.id, ref]),
  );
  for (const rec of records ?? []) {
    const quote = typeof rec.quote === "string" ? rec.quote : "";
    const reason =
      typeof (rec as { reason?: unknown }).reason === "string"
        ? (rec as { reason: string }).reason.trim()
        : "";
    if (quote && reason && !evidenceReasonMap[quote]) {
      evidenceReasonMap[quote] = reason;
    }
    const refId =
      typeof (rec as { referenceId?: unknown }).referenceId === "string"
        ? (rec as { referenceId: string }).referenceId
        : "";
    const refSummary =
      typeof (rec as { referenceSummary?: unknown }).referenceSummary ===
      "string"
        ? (rec as { referenceSummary: string }).referenceSummary.trim()
        : "";
    const ref = refId ? ragRefById.get(refId) : undefined;
    if (quote && ref && !evidenceReferenceMap[quote]) {
      evidenceReferenceMap[quote] = refSummary
        ? { ...ref, appliedSummary: refSummary }
        : ref;
    }
  }
  const evidenceNotes = Object.fromEntries(
    Object.entries(evidenceReasonMap).map(([quote, reason]) => [
      quote,
      { title: reason },
    ]),
  );
  const task = useTask();
  const submitting = useRef(false);
  const [processed, setProcessed] = useState<ClassificationResult>();
  const [focusEvidence, setFocusEvidence] = useState<{
    quote: string;
    nonce: number;
  }>();
  const unreadable =
    ["unreadable", "failed"].includes(l.processing.ocrStatus) ||
    l.analysis.kind === "unreadable";
  const ocrFailed = l.processing.ocrStatus === "failed";
  const ocrUnavailable = ocrFailed || l.processing.ocrStatus === "unreadable";
  const missingAddressSkipped =
    l.addressStatus === "missing" && l.processing.aiStatus === "skipped";
  const directReview =
    unreadable ||
    (!missingAddressSkipped && l.processing.aiStatus !== "completed");
  const risk = l.analysis.kind === "risk";
  const normalAnalysis =
    l.analysis.kind === "normal" && l.processing.aiStatus === "completed";
  const showEvidenceHighlights =
    !unreadable &&
    !normalAnalysis &&
    !missingAddressSkipped &&
    l.analysis.kind !== "undetermined";
  const editable = l.status === "pending" && !l.decision;
  const finalized = !editable && !!l.decision;
  const canRestore =
    trashView &&
    l.status === "discarded" &&
    l.decision === "discard" &&
    !!l.discardedAt &&
    Date.now() < discardExpiryAt(l.discardedAt);
  const finalDecisionLabel =
    l.decision === "risk"
      ? "고위험군 회의 필요"
      : l.decision === "normal"
        ? "일반 편지"
        : "폐기 · 답장 불필요";
  const [labels, setLabels] = useState(l.keywords ?? []);
  const [labelsEdited, setLabelsEdited] = useState(false);
  useEffect(() => {
    if (!labelsEdited) setLabels(l.keywords ?? []);
  }, [l.keywords, labelsEdited]);
  const [input, setInput] = useState("");
  const [editing, setEditing] = useState(false);
  const [signal, setSignal] = useState(l.riskSignal);
  const [signalEdited, setSignalEdited] = useState(false);
  useEffect(() => {
    if (!signalEdited) setSignal(l.riskSignal);
  }, [l.riskSignal, signalEdited]);
  const [memo, setMemo] = useState(l.memo);
  const [memoEdited, setMemoEdited] = useState(false);
  useEffect(() => {
    if (!memoEdited) setMemo(l.memo);
  }, [l.memo, memoEdited]);
  // Pending letters start from the AI recommendation; completed letters show the staff decision.
  const [decision, setDecision] = useState<Decision | "">(
    l.decision ??
      (l.analysis.kind === "risk"
        ? "risk"
        : l.analysis.kind === "normal"
          ? "normal"
          : ""),
  );
  const [confirm, setConfirm] = useState<"hold">();
  const [holdReason, setHoldReason] = useState(l.holdReason ?? "");
  const [holdReasonOption, setHoldReasonOption] = useState("");
  const selectedHoldReason =
    holdReasonOption === "기타"
      ? holdReason.trim()
        ? `기타 · ${holdReason.trim()}`
        : ""
      : [holdReasonOption, holdReason.trim()].filter(Boolean).join(" · ");
  useEffect(() => {
    setHoldReason((prev) => (prev ? prev : (l.holdReason ?? "")));
  }, [l.holdReason]);
  const confidence = resolveDisplayConfidence(
    l.analysis.confidence,
    mvpDocument,
    latestMvp?.runs,
  );
  async function save(value: Decision | "hold") {
    if (submitting.current || processed) return;
    submitting.current = true;
    const ok = await task.run(() =>
      data.classify({
        ids: [l.id],
        decision: value,
        category:
          labels.map((item) => toStandardCategory(item)).find(Boolean) ??
          (directReview ? "기타" : undefined),
        keywords: labels,
        memo,
        riskSignal: directReview ? signal : l.riskSignal,
        manualReview: true,
        holdReason: value === "hold" ? selectedHoldReason : undefined,
      }),
    );
    if (ok) {
      setConfirm(undefined);
      if (value === "hold") {
        if (canNext) next(1);
        else onBack();
        return;
      }
      const snapshot = data.getSnapshot();
      const updated = snapshot.letters.find((item) => item.id === l.id);
      const expectedStatus =
        value === "normal"
          ? "available"
          : value === "risk"
            ? "meeting"
            : "discarded";
      const refreshed =
        updated?.decision === value && updated.status === expectedStatus;
      const scope = refreshed
        ? snapshot.letters.filter(
            (item) =>
              (!scopeFolderId || item.folderId === scopeFolderId) &&
              pending(item) &&
              (!reviewOnly || letterReviewReady(item)),
          )
        : [];
      const nextLetter = [...scope]
        .filter(letterReviewReady)
        .sort(
          (a, b) =>
            Number(priority(b)) - Number(priority(a)) ||
            a.receivedAt.localeCompare(b.receivedAt) ||
            a.id.localeCompare(b.id),
        )[0];
      setProcessed({
        decision: value,
        remaining: refreshed ? scope.length : undefined,
        priorityRemaining: refreshed
          ? scope.filter(isLetterUrgent).length
          : undefined,
        nextId: nextLetter?.id,
      });
    } else {
      submitting.current = false;
    }
  }
  const invalid =
    directReview &&
    (!labels.length ||
      !signal ||
      (signal === "모르겠음" && decision === "normal"));
  return (
    <div
      className={`review-detail ${finalized ? "review-detail-finalized" : ""} ${unreadable ? "review-detail-unreadable" : risk ? "review-detail-risk" : l.analysis.kind === "normal" ? "review-detail-normal" : ""}`}
    >
      <nav className="review-crumb">
        <button className="review-back" onClick={onBack}>
          <img src={backIcon} alt="" />
          목록으로
        </button>
        <span>
          {trashView ? "휴지통" : "고민 편지 분류"}&nbsp; › &nbsp;
          {index.title}
        </span>
      </nav>
      <header className="review-heading">
        <h1>{index.title}</h1>
        <span className="review-letter-code">{index.code}</span>
        <span className="review-chip">
          {l.region || folder?.region || "지역 정보 없음"} · 수거{" "}
          {folder?.volunteer || "수거자 정보 없음"}
        </span>
        <span className="review-chip">
          {new Date(l.receivedAt)
            .toLocaleDateString("en-US", {
              timeZone: "Asia/Seoul",
              month: "2-digit",
              day: "2-digit",
            })
            .replace("/", ".")}{" "}
          접수
        </span>
        <div className="review-navigation">
          <button
            aria-label="이전 편지"
            disabled={!canPrevious}
            onClick={() => next(-1)}
          >
            <img src={leftIcon} alt="" />
          </button>
          <span>
            {isLetterUrgent(l) ? "우선 검토" : "편지"} {position} / {total}
          </span>
          <button
            aria-label="다음 편지"
            disabled={!canNext}
            onClick={() => next(1)}
          >
            <img src={rightIcon} alt="" />
          </button>
        </div>
      </header>
      {!processed && <TaskFeedback {...task} />}
      {l.status === "held" && (
        <HeldLetterPanel key={`${l.id}-held`} letter={l} />
      )}
      <div className="review-columns">
        <section className="review-document">
          <DocumentViewer
            pages={l.pages}
            text={l.text}
            unreadable={ocrUnavailable}
            title={unreadable ? "원본 사본" : "촬영본"}
            textFirst={!unreadable}
            evidence={showEvidenceHighlights ? l.analysis.evidence : []}
            evidencePositions={
              showEvidenceHighlights && mvpDocument && records
                ? evidencePositions(l.text, mvpDocument.pages, records)
                : undefined
            }
            focusEvidence={focusEvidence}
            initialTab={unreadable ? "image" : "text"}
            showEvidenceList={false}
            numberedEvidence={showEvidenceHighlights}
            analysisNotes={
              risk && !Object.keys(evidenceNotes).length
                ? l.analysis.riskSignals
                : []
            }
            evidenceNotes={showEvidenceHighlights ? evidenceNotes : {}}
            compactTools={unreadable}
          />
        </section>
        <section className="review-panel">
          {finalized && (
            <div className={`review-final-decision ${l.decision}`}>
              <span>직원 최종 분류</span>
              <strong>{finalDecisionLabel}</strong>
              <small>
                직원이 확정한 결과입니다. 아래 AI 분석은 당시의 참고용
                추천입니다.
              </small>
            </div>
          )}
          <header>
            <h2>{unreadable ? "직원 판독 필요" : "AI 사전 분석"}</h2>
            <span className={`review-chip ${unreadable ? "unreadable" : ""}`}>
              {unreadable ? "판독 불가" : "참고용"}
            </span>
          </header>
          {unreadable ? (
            <div className="review-unreadable">
              {ocrFailed
                ? "OCR 처리 중 오류가 발생했어요. 원인은 처리 상태에서 확인해 주세요."
                : ocrUnavailable
                  ? "OCR이 글씨를 판독하지 못했어요."
                  : "AI가 글씨를 읽지 못해 분석하지 않았어요."}
              <br />
              원본을 직접 읽고 분류해 주세요.
            </div>
          ) : (
            <>
              <div
                className={`review-result ${l.processing.aiStatus !== "completed" ? "neutral" : risk ? "risk" : "normal"}`}
              >
                <strong>
                  {l.processing.aiStatus === "failed"
                    ? "AI 분석 실패"
                    : ["pending", "processing"].includes(l.processing.aiStatus)
                      ? "AI 분석 대기·진행 중"
                      : risk
                        ? "고위험 의심"
                        : l.analysis.kind === "unnecessary"
                          ? l.addressStatus === "missing"
                            ? "폐기 추천 · 회신 주소 미기재"
                            : "답장 불필요 검토"
                          : l.analysis.kind === "normal"
                            ? "일반 편지"
                            : "AI 판단 유보 · 직원 확인 필요"}
                </strong>
                {l.processing.aiStatus === "completed" &&
                  (risk || normalAnalysis) && (
                    <div className="review-confidence">
                      고위험 가능성 {risk ? "높음" : "낮음"} · 신뢰도{" "}
                      <strong>
                        {confidence != null ? `${confidence}%` : "미제공"}
                      </strong>
                    </div>
                  )}
              </div>
              {l.addressStatus === "missing" && (
                <p className="review-muted">
                  {risk
                    ? "회신 주소 미기재: 고위험 의심으로 우선 검토 대상이나 편지에서 회신 주소를 찾지 못했어요. 원본 사본을 확인해 주세요."
                    : missingAddressSkipped
                      ? "회신 주소 미기재: 편지에서 회신 주소를 찾지 못해 AI 분석을 생략하고 폐기를 추천했어요. 원본 사본을 확인해 주세요."
                      : "회신 주소 미기재: 편지에서 회신 주소를 찾지 못해 폐기를 추천했어요. 원본 사본을 확인해 주세요."}
                </p>
              )}
              {l.analysis.kind === "undetermined" && (
                <div className="review-undetermined-reason">
                  <p className="review-label">판단 유보 사유</p>
                  {undetermined?.items.length ? (
                    <ul className="review-undetermined-list">
                      {undetermined.items.map((item) => (
                        <li
                          key={item.kind}
                          className={item.deferred ? "deferred" : undefined}
                        >
                          <div className="review-undetermined-head">
                            <strong>{item.label}</strong>
                            <span
                              className={`review-undetermined-badge ${item.deferred ? "deferred" : ""}`}
                            >
                              {item.statusLabel}
                            </span>
                          </div>
                          {item.summary && <p>{item.summary}</p>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="review-muted">
                      고위험 신호 또는 답장 필요성 분석에서 판단을 유보했습니다.
                      원문과 근거를 확인하고 직원이 분류해 주세요.
                    </p>
                  )}
                  {undetermined?.hasUncertainOcr && (
                    <p className="review-undetermined-note">
                      참고: OCR 전사에 불확실하거나 판독이 어려운 구간이
                      포함되어 AI가 보수적으로 판단을 유보했을 수 있어요. 원본
                      이미지를 함께 확인해 주세요.
                    </p>
                  )}
                </div>
              )}
              {!missingAddressSkipped &&
                l.analysis.kind !== "undetermined" &&
                (normalAnalysis ? (
                  <div className="review-normal-reason">
                    <p className="review-label">분류 근거 (AI 결과 요약)</p>
                    <div className="review-normal-summary">
                      <p>
                        {l.analysis.summary?.trim() ||
                          (l.analysis.riskSignals.length === 0
                            ? "AI는 일반 편지를 추천했고, 결과에 기록된 고위험 신호는 없어요. 원문을 확인하고 최종 분류해 주세요."
                            : "AI는 일반 편지를 추천했지만 위험 신호도 기록했습니다. 원문을 확인하고 최종 분류해 주세요.")}
                      </p>
                      {l.analysis.riskSignals.length === 0 && (
                        <div className="review-normal-check">
                          <img src={normalCheckIcon} alt="" />
                          <span>AI 결과에 기록된 고위험 신호</span>
                          <strong>없음</strong>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {risk &&
                      l.analysis.riskTier &&
                      l.analysis.riskTier !== "none" && (
                        <div className="review-evidence-reason">
                          <strong>검토 긴급도</strong>
                          <span>
                            {l.analysis.riskTier === "immediate_crisis"
                              ? "즉시 위기 검토 (자살·타해·극심 절망 신호)"
                              : "정신건강·전문상담 검토 (질환 악화·트라우마·치료 이슈)"}
                          </span>
                        </div>
                      )}
                    {risk && l.analysis.riskChecklist && (
                      <details className="review-evidence-ref">
                        <summary>
                          <span className="review-evidence-ref-label">
                            9대 체크리스트
                          </span>
                          <span className="review-evidence-ref-main">
                            <strong>
                              감지 항목{" "}
                              {
                                [
                                  l.analysis.riskChecklist.suicidalThought,
                                  l.analysis.riskChecklist.suicidalIntent,
                                  l.analysis.riskChecklist.specificPlan,
                                  l.analysis.riskChecklist.pastHistory,
                                  l.analysis.riskChecklist
                                    .depressionHopelessness,
                                  l.analysis.riskChecklist.socialIsolation,
                                  l.analysis.riskChecklist.mentalHealthProblem,
                                  l.analysis.riskChecklist.harmToOthers,
                                ].filter((v) => v === "detected").length
                              }
                              개 · 보호 요인{" "}
                              {l.analysis.riskChecklist.protectiveFactors ===
                              "present"
                                ? "확인됨"
                                : l.analysis.riskChecklist.protectiveFactors ===
                                    "limited"
                                  ? "제한적"
                                  : "미확인"}
                            </strong>
                          </span>
                          <span
                            className="review-evidence-ref-chevron"
                            aria-hidden="true"
                          >
                            ▾
                          </span>
                        </summary>
                        <div className="review-rag-body">
                          <p>
                            {[
                              [
                                "자살 사고",
                                l.analysis.riskChecklist.suicidalThought,
                              ],
                              [
                                "자살 의도",
                                l.analysis.riskChecklist.suicidalIntent,
                              ],
                              [
                                "구체적 계획",
                                l.analysis.riskChecklist.specificPlan,
                              ],
                              [
                                "과거 이력",
                                l.analysis.riskChecklist.pastHistory,
                              ],
                              [
                                "우울·절망",
                                l.analysis.riskChecklist.depressionHopelessness,
                              ],
                              [
                                "사회적 고립",
                                l.analysis.riskChecklist.socialIsolation,
                              ],
                              [
                                "정신건강 문제",
                                l.analysis.riskChecklist.mentalHealthProblem,
                              ],
                              [
                                "타인 위해",
                                l.analysis.riskChecklist.harmToOthers,
                              ],
                            ]
                              .filter(([, status]) => status !== "none")
                              .map(
                                ([label, status]) =>
                                  `${label}(${status === "detected" ? "감지" : "불확실"})`,
                              )
                              .join(" · ") || "세부 감지 항목 없음"}
                          </p>
                        </div>
                      </details>
                    )}
                    <p className="review-label">
                      {risk ? "고위험 근거" : "답장 불필요 근거"}
                    </p>
                    {l.analysis.evidence.length ? (
                      l.analysis.evidence.map((e, i) => (
                        <div className="review-evidence-item" key={i}>
                          <blockquote>
                            <button
                              type="button"
                              className="review-evidence-link"
                              title="원문에서 근거 보기"
                              onClick={() =>
                                setFocusEvidence((current) => ({
                                  quote: e,
                                  nonce: (current?.nonce ?? 0) + 1,
                                }))
                              }
                            >
                              <span className="review-evidence-badge">
                                근거 {i + 1}
                              </span>
                              <span>“{e}”</span>
                            </button>
                          </blockquote>
                          {evidenceReasonMap[e] && (
                            <div className="review-evidence-reason">
                              <strong>AI 분석</strong>
                              <span>{evidenceReasonMap[e]}</span>
                            </div>
                          )}
                          {risk &&
                            evidenceReferenceMap[e] &&
                            evidenceReferenceMap[e].polarity ===
                              "risk_indicator" && (
                              <details className="review-evidence-ref">
                                <summary>
                                  <span className="review-evidence-ref-label">
                                    참고 기준
                                  </span>
                                  <span className="review-evidence-ref-main">
                                    <strong>
                                      {evidenceReferenceMap[e].title}
                                    </strong>
                                    <small>
                                      {evidenceReferenceMap[
                                        e
                                      ].sourceOrg.includes("·") &&
                                      evidenceReferenceMap[e].sourceOrg.length >
                                        16
                                        ? `${evidenceReferenceMap[e].sourceOrg.split("·")[0].trim()} 외`
                                        : evidenceReferenceMap[e]
                                            .sourceOrg}{" "}
                                      · 유사도{" "}
                                      {Math.round(
                                        evidenceReferenceMap[e].similarity *
                                          100,
                                      )}
                                      %
                                    </small>
                                  </span>
                                  <span
                                    className="review-evidence-ref-chevron"
                                    aria-hidden="true"
                                  >
                                    ▾
                                  </span>
                                </summary>
                                <div className="review-rag-body">
                                  <p>
                                    {evidenceReferenceMap[e].appliedSummary ||
                                      evidenceReferenceMap[e].summary}
                                  </p>
                                  <div className="review-rag-footer">
                                    <small className="review-rag-source">
                                      출처: {evidenceReferenceMap[e].sourceOrg}{" "}
                                      ·{" "}
                                      {evidenceReferenceMap[e].sourceTitle
                                        .replace(/,\s*제목\s*번역/g, "")
                                        .replace(/년\s*(갱신|개정)/g, "")}
                                    </small>
                                    {evidenceReferenceMap[e].sourceUrl && (
                                      <a
                                        href={evidenceReferenceMap[e].sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        원문 보기 ↗
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </details>
                            )}
                        </div>
                      ))
                    ) : (
                      <p className="review-muted">
                        제공된 근거 문장이 없습니다.
                      </p>
                    )}
                  </>
                ))}
              {!Object.keys(evidenceReasonMap).length &&
                l.analysis.riskSignals.length > 0 && (
                  <div className="review-risk-signals">
                    <p className="review-label">위험 신호</p>
                    {l.analysis.riskSignals.map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                )}
            </>
          )}
          {(["pending", "processing", "failed"].includes(
            l.processing.aiStatus,
          ) ||
            ["pending", "processing", "failed"].includes(
              l.processing.ocrStatus,
            )) && (
            <PrototypeProcessingPanel
              job={l.processing}
              target="letter"
              id={l.id}
              canRetry={editable}
            />
          )}
          <fieldset disabled={!editable || task.busy} className="review-form">
            {!missingAddressSkipped && (
              <>
                <div className="review-category-heading">
                  <p className="review-label">
                    카테고리 (
                    {finalized
                      ? "확정 당시 저장값"
                      : unreadable
                        ? "직접 선택 · 복수"
                        : "AI 추천 · 수정 가능"}
                    )
                  </p>
                  {unreadable && editable && (
                    <button type="button" onClick={() => setEditing(!editing)}>
                      {editing ? "닫기" : "+ 직접 입력"}
                    </button>
                  )}
                </div>
                {unreadable && editable && (
                  <div
                    className="review-category-picker"
                    aria-label="카테고리 직접 선택"
                  >
                    {categories.map((category) => {
                      const selected = labels.some(
                        (item) => normalizeCategoryLabel(item) === category,
                      );
                      return (
                        <button
                          type="button"
                          key={category}
                          aria-pressed={selected}
                          disabled={!selected && labels.length >= 5}
                          onClick={() => {
                            setLabelsEdited(true);
                            setLabels(
                              selected
                                ? labels.filter(
                                    (item) =>
                                      normalizeCategoryLabel(item) !== category,
                                  )
                                : [...labels, category],
                            );
                          }}
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>
                )}
                {(!unreadable ||
                  finalized ||
                  labels.some((label) => !toStandardCategory(label))) && (
                  <div className="review-labels">
                    {!labels.length && !unreadable && (
                      <span className="review-muted">
                        저장된 AI 카테고리가 없습니다.
                      </span>
                    )}
                    {labels
                      .filter(
                        (label) =>
                          !unreadable ||
                          finalized ||
                          !toStandardCategory(label),
                      )
                      .map((label) => (
                        <button
                          key={label}
                          type="button"
                          className="review-chip review-category-label"
                          onClick={() => {
                            setLabelsEdited(true);
                            setLabels(
                              labels.filter((value) => value !== label),
                            );
                          }}
                          aria-label={`${label} 삭제`}
                        >
                          {label}
                          {editable && <img src={removeLabelIcon} alt="" />}
                        </button>
                      ))}
                    {!unreadable && editable && (
                      <button
                        type="button"
                        className="review-chip outline review-category-add"
                        onClick={() => setEditing(!editing)}
                      >
                        {!editing && <img src={addLabelIcon} alt="" />}
                        {editing ? "닫기" : "라벨 추가"}
                      </button>
                    )}
                  </div>
                )}
                {editing && editable && (
                  <>
                    {!unreadable && (
                      <div
                        className="review-category-picker"
                        aria-label="표준 카테고리 선택"
                      >
                        {categories.map((category) => {
                          const selected = labels.some(
                            (item) => normalizeCategoryLabel(item) === category,
                          );
                          return (
                            <button
                              type="button"
                              key={category}
                              aria-pressed={selected}
                              disabled={!selected && labels.length >= 5}
                              onClick={() => {
                                setLabelsEdited(true);
                                setLabels(
                                  selected
                                    ? labels.filter(
                                        (item) =>
                                          normalizeCategoryLabel(item) !==
                                          category,
                                      )
                                    : [...labels, category],
                                );
                              }}
                            >
                              {category}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="review-label-editor">
                      <input
                        aria-label="새 카테고리"
                        placeholder="카테고리 직접 입력 (최대 5개)"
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
                  </>
                )}
              </>
            )}
            {directReview && (
              <>
                <p className="review-label">
                  고위험 신호{unreadable ? "" : " (직접 확인)"}
                </p>
                <div className="review-signals">
                  {["없음", "있음", "모르겠음"].map((v) => (
                    <label key={v}>
                      <input
                        type="radio"
                        name="signal"
                        checked={signal === v}
                        onChange={() => {
                          setSignalEdited(true);
                          setSignal(v);
                        }}
                      />
                      {v === "모르겠음" ? "모르겠음 → 고위험군" : v}
                    </label>
                  ))}
                </div>
              </>
            )}
            <div className="review-classification">
              <p className="review-label">
                {finalized ? "직원 확정 분류" : "분류 선택"}
              </p>
              <div className="review-decisions">
                {(
                  [
                    ["risk", "고위험군 회의 필요", "회의 안건 · 앱 미등록"],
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
                      value={value}
                      checked={decision === value}
                      onChange={() => setDecision(value)}
                    />
                    <strong>{title}</strong>
                    {hint && <small>{hint}</small>}
                  </label>
                ))}
              </div>
              <p className="review-label">메모 (내부용)</p>
              {unreadable ? (
                <textarea
                  className="review-reading-memo"
                  aria-label="읽은 내용 메모"
                  value={memo}
                  onChange={(e) => {
                    setMemoEdited(true);
                    setMemo(e.target.value);
                  }}
                />
              ) : (
                <textarea
                  aria-label="직원 메모"
                  placeholder={
                    decision === "risk"
                      ? "회의 안건에 함께 표시돼요 (선택)"
                      : "우체부 앱에 표시되지 않아요 (선택)"
                  }
                  value={memo}
                  onChange={(e) => {
                    setMemoEdited(true);
                    setMemo(e.target.value);
                  }}
                />
              )}
              {editable && (
                <div className="review-actions">
                  <Button onClick={() => setConfirm("hold")}>보류</Button>
                  <Button
                    variant="primary"
                    disabled={!decision || !!invalid}
                    onClick={() => decision && void save(decision)}
                  >
                    분류 확정
                  </Button>
                </div>
              )}
            </div>
          </fieldset>
          {trashView && (
            <div className="trash-detail-restore">
              <p>
                휴지통에 보관 중인 편지입니다. 원문과 분류 이력을 확인한 뒤
                복원할 수 있어요.
              </p>
              <Button
                variant="primary"
                disabled={!canRestore || task.busy}
                onClick={() => {
                  void (async () => {
                    const ok = await task.run(
                      () => data.restoreDiscarded(l.id),
                      "분류 필요 목록으로 복원했습니다.",
                    );
                    if (ok) onBack();
                  })();
                }}
              >
                {task.busy ? "복원 중…" : "분류 필요 목록으로 복원"}
              </Button>
              {!canRestore && (
                <small>복원 가능 기간을 확인할 수 없습니다.</small>
              )}
            </div>
          )}
          {!editable && !finalized && (
            <p className="review-muted">
              {statusLabels[l.status]} · 처리 완료된 편지입니다.
            </p>
          )}
        </section>
      </div>
      <details className="review-history">
        <summary>분류·수정 이력 {l.history.length}건</summary>
        {l.history.map((h, i) => (
          <p key={i}>
            {h.action}
            <small>{h.note}</small>
          </p>
        ))}
      </details>
      {confirm === "hold" && (
        <Modal
          title="보류 사유를 입력해 주세요"
          showHeader={false}
          focusDialog
          className="letter-hold-dialog"
          onClose={() => !task.busy && setConfirm(undefined)}
        >
          <div className="letter-hold-content">
            <div className="letter-hold-heading">
              <h2>보류 사유를 입력해 주세요</h2>
              <p>사유를 써야 보류할 수 있어요.</p>
            </div>
            <div className="letter-hold-reason-box">
              <div
                className="letter-hold-options"
                aria-label="자주 쓰는 보류 사유"
              >
                {["판독 확인 필요", "추가 논의 필요", "기타"].map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={holdReasonOption === option}
                    onClick={() =>
                      setHoldReasonOption(
                        holdReasonOption === option ? "" : option,
                      )
                    }
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="letter-hold-text-wrap">
                <textarea
                  aria-label="보류 사유 추가 입력"
                  maxLength={200}
                  value={holdReason}
                  onChange={(event) => setHoldReason(event.target.value)}
                />
                <span>{holdReason.length} / 200</span>
              </div>
            </div>
            <TaskFeedback {...task} />
            <div className="letter-hold-actions">
              <Button
                onClick={() => !task.busy && setConfirm(undefined)}
                disabled={task.busy}
              >
                취소
              </Button>
              <Button
                variant="primary"
                disabled={task.busy || !selectedHoldReason}
                onClick={() => void save("hold")}
              >
                보류하기
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {processed && (
        <Modal
          title="분류 확정 결과"
          showHeader={false}
          focusDialog
          className="letter-result-dialog"
          onClose={() => {}}
        >
          <div
            className={`reply-result-modal letter-classification-result ${processed.decision}`}
          >
            <img
              className="reply-result-icon"
              src={
                processed.decision === "risk"
                  ? riskResultIcon
                  : processed.decision === "normal"
                    ? normalResultIcon
                    : discardResultIcon
              }
              alt=""
            />
            <div className="reply-result-copy">
              <h2>
                <span>
                  {processed.decision === "risk"
                    ? "고위험군"
                    : processed.decision === "normal"
                      ? "일반"
                      : "폐기"}
                </span>
                <br />
                편지로 확정되었습니다.
              </h2>
              <p>
                {processed.decision === "risk" ? (
                  "고위험군 편지는 회의 안건으로 이동합니다."
                ) : processed.decision === "normal" ? (
                  "일반 편지는 우체부에게 이동합니다."
                ) : (
                  <>
                    폐기 편지는 휴지통으로 이동합니다.
                    <br />
                    6개월 안에는 휴지통에서 복원할 수 있어요.
                  </>
                )}
              </p>
            </div>
            <dl className="reply-result-summary">
              <div>
                <dt>편지</dt>
                <dd>{index.code}</dd>
              </div>
              <div>
                <dt>분류</dt>
                <dd>
                  {processed.decision === "risk"
                    ? "고위험군 회의 필요"
                    : processed.decision === "normal"
                      ? "일반 편지 · 우체부 앱 등록"
                      : "폐기 · 답장 불필요"}
                </dd>
              </div>
              <div>
                <dt>
                  {processed.decision === "risk"
                    ? "남은 우선 검토"
                    : "남은 분류 필요"}
                </dt>
                <dd>
                  {(processed.decision === "risk"
                    ? processed.priorityRemaining
                    : processed.remaining) === undefined
                    ? "확인 필요"
                    : `${processed.decision === "risk" ? processed.priorityRemaining : processed.remaining}통`}
                </dd>
              </div>
            </dl>
            {processed.remaining === 0 && (
              <p className="reply-result-empty">
                남은 분류 대상 편지가 없습니다.
              </p>
            )}
            {!processed.nextId &&
              processed.remaining !== undefined &&
              processed.remaining > 0 && (
                <p className="reply-result-empty">
                  다음 편지는 분석이 끝난 뒤 검토할 수 있습니다.
                </p>
              )}
            <div className="reply-result-actions">
              <Button onClick={onBack}>목록으로 돌아가기</Button>
              <Button
                variant="primary"
                disabled={!processed.nextId}
                onClick={() =>
                  processed.nextId && onNextProcessed(processed.nextId)
                }
              >
                다음 편지 검토하기 →
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
