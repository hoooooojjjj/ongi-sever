import { useState } from "react";
import { navigate } from "../../app/router";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
import {
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Select,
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
import { meetingIndex, meetingResultLabel } from "./meetingIndex";

export function MeetingItemDetail({
  letter,
  folder,
  record,
  completed,
}: {
  letter: Letter;
  folder?: Folder;
  record?: CompletedMeetingRecord;
  completed: boolean;
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [action, setAction] = useState<MeetingAction | "">("");
  const [assignee, setAssignee] = useState("");
  const [memo, setMemo] = useState("");
  const [reason, setReason] = useState("");
  const [todo, setTodo] = useState("");
  const [confirmation, setConfirmation] = useState<MeetingDecision | null>(
    null,
  );
  const index = meetingIndex(letter, folder);
  const back = () =>
    navigate(completed ? "staff/meetings/completed" : "staff/meetings");
  if (completed && !record)
    return (
      <Empty>
        완료된 회의 결정을 찾지 못했습니다.{" "}
        <Button onClick={back}>목록으로</Button>
      </Empty>
    );
  if (!completed && letter.status !== "meeting")
    return (
      <Empty>
        이 편지는 현재 회의 안건이 아닙니다.{" "}
        <Button onClick={back}>목록으로</Button>
      </Empty>
    );
  const valid =
    !!action &&
    !!assignee.trim() &&
    (action !== "재논의" || (!!reason.trim() && !!todo.trim()));
  const prepare = () => {
    if (!valid || !action) return;
    setConfirmation({ action, assignee: assignee.trim(), memo, reason, todo });
  };
  return (
    <div className="meeting-item-detail">
      <nav className="review-crumb">
        <button className="review-back" type="button" onClick={back}>
          목록으로
        </button>
        <span>회의 안건&nbsp; › &nbsp;{index.code}</span>
      </nav>
      <header className="meeting-item-heading">
        <div>
          <h1>
            {index.title}
            {index.synthetic && (
              <span className="meeting-index-demo">시연용 주소</span>
            )}
          </h1>
          <p>
            {index.code} ·{" "}
            {completed
              ? `${record!.round}차 결정 완료`
              : `${letter.round}차 안건`}
          </p>
        </div>
      </header>
      <div className="meeting-item-columns">
        <Card>
          <h2>고민 편지 원본</h2>
          <DocumentViewer
            pages={letter.pages}
            text={letter.text}
            evidence={letter.analysis.evidence}
            unreadable={letter.analysis.kind === "unreadable"}
          />
          <details className="review-history">
            <summary>기존 판단·회의 이력 {letter.history.length}건</summary>
            {letter.history.map((entry, index) => (
              <p key={index}>
                {dateLabel(entry.at)} · {entry.action}
                {entry.note && <small>{entry.note}</small>}
              </p>
            ))}
          </details>
        </Card>
        <Card>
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
              <p className="muted">
                편지 한 통의 결과를 확정합니다. 재논의는 다음 회의 안건에
                남습니다.
              </p>
              <fieldset disabled={task.busy}>
                <Select
                  label="대응 방식"
                  value={action}
                  onChange={(event) =>
                    setAction(event.target.value as MeetingAction | "")
                  }
                >
                  <option value="">결과를 선택해 주세요</option>
                  {meetingActions.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </Select>
                <Field label="담당자 (필수)">
                  <input
                    value={assignee}
                    onChange={(event) => setAssignee(event.target.value)}
                  />
                </Field>
                <Field label="메모 (내부용 · 선택)">
                  <textarea
                    value={memo}
                    onChange={(event) => setMemo(event.target.value)}
                  />
                </Field>
                {action === "재논의" && (
                  <>
                    <Select
                      label="재논의 사유 (필수)"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    >
                      <option value="">선택해 주세요</option>
                      {[
                        "정보 부족",
                        "전문가 의견 필요",
                        "외부 기관 회신 대기",
                        "기타",
                      ].map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </Select>
                    <Field label="다음 회의까지 할 일 (필수)">
                      <textarea
                        value={todo}
                        onChange={(event) => setTodo(event.target.value)}
                      />
                    </Field>
                  </>
                )}
                <Button variant="primary" disabled={!valid} onClick={prepare}>
                  이 편지 결과 확정
                </Button>
              </fieldset>
              {!confirmation && <TaskFeedback {...task} />}
            </>
          )}
        </Card>
      </div>
      {confirmation && (
        <Modal
          title="회의 결과를 확정할까요?"
          onClose={() => !task.busy && setConfirmation(null)}
        >
          <p>
            {letter.id} · {confirmation.action}
          </p>
          <p>
            {confirmation.action === "재논의"
              ? `확정하면 다음 회의 안건에 ${letter.round + 1}차로 남습니다.`
              : "확정하면 결정 완료 목록에 기록됩니다."}
          </p>
          <TaskFeedback {...task} />
          <div className="row">
            <Button disabled={task.busy} onClick={() => setConfirmation(null)}>
              취소
            </Button>
            <Button
              variant="primary"
              disabled={task.busy}
              onClick={async () => {
                const saved = await task.run(
                  () =>
                    data.recordMeetingDecision({
                      letterId: letter.id,
                      decision: confirmation,
                    }),
                  "이 편지의 회의 결과를 확정했습니다.",
                );
                if (saved)
                  navigate(
                    confirmation.action === "재논의"
                      ? "staff/meetings"
                      : "staff/meetings/completed",
                  );
              }}
            >
              결정 확정
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
