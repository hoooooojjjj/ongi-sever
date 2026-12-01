import { useState } from "react";
import { navigate } from "../../app/router";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import {
  Button,
  Empty,
  Field,
  Modal,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { meetingActions } from "../prototype/model";
import type {
  Folder,
  Letter,
  MeetingAction,
  MeetingDecision,
} from "../prototype/model";
import type { CompletedMeetingRecord } from "./agenda";
import {
  selectCompletedMeetingRecords,
  selectMeetingAgenda,
  selectRelatedMeetingRecords,
} from "./agenda";
import { meetingIndex, meetingResultLabel } from "./meetingIndex";
import backIcon from "../../assets/icons/figma-detail-back.svg";
import leftIcon from "../../assets/icons/figma-detail-left.svg";
import rightIcon from "../../assets/icons/figma-detail-right.svg";
import successIcon from "../../assets/icons/figma-letter-success.svg";

const actionDescriptions: Record<MeetingAction, string> = {
  "전문 상담가 답장": "온기 전문가 그룹이 직접 답장",
  "외부 기관 연계": "상담센터 · 지자체 연계",
  "일반 편지로 전환": "우체부 앱에 등록",
  재논의: "다음 회의 안건으로 다시 올림",
};

export function MeetingItemDetail({
  letter,
  folder,
  record,
  completed,
  fromCompletedLetters = false,
}: {
  letter: Letter;
  folder?: Folder;
  record?: CompletedMeetingRecord;
  completed: boolean;
  fromCompletedLetters?: boolean;
}) {
  const { data, state } = usePrototype();
  const task = useTask();
  const [action, setAction] = useState<MeetingAction | "">(
    letter.round > 1 ? "재논의" : meetingActions[0],
  );
  const [assignee, setAssignee] = useState("");
  const [memo, setMemo] = useState("");
  const [processed, setProcessed] = useState<{
    decision: MeetingDecision;
    nextId?: string;
  } | null>(null);
  const index = meetingIndex(letter, folder);
  const related = completed
    ? []
    : selectRelatedMeetingRecords(letter, state.meetings, state.letters);
  const sequence = completed
    ? selectCompletedMeetingRecords(state.meetings, state.letters).map(
        (item) => item.letter.id,
      )
    : selectMeetingAgenda(state.letters).map((item) => item.id);
  const position = sequence.indexOf(letter.id);
  const detailPath = (id: string, showCompleted = completed) =>
    `staff/meetings/${showCompleted ? "completed" : "items"}/${encodeURIComponent(id)}${fromCompletedLetters ? "/from/records" : ""}`;
  const move = (offset: number) => {
    const id = sequence[position + offset];
    if (id) navigate(detailPath(id));
  };
  const confidence =
    letter.processing.aiStatus === "completed"
      ? letter.analysis.confidence
      : null;
  const classified = [...letter.history]
    .reverse()
    .find((entry) => entry.action.includes("분류"));
  const back = () =>
    navigate(
      fromCompletedLetters
        ? "staff/letters/records"
        : completed
          ? "staff/meetings/completed"
          : "staff/meetings",
    );
  if (completed && !record)
    return (
      <Empty>
        완료된 회의 결정을 찾지 못했습니다.{" "}
        <Button onClick={back}>목록으로</Button>
      </Empty>
    );
  if (!completed && letter.status !== "meeting" && !processed)
    return (
      <Empty>
        이 편지는 현재 회의 안건이 아닙니다.{" "}
        <Button onClick={back}>목록으로</Button>
      </Empty>
    );
  const valid = !!action && !!assignee.trim() && !task.busy && !processed;
  const submit = async () => {
    if (!valid || !action) return;
    const decision: MeetingDecision = {
      action,
      assignee: assignee.trim(),
      memo: memo.trim(),
      reason: "",
      todo: "",
    };
    const saved = await task.run(
      () => data.recordMeetingDecision({ letterId: letter.id, decision }),
      "이 편지의 회의 결과를 기록했습니다.",
    );
    if (!saved) return;
    const nextId = selectMeetingAgenda(data.getSnapshot().letters).find(
      (item) => item.id !== letter.id,
    )?.id;
    setProcessed({ decision, nextId });
  };
  return (
    <div className="meeting-item-detail">
      <nav className="review-crumb">
        <button className="review-back" type="button" onClick={back}>
          <img src={backIcon} alt="" />
          목록으로
        </button>
        <span>
          {fromCompletedLetters ? "분류 완료된 편지" : "회의 안건"}&nbsp; ›
          &nbsp;{index.title}
        </span>
      </nav>
      <header className="meeting-item-heading">
        <h1>{index.title}</h1>
        {index.synthetic && (
          <span className="meeting-index-demo">시연용 주소</span>
        )}
        <span className="meeting-item-code">{index.code}</span>
        <span className="review-chip">{letter.region}</span>
        <span className="review-chip">{dateLabel(letter.receivedAt)} 접수</span>
        <div className="review-navigation" aria-label="회의 안건 이동">
          <button
            aria-label="이전 안건"
            disabled={position <= 0}
            onClick={() => move(-1)}
          >
            <img src={leftIcon} alt="" />
          </button>
          <span>
            안건 {position + 1} / {sequence.length}
          </span>
          <button
            aria-label="다음 안건"
            disabled={position < 0 || position >= sequence.length - 1}
            onClick={() => move(1)}
          >
            <img src={rightIcon} alt="" />
          </button>
        </div>
      </header>
      <div className="meeting-item-columns">
        <section className="review-document">
          <DocumentViewer
            pages={letter.pages}
            text={letter.text}
            evidence={letter.analysis.evidence}
            unreadable={
              letter.analysis.kind === "unreadable" ||
              ["unreadable", "failed"].includes(letter.processing.ocrStatus)
            }
            showEvidenceList={false}
            numberedEvidence
            analysisNotes={
              letter.analysis.evidenceReasons &&
              Object.keys(letter.analysis.evidenceReasons).length
                ? []
                : letter.analysis.riskSignals
            }
            evidenceNotes={Object.fromEntries(
              Object.entries(letter.analysis.evidenceReasons ?? {}).map(
                ([quote, reason]) => [quote, { title: reason }],
              ),
            )}
          />
        </section>
        <section className="meeting-item-panel">
          {completed ? (
            <>
              <h2>확정된 회의 결과</h2>
              <dl className="meeting-decision-record">
                <dt>결정 결과</dt>
                <dd>{meetingResultLabel(record!.decision.action)}</dd>
                <dt>결정일 · 담당자</dt>
                <dd>
                  {dateLabel(record!.finishedAt)} · {record!.decision.assignee}
                </dd>
                <dt>메모</dt>
                <dd>{record!.decision.memo || "기록된 메모 없음"}</dd>
                {record!.decision.reason && (
                  <>
                    <dt>재논의 사유</dt>
                    <dd>{record!.decision.reason}</dd>
                  </>
                )}
                {record!.decision.todo && (
                  <>
                    <dt>다음 회의까지 할 일</dt>
                    <dd>{record!.decision.todo}</dd>
                  </>
                )}
              </dl>
            </>
          ) : (
            <>
              <h2>회의 결과 기록</h2>
              <div
                className={`meeting-ai-summary ${letter.analysis.kind === "risk" ? "risk" : "neutral"}`}
              >
                <strong>
                  {letter.processing.aiStatus === "completed" &&
                  letter.analysis.kind === "risk"
                    ? "고위험 의심"
                    : "AI 판단 정보 확인 필요"}
                </strong>
                {letter.analysis.kind === "risk" &&
                  confidence !== null &&
                  confidence < 100 && (
                    <span>고위험 가능성 높음 · 신뢰도 {confidence}%</span>
                  )}
              </div>
              <p className="meeting-classified">
                {classified
                  ? `${dateLabel(classified.at)} ${classified.actor} 분류`
                  : "직원 분류 기록 확인 필요"}{" "}
                · 논의 {letter.round}차
              </p>
              <fieldset disabled={task.busy}>
                <div
                  className="meeting-action-options"
                  role="radiogroup"
                  aria-label="대응 방식"
                >
                  <span className="meeting-field-label">대응 방식</span>
                  {meetingActions.map((item) => (
                    <label
                      key={item}
                      className={action === item ? "selected" : ""}
                    >
                      <input
                        type="radio"
                        name={`meeting-action-${letter.id}`}
                        value={item}
                        checked={action === item}
                        onChange={() => setAction(item)}
                      />
                      <span>
                        <strong>{item}</strong>
                        <small>{actionDescriptions[item]}</small>
                      </span>
                    </label>
                  ))}
                </div>
                <Field label="담당자 (필수)">
                  <input
                    value={assignee}
                    onChange={(event) => setAssignee(event.target.value)}
                    placeholder="담당자 이름"
                  />
                </Field>
                <Field
                  label={
                    action === "재논의"
                      ? "메모 · 다음 회의까지 확인할 것 (선택)"
                      : "메모 (내부용 · 선택)"
                  }
                >
                  <textarea
                    value={memo}
                    onChange={(event) => setMemo(event.target.value)}
                    placeholder="회의 메모 · 회의 기록에 함께 남아요 (선택)"
                  />
                </Field>
                <Button variant="primary" disabled={!valid} onClick={submit}>
                  {task.busy
                    ? "기록 중…"
                    : action === "재논의"
                      ? "재논의로 넘기기"
                      : "회의 결과 기록"}
                </Button>
              </fieldset>
              {!processed && <TaskFeedback {...task} />}
              <section
                className="meeting-related"
                aria-labelledby="meeting-related-title"
              >
                <h3 id="meeting-related-title">연관된 이전 회의 기록</h3>
                <p>
                  공통 태그 또는 편지 원문의 표현을 기준으로 찾았어요. 결과를
                  직접 확인하고 판단해 주세요.
                </p>
                {related.length ? (
                  <ul>
                    {related.map((item) => {
                      const relatedIndex = meetingIndex(
                        item.letter,
                        state.folders.find(
                          (folder) => folder.id === item.letter.folderId,
                        ),
                      );
                      return (
                        <li key={item.letter.id}>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(detailPath(item.letter.id, true))
                            }
                            aria-label={`${relatedIndex.title}의 이전 회의 결과 보기`}
                          >
                            <strong>{relatedIndex.title}</strong>
                            <span>
                              {meetingResultLabel(item.decision.action)} ·{" "}
                              {dateLabel(item.finishedAt)}
                            </span>
                            <small>
                              {item.sharedTags.length > 0 &&
                                `공통 태그: ${item.sharedTags.join(", ")}`}
                              {item.sharedTags.length > 0 &&
                                item.sharedWords.length > 0 &&
                                " · "}
                              {item.sharedWords.length > 0 &&
                                `원문 공통 표현: ${item.sharedWords.slice(0, 3).join(", ")}`}
                            </small>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="meeting-related-empty">
                    공통 태그나 원문 표현이 확인된 이전 회의 기록이 없습니다.
                  </p>
                )}
              </section>
            </>
          )}
        </section>
      </div>
      {processed && (
        <Modal
          title="회의 결과 기록 완료"
          showHeader={false}
          focusDialog
          className="meeting-result-dialog"
          onClose={() => {}}
        >
          <div className="reply-result-modal meeting-result-modal">
            <img className="reply-result-icon" src={successIcon} alt="" />
            <div className="reply-result-copy">
              <h2>회의 결과가 기록됐어요</h2>
              <p>
                {processed.decision.action === "재논의"
                  ? "이 편지는 다음 회의 안건으로 다시 올라가요."
                  : processed.decision.action === "일반 편지로 전환"
                    ? "이 편지는 우체부 앱에 등록돼요."
                    : processed.decision.action === "외부 기관 연계"
                      ? "이 편지는 외부 기관 연계 대상으로 넘어가요."
                      : "이 편지는 전문 상담가 답장으로 넘어가요."}
              </p>
            </div>
            <dl className="reply-result-summary">
              <div>
                <dt>편지</dt>
                <dd>{index.code}</dd>
              </div>
              <div>
                <dt>대응 방식</dt>
                <dd>{processed.decision.action}</dd>
              </div>
              <div>
                <dt>담당자</dt>
                <dd>{processed.decision.assignee}</dd>
              </div>
            </dl>
            <div className="reply-result-actions">
              <Button onClick={back}>
                {fromCompletedLetters
                  ? "분류 완료 목록으로"
                  : "회의 안건 목록으로"}
              </Button>
              <Button
                variant="primary"
                disabled={!processed.nextId}
                onClick={() =>
                  processed.nextId &&
                  navigate(detailPath(processed.nextId, false))
                }
              >
                다음 안건 보기 →
              </Button>
            </div>
            {!processed.nextId && (
              <p className="reply-result-empty">남은 회의 안건이 없습니다.</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
