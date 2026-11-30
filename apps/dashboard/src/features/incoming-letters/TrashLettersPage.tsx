import { useState } from "react";
import type { Folder, Letter } from "../prototype/model";
import { discardExpiryAt } from "../prototype/trash";
import { usePrototype, useTask } from "../prototype/PrototypeContext";
import { meetingIndex } from "../meetings/meetingIndex";
import { navigate } from "../../app/router";
import { mailboxPath } from "./mailboxes";
import { ArchiveTabs } from "./ArchiveTabs";
import backIcon from "../../assets/icons/figma-w021-back.svg";

function discardTime(letter: Letter) {
  const time = letter.discardedAt ? Date.parse(letter.discardedAt) : NaN;
  return Number.isFinite(time) ? time : undefined;
}

function timeLabel(value?: number) {
  if (value === undefined) return "—";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("month")}.${part("day")} ${part("hour")}:${part("minute")}`;
}

function discardReason(letter: Letter) {
  const memo = letter.memo.trim();
  if (memo) return memo;
  if (
    letter.analysis.kind === "unnecessary" ||
    letter.analysis.necessity === "unnecessary"
  )
    return "답장 불필요 (AI 추천 · 직원 확정)";
  return "직원 답장 불필요 확정";
}

export function TrashLettersPage({
  letters,
  folders,
}: {
  letters: Letter[];
  folders: Folder[];
}) {
  const { data } = usePrototype();
  const task = useTask();
  const [region, setRegion] = useState("");
  const regions = Array.from(
    new Set(folders.map((folder) => folder.region)),
  ).filter(Boolean);
  const visible = letters
    .filter(
      (letter) =>
        letter.status === "discarded" &&
        letter.decision === "discard" &&
        (!region || letter.region === region),
    )
    .sort(
      (a, b) =>
        (discardTime(b) ?? 0) - (discardTime(a) ?? 0) ||
        a.id.localeCompare(b.id),
    );

  return (
    <section
      className="completed-letter-page trash-letter-page"
      aria-label="휴지통"
    >
      <header className="completed-letter-header">
        <h1>휴지통</h1>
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
      <ArchiveTabs active="trash" />
      {task.error && (
        <p className="trash-letter-feedback" role="alert">
          {task.error}
        </p>
      )}
      {task.message && (
        <p className="trash-letter-feedback" role="status">
          {task.message}
        </p>
      )}
      <div className="completed-letter-table-wrap">
        <table className="completed-letter-table trash-letter-table">
          <thead>
            <tr>
              <th>인덱스 · 편지 ID</th>
              <th>수거 지역 · 수거자</th>
              <th>폐기 근거</th>
              <th>폐기 일시</th>
              <th>자동 삭제까지</th>
              <th aria-label="복원" />
            </tr>
          </thead>
          <tbody>
            {visible.map((letter) => {
              const folder = folders.find(
                (item) => item.id === letter.folderId,
              );
              const index = meetingIndex(letter, folder);
              const at = discardTime(letter);
              const remaining =
                at === undefined
                  ? undefined
                  : Math.ceil(
                      (discardExpiryAt(letter.discardedAt!) - Date.now()) /
                        86400000,
                    );
              const canRestore = remaining !== undefined && remaining > 0;
              const open = () =>
                navigate(
                  `staff/discards/letters/${encodeURIComponent(letter.id)}`,
                );
              return (
                <tr
                  key={letter.id}
                  tabIndex={0}
                  aria-label={`${index.title} 편지 내용 보기`}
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
                      className="trash-letter-reason"
                      title={discardReason(letter)}
                    >
                      {discardReason(letter)}
                    </span>
                  </td>
                  <td
                    className="completed-letter-date"
                    title={letter.discardedAt || "폐기 일시 기록 없음"}
                  >
                    {timeLabel(at)}
                  </td>
                  <td className="trash-letter-countdown">
                    {remaining === undefined
                      ? "—"
                      : `D-${Math.max(0, remaining)}`}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="trash-letter-restore"
                      disabled={task.busy || !canRestore}
                      aria-label={`${index.title} 복원`}
                      onClick={(event) => {
                        event.stopPropagation();
                        void task.run(
                          () => data.restoreDiscarded(letter.id),
                          "분류 필요 목록으로 복원했습니다.",
                        );
                      }}
                    >
                      복원
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && (
          <p className="completed-letter-empty">휴지통에 편지가 없습니다.</p>
        )}
      </div>
      <p className="trash-letter-notice">
        폐기된 편지는 6개월 동안 보관돼요. 그 안에는 복원할 수 있어요.
      </p>
    </section>
  );
}
