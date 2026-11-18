import { useState } from "react";
import { shortCode } from "../../shared/code";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { meetingActions } from "../prototype/model";
import type { MeetingAction, MeetingDecision } from "../prototype/model";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Select,
  Tabs,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import { DocumentViewer } from "../../shared/ui/DocumentViewer";
const emptyDecision: MeetingDecision = {
  action: "전문 상담가 답장",
  assignee: "",
  memo: "",
  reason: "",
  todo: "",
};
export function MeetingsPage() {
  const { state, data } = usePrototype();
  const task = useTask();
  const [tab, setTab] = useState("pending");
  const [selected, setSelected] = useState("");
  const [summary, setSummary] = useState(false);
  const meeting = state.meetings.find((m) => !m.finishedAt);
  const agenda = state.letters
    .filter((l) => l.status === "meeting")
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  const id = meeting?.letterIds.includes(selected)
    ? selected
    : meeting?.letterIds[0];
  const letter = state.letters.find((l) => l.id === id);
  const [form, setForm] = useState<MeetingDecision>(emptyDecision);
  function open(id: string) {
    setSelected(id);
    setForm(meeting?.decisions[id] ?? emptyDecision);
  }
  const completed = state.meetings.filter((m) => m.finishedAt);
  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">W-06 · 고위험군 회의</p>
          <h1>{meeting ? "회의 진행 중" : "회의 안건"}</h1>
          <p className="muted">
            먼저 접수된 순서 · 고위험군 편지는 우체부에게 공개되지 않습니다.
          </p>
        </div>
        {meeting ? (
          <Button onClick={() => setSummary(true)}>회의 종료하기</Button>
        ) : (
          <Button
            variant="primary"
            disabled={!agenda.length || task.busy}
            onClick={async () => {
              if (
                await task.run(
                  () => data.startMeeting(),
                  "현재 안건으로 회의를 시작했습니다.",
                )
              ) {
                setTab("pending");
                setForm(emptyDecision);
                setSelected("");
              }
            }}
          >
            회의 시작 · 안건 {agenda.length}통
          </Button>
        )}
      </header>
      <TaskFeedback {...task} />
      {!meeting && (
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "pending", label: `다음 회의 안건 ${agenda.length}` },
            { id: "completed", label: `결정 완료 기록 ${completed.length}` },
          ]}
        />
      )}
      {meeting && letter ? (
        <div className="meeting-grid">
          <Card>
            <h2>안건 {meeting.letterIds.length}통</h2>
            <p>
              {Object.keys(meeting.decisions).length} /{" "}
              {meeting.letterIds.length} 결정 임시 저장
            </p>
            {meeting.letterIds.map((id, i) => {
              const l = state.letters.find((l) => l.id === id)!;
              return (
                <button
                  key={id}
                  className={`agenda-item ${id === letter.id ? "chosen" : ""}`}
                  onClick={() => open(id)}
                >
                  <strong>
                    {i + 1}. {id}
                  </strong>
                  <small>
                    {l.region} · {dateLabel(l.receivedAt)}
                  </small>
                  <Badge>
                    {meeting.decisions[id]?.action ?? "대기"} ·{" "}
                    {meeting.rounds[id]}차
                  </Badge>
                </button>
              );
            })}
          </Card>
          <Card>
            <h2>{letter.id}</h2>
            <DocumentViewer
              pages={letter.pages}
              text={letter.text}
              evidence={letter.analysis.evidence}
              unreadable={letter.analysis.kind === "unreadable"}
            />
            <h3>이전 판단·회의 기록</h3>
            {letter.history.map((h, i) => (
              <p className="history" key={i}>
                {dateLabel(h.at)} · {h.action}
                <small>{h.note}</small>
              </p>
            ))}
          </Card>
          <Card>
            <h2>회의 결정</h2>
            <p className="muted">
              대응 방식은 설계 자료의 임시안입니다. 외부 기관이나 상담가에게
              실제로 전달하지 않습니다.
            </p>
            <fieldset disabled={task.busy}>
              <Select
                label="대응 방식"
                value={form.action}
                onChange={(e) =>
                  setForm({ ...form, action: e.target.value as MeetingAction })
                }
              >
                {meetingActions.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </Select>
              <Field label="담당자 (필수)">
                <input
                  value={form.assignee}
                  onChange={(e) =>
                    setForm({ ...form, assignee: e.target.value })
                  }
                  placeholder="시연 담당자"
                />
              </Field>
              <Field label="회의 메모 (필수)">
                <textarea
                  value={form.memo}
                  onChange={(e) => setForm({ ...form, memo: e.target.value })}
                />
              </Field>
              {form.action === "재논의" && (
                <>
                  <Select
                    label="재논의 사유"
                    value={form.reason}
                    onChange={(e) =>
                      setForm({ ...form, reason: e.target.value })
                    }
                  >
                    <option value="">선택해 주세요</option>
                    {[
                      "정보 부족",
                      "전문가 의견 필요",
                      "외부 기관 회신 대기",
                      "기타",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </Select>
                  <Field label="다음 회의까지 할 일">
                    <textarea
                      value={form.todo}
                      onChange={(e) =>
                        setForm({ ...form, todo: e.target.value })
                      }
                    />
                  </Field>
                  <p className="notice">
                    다음 회의에 {letter.round + 1}차로 다시 올라옵니다.
                  </p>
                </>
              )}
              <Button
                variant="primary"
                disabled={
                  !form.assignee.trim() ||
                  !form.memo.trim() ||
                  (form.action === "재논의" &&
                    (!form.reason || !form.todo.trim()))
                }
                onClick={async () => {
                  if (
                    await task.run(
                      () =>
                        data.saveMeetingDecision({
                          letterId: letter.id,
                          decision: form,
                        }),
                      "결정을 임시 저장했습니다. 회의 결과 확정 시 반영됩니다.",
                    )
                  ) {
                    const next =
                      meeting.letterIds[
                        meeting.letterIds.indexOf(letter.id) + 1
                      ];
                    if (next) open(next);
                  }
                }}
              >
                이 편지 결정 저장 · 다음 →
              </Button>
            </fieldset>
            <p className="muted">
              회의 결과 확정 전에는 결정을 수정할 수 있습니다.
            </p>
          </Card>
        </div>
      ) : tab === "pending" ? (
        <Card>
          {!agenda.length ? (
            <Empty>
              다음 회의 안건이 없습니다. 직원 분류에서 고위험군을 확정해 주세요.
            </Empty>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>순서</th>
                    <th>코드</th>
                    <th>접수</th>
                    <th>근거 · 메모</th>
                    <th>논의 차수</th>
                  </tr>
                </thead>
                <tbody>
                  {agenda.map((l, i) => (
                    <tr key={l.id}>
                      <td>{i + 1}</td>
                      <td>{shortCode(l.id)}</td>
                      <td>
                        {l.region}
                        <small>{dateLabel(l.receivedAt)}</small>
                      </td>
                      <td>
                        {l.memo || l.analysis.evidence[0] || "직원 직접 확인"}
                      </td>
                      <td>
                        <Badge tone={l.round >= 3 ? "danger" : "warning"}>
                          {l.round}차{l.round >= 3 ? " · 반복 재논의 확인" : ""}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <>
          {!completed.length && <Empty>확정된 회의가 없습니다.</Empty>}
          {completed
            .slice()
            .reverse()
            .map((m) => (
              <Card key={m.id}>
                <h2>
                  {m.id} · {dateLabel(m.finishedAt!)}
                </h2>
                <p>시연 직원 참여 · 읽기 전용</p>
                {m.letterIds.map((id) => (
                  <div className="history" key={id}>
                    <strong>
                      {id} · {m.rounds[id]}차 ·{" "}
                      {m.decisions[id]?.action ?? "미논의 · 다음 회의"}
                    </strong>
                    <p>
                      {m.decisions[id]?.assignee} · {m.decisions[id]?.memo}
                    </p>
                    <p>
                      {m.decisions[id]?.reason} {m.decisions[id]?.todo}
                    </p>
                  </div>
                ))}
              </Card>
            ))}
        </>
      )}
      {summary && meeting && (
        <Modal
          title="회의 결과를 확정할까요?"
          onClose={() => {
            if (!task.busy) setSummary(false);
          }}
        >
          <p>
            결정 {Object.keys(meeting.decisions).length}통 · 미논의{" "}
            {meeting.letterIds.length - Object.keys(meeting.decisions).length}통
          </p>
          <p className="notice">
            미논의 편지는 다음 회의로 유지됩니다. 재논의는 차수가 증가하고 일반
            전환 편지는 우체부에게 공개됩니다.
          </p>
          {meeting.letterIds.map((id) => (
            <p key={id}>
              <strong>{id}</strong> ·{" "}
              {meeting.decisions[id]?.action ?? "미논의 · 다음 회의"}
            </p>
          ))}
          <TaskFeedback {...task} />
          <div className="row">
            <Button disabled={task.busy} onClick={() => setSummary(false)}>
              회의로 돌아가기
            </Button>
            <Button
              variant="primary"
              disabled={task.busy}
              onClick={async () => {
                if (
                  await task.run(
                    () => data.finishMeeting(),
                    "회의 결과를 확정했습니다.",
                  )
                ) {
                  setSummary(false);
                  setTab("completed");
                  setSelected("");
                }
              }}
            >
              회의 결과 최종 확정
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
