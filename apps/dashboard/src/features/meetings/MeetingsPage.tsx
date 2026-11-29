import { useState } from "react";
import { navigate } from "../../app/router";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { meetingActions } from "../prototype/model";
import type {
  Letter,
  MeetingAction,
  MeetingDecision,
} from "../prototype/model";
import { selectCompletedMeetingRecords, selectMeetingAgenda } from "./agenda";
import type { MeetingAgendaFilter } from "./agenda";
import { MeetingItemDetail } from "./MeetingItemDetail";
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
import rightIcon from "../../assets/icons/figma-w02-right.svg";
const emptyDecision: MeetingDecision = {
  action: "전문 상담가 답장",
  assignee: "",
  memo: "",
  reason: "",
  todo: "",
};
function confirmationLabel(letter: Letter) {
  const record = [...letter.history]
    .reverse()
    .find(
      (entry) =>
        entry.action.includes("분류") &&
        (entry.action.includes("risk") || entry.action.includes("고위험")),
    );
  if (!record) return "확정 기록 확인 필요";
  const date = new Date(record.at);
  if (Number.isNaN(date.getTime())) return record.actor;
  const parts = new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Seoul",
  }).formatToParts(date);
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!month || !day) return record.actor;
  return `${month}.${day} · ${record.actor}`;
}
function agendaReason(letter: Letter) {
  if (letter.memo.trim()) return letter.memo.trim();
  if (letter.analysis.kind === "unreadable")
    return letter.riskSignal && letter.riskSignal !== "-"
      ? `판독 불가 · 직원: 고위험 신호 ${letter.riskSignal}`
      : "판독 불가 · 직원 직접 확인";
  return (
    letter.analysis.evidence[0] ||
    (letter.riskSignal && letter.riskSignal !== "-"
      ? `위험 신호: ${letter.riskSignal}`
      : "근거·메모 없음")
  );
}
export function MeetingsPage({
  mode = "pending",
  letterId,
}: {
  mode?: "pending" | "completed";
  letterId?: string;
}) {
  const { state, data } = usePrototype();
  const task = useTask();
  const [tab, setTab] = useState(mode);
  const [selected, setSelected] = useState("");
  const [summary, setSummary] = useState(false);
  const [search, setSearch] = useState("");
  const [roundFilter, setRoundFilter] = useState<MeetingAgendaFilter>("all");
  const meeting = state.meetings.find((m) => !m.finishedAt);
  const agenda = selectMeetingAgenda(state.letters);
  const visibleAgenda = selectMeetingAgenda(state.letters, search, roundFilter);
  const id = meeting?.letterIds.includes(selected)
    ? selected
    : meeting?.letterIds[0];
  const letter = state.letters.find((l) => l.id === id);
  const [form, setForm] = useState<MeetingDecision>(emptyDecision);
  function open(id: string) {
    setSelected(id);
    setForm(meeting?.decisions[id] ?? emptyDecision);
  }
  const completedRecords = selectCompletedMeetingRecords(
    state.meetings,
    state.letters,
  );
  const detailLetter = state.letters.find((item) => item.id === letterId);
  if (!meeting && letterId)
    return detailLetter ? (
      <MeetingItemDetail
        letter={detailLetter}
        record={completedRecords.find((item) => item.letter.id === letterId)}
        completed={mode === "completed"}
      />
    ) : (
      <Empty>편지를 찾지 못했습니다.</Empty>
    );
  return (
    <div
      className={meeting ? "meetings-page" : "meetings-page meeting-list-page"}
    >
      <header className={meeting ? "page-heading" : "meeting-list-header"}>
        <div>
          {meeting && <p className="eyebrow">W-06 · 고위험군 회의</p>}
          <h1>{meeting ? "회의 진행 중" : "회의 안건"}</h1>
          <p className={meeting ? "muted" : "meeting-list-subtitle"}>
            {meeting
              ? "먼저 접수된 순서 · 회의에서 편지별 대응 방법을 확정합니다."
              : "고위험군 회의 필요로 분류된 고민 편지예요"}
          </p>
        </div>
        {meeting && (
          <Button onClick={() => setSummary(true)}>회의 종료하기</Button>
        )}
      </header>
      <TaskFeedback {...task} />
      {!meeting && (
        <div className="meeting-list-toolbar">
          <Tabs
            value={tab}
            onChange={(id) =>
              setTab(id === "completed" ? "completed" : "pending")
            }
            items={[
              { id: "pending", label: `다음 회의 안건 ${agenda.length}` },
              {
                id: "completed",
                label: `결정 완료 ${completedRecords.length}`,
              },
            ]}
          />
          <span className="meeting-list-sort">
            {tab === "pending" ? "재논의 우선 · 먼저 온 순" : "최근 결정 순"}
          </span>
          {tab === "pending" && (
            <details className="meeting-filter-details">
              <summary>
                검색·필터{search || roundFilter !== "all" ? " · 적용 중" : ""}
              </summary>
              <div className="meeting-filter-panel">
                <label>
                  안건 검색
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="편지 코드·지역·근거"
                  />
                </label>
                <label>
                  논의 차수
                  <select
                    value={roundFilter}
                    onChange={(event) =>
                      setRoundFilter(event.target.value as MeetingAgendaFilter)
                    }
                  >
                    <option value="all">전체</option>
                    <option value="repeat">재논의</option>
                    <option value="first">1차</option>
                  </select>
                </label>
              </div>
            </details>
          )}
        </div>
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
        <section className="meeting-agenda-panel" aria-label="다음 회의 안건">
          {!agenda.length ? (
            <Empty>
              다음 회의 안건이 없습니다. 직원 분류에서 고위험군을 확정해 주세요.
            </Empty>
          ) : !visibleAgenda.length ? (
            <Empty>검색·필터에 맞는 회의 안건이 없습니다.</Empty>
          ) : (
            <table className="meeting-agenda-table">
              <thead>
                <tr>
                  <th>인덱스</th>
                  <th>카테고리</th>
                  <th>고위험 확정</th>
                  <th>근거 · 메모</th>
                  <th>논의 차수</th>
                  <th aria-label="안건 보기" />
                </tr>
              </thead>
              <tbody>
                {visibleAgenda.map((item) => (
                  <tr
                    key={item.id}
                    className={item.round > 1 ? "meeting-agenda-repeat" : ""}
                    tabIndex={0}
                    aria-label={`${item.id} 안건 결정하기`}
                    onClick={() =>
                      navigate(
                        `staff/meetings/items/${encodeURIComponent(item.id)}`,
                      )
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        navigate(
                          `staff/meetings/items/${encodeURIComponent(item.id)}`,
                        );
                      }
                    }}
                  >
                    <td>
                      <strong>{item.id}</strong>
                      <small>
                        {item.region} · {dateLabel(item.receivedAt)} 접수
                      </small>
                    </td>
                    <td>
                      {(item.keywords?.length
                        ? item.keywords
                        : item.category
                          ? [item.category]
                          : []
                      ).map((keyword) => (
                        <span className="intake-category-chip" key={keyword}>
                          {keyword}
                        </span>
                      ))}
                      {!item.keywords?.length && !item.category && "—"}
                    </td>
                    <td>{confirmationLabel(item)}</td>
                    <td
                      className="meeting-agenda-reason"
                      title={agendaReason(item)}
                    >
                      {agendaReason(item)}
                    </td>
                    <td>
                      <span
                        className={`meeting-round-chip ${item.round > 1 ? "repeat" : ""}`}
                      >
                        {item.round > 1 ? `재논의 · ${item.round}차` : "1차"}
                      </span>
                    </td>
                    <td>
                      <img src={rightIcon} alt="" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : (
        <section className="meeting-agenda-panel" aria-label="결정 완료 안건">
          {!completedRecords.length ? (
            <Empty>결정 완료된 회의 안건이 없습니다.</Empty>
          ) : (
            <table className="meeting-agenda-table meeting-completed-table">
              <thead>
                <tr>
                  <th>인덱스</th>
                  <th>카테고리</th>
                  <th>결정 결과</th>
                  <th>결정일 · 담당자</th>
                  <th>논의 차수</th>
                  <th aria-label="결정 보기" />
                </tr>
              </thead>
              <tbody>
                {completedRecords.map(
                  ({ letter: item, decision, finishedAt, round }) => (
                    <tr
                      key={item.id}
                      tabIndex={0}
                      aria-label={`${item.id} 결정 결과 보기`}
                      onClick={() =>
                        navigate(
                          `staff/meetings/completed/${encodeURIComponent(item.id)}`,
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          navigate(
                            `staff/meetings/completed/${encodeURIComponent(item.id)}`,
                          );
                        }
                      }}
                    >
                      <td>
                        <strong>{item.id}</strong>
                        <small>
                          {item.region} · {dateLabel(item.receivedAt)} 접수
                        </small>
                      </td>
                      <td>
                        {(item.keywords?.length
                          ? item.keywords
                          : item.category
                            ? [item.category]
                            : []
                        ).map((keyword) => (
                          <span className="intake-category-chip" key={keyword}>
                            {keyword}
                          </span>
                        ))}
                      </td>
                      <td>
                        <span
                          className={
                            decision.action === "일반 편지로 전환"
                              ? "meeting-result-normal"
                              : "meeting-result-risk"
                          }
                        >
                          {decision.action}
                        </span>
                      </td>
                      <td>
                        {dateLabel(finishedAt)} · {decision.assignee}
                      </td>
                      <td>
                        <span className="meeting-round-chip">{round}차</span>
                      </td>
                      <td>
                        <img src={rightIcon} alt="" />
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          )}
        </section>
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
    </div>
  );
}
