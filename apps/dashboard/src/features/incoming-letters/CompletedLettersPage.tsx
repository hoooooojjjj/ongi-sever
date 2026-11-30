import { useState } from "react";
import type { Folder, Letter, Meeting } from "../prototype/model";
import { meetingIndex } from "../meetings/meetingIndex";
import { selectCompletedMeetingRecords } from "../meetings/agenda";
import { navigate } from "../../app/router";
import { mailboxPath } from "./mailboxes";
import backIcon from "../../assets/icons/figma-w021-back.svg";
import rightIcon from "../../assets/icons/figma-w02-right.svg";
import { ArchiveTabs } from "./ArchiveTabs";

function confirmationAt(letter: Letter) {
  if (letter.status === "held" && letter.heldAt) return letter.heldAt;
  const action =
    letter.status === "held"
      ? "직원 분류: hold"
      : `직원 분류: ${letter.decision}`;
  return letter.history.filter((item) => item.action === action).at(-1)?.at;
}

function confirmationLabel(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return "—";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")}.${part("day")} ${part("hour")}:${part("minute")}`;
}

function confirmationTime(letter: Letter) {
  const value = confirmationAt(letter);
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function CompletedLettersPage({
  letters,
  folders,
  meetings,
}: {
  letters: Letter[];
  folders: Folder[];
  meetings: Meeting[];
}) {
  const [region, setRegion] = useState("");
  const regions = Array.from(
    new Set(folders.map((folder) => folder.region)),
  ).filter(Boolean);
  const completedMeetingIds = new Set(
    selectCompletedMeetingRecords(meetings, letters).map(
      (record) => record.letter.id,
    ),
  );
  const visible = letters
    .filter(
      (letter) =>
        (letter.status === "held" ||
          letter.decision === "normal" ||
          letter.decision === "risk") &&
        (!region || letter.region === region),
    )
    .sort(
      (a, b) =>
        confirmationTime(b) - confirmationTime(a) ||
        b.receivedAt.localeCompare(a.receivedAt) ||
        a.id.localeCompare(b.id),
    );

  return (
    <section className="completed-letter-page" aria-label="분류 완료된 편지">
      <header className="completed-letter-header">
        <h1>분류 완료된 편지</h1>
        <select
          className="intake-select intake-select-region"
          aria-label="지역 선택"
          value={region}
          onChange={(event) => setRegion(event.target.value)}
        >
          <option value="">지역 전체</option>
          {regions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </header>
      <nav className="completed-letter-navigation" aria-label="편지 목록 이동">
        <button type="button" onClick={() => navigate(mailboxPath("all"))}>
          <img src={backIcon} alt="" /> 분류가 필요한 편지로
        </button>
      </nav>
      <ArchiveTabs active="complete" />
      <h2>분류가 끝난 편지 {visible.length}통 · 최근 확정 순</h2>
      <div className="completed-letter-table-wrap">
        <table className="completed-letter-table">
          <thead>
            <tr>
              <th>인덱스 · 편지 ID</th>
              <th>수거 지역 · 수거자</th>
              <th>분류 결과</th>
              <th>이동 위치</th>
              <th>확정 일시</th>
              <th aria-label="상세 이동" />
            </tr>
          </thead>
          <tbody>
            {visible.map((letter) => {
              const folder = folders.find(
                (item) => item.id === letter.folderId,
              );
              const index = meetingIndex(letter, folder);
              const held = letter.status === "held";
              const result = held
                ? "보류"
                : letter.decision === "risk"
                  ? "고위험군"
                  : "일반 편지";
              const meetingPending =
                letter.decision === "risk" && letter.status === "meeting";
              const meetingCompleted =
                letter.decision === "risk" &&
                completedMeetingIds.has(letter.id) &&
                !meetingPending;
              const destination = held
                ? `분류 대기 · 사유: ${letter.holdReason?.trim() || "기록 없음"}`
                : meetingPending
                  ? "회의 안건으로 이동"
                  : meetingCompleted
                    ? "회의 결정 완료"
                    : letter.decision === "risk"
                      ? "회의 기록 확인 필요"
                      : "우체부 앱에 등록";
              const open = () =>
                navigate(
                  meetingPending
                    ? `staff/meetings/items/${encodeURIComponent(letter.id)}/from/records`
                    : meetingCompleted
                      ? `staff/meetings/completed/${encodeURIComponent(letter.id)}/from/records`
                      : `staff/letters/records/letters/${encodeURIComponent(letter.id)}`,
                );
              return (
                <tr
                  key={letter.id}
                  tabIndex={0}
                  aria-label={`${index.title} 편지 상세 보기`}
                  onClick={open}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      open();
                    }
                  }}
                >
                  <td>
                    <strong>{index.title}</strong>
                    <small>{index.code}</small>
                  </td>
                  <td>
                    {letter.region || folder?.region || "지역 정보 없음"} ·{" "}
                    {folder?.volunteer || "수거자 정보 없음"}
                  </td>
                  <td>
                    <span
                      className={`completed-letter-result ${held ? "held" : letter.decision === "risk" ? "risk" : "normal"}`}
                    >
                      {result}
                    </span>
                  </td>
                  <td className="completed-letter-destination">
                    {destination}
                  </td>
                  <td
                    className="completed-letter-date"
                    title={confirmationAt(letter) || "확정 일시 기록 없음"}
                  >
                    {confirmationLabel(confirmationAt(letter))}
                  </td>
                  <td>
                    <img src={rightIcon} alt="" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && (
          <p className="completed-letter-empty">분류 기록이 없습니다.</p>
        )}
      </div>
    </section>
  );
}
