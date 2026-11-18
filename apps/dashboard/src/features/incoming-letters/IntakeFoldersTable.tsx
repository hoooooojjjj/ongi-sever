import { Empty } from "../../shared/ui/Primitives";
import type { FolderSummary } from "./folders";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function formatFolderDisplayTitle(
  collectedAt: string,
  region: string,
): string {
  try {
    const d = new Date(collectedAt);
    if (Number.isNaN(d.getTime())) return `${region} 접수`;
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const day = WEEKDAYS[d.getDay()];
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yy}.${mm}.${dd}.(${day}).${hh}:${min}.${region}`;
  } catch {
    return `${region} 접수`;
  }
}

function formatMonthDay(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  return `${month}.${day < 10 ? "0" + day : day}`;
}

export function IntakeFoldersTable({
  folders,
  now: _now,
  onOpen,
}: {
  folders: FolderSummary[];
  now: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="intake-table-container">
      <table
        className="intake-folders-table"
        aria-label="고민 편지 접수 폴더 목록"
      >
        <thead>
          <tr>
            <th className="col-folder">접수 폴더 (묶음)</th>
            <th className="col-letters">편지</th>
            <th className="col-urgent">우선 검토</th>
            <th className="col-normal">일반</th>
            <th className="col-discard">자동 폐기</th>
            <th className="col-deadline">자동 등록까지</th>
            <th className="col-status">상태</th>
            <th className="col-action" aria-label="이동"></th>
          </tr>
        </thead>
        <tbody>
          {folders.map((summary) => {
            const {
              folder,
              total,
              urgentCount,
              normalCount,
              discardCount,
              isNew,
              isAnalyzing,
              isCompleted,
              daysLeft,
              reviewDueAt,
            } = summary;

            // 검수할 우선 검토 항목이 있는 미완료 폴더는 좌측 노란색 바 & 연노랑 배경 하이라이트
            const isHighlightRow =
              !isCompleted && !isAnalyzing && urgentCount > 0;
            const isUrgentDeadline =
              !isCompleted && daysLeft !== null && daysLeft <= 3;
            const dueDateFormatted = formatMonthDay(reviewDueAt);
            const displayTitle = formatFolderDisplayTitle(
              folder.collectedAt,
              folder.region,
            );

            return (
              <tr
                key={folder.id}
                className={`folder-row ${
                  isHighlightRow ? "folder-row-highlight" : ""
                } ${isUrgentDeadline ? "folder-row-urgent" : ""} ${
                  isCompleted ? "folder-row-completed" : ""
                }`}
                onClick={() => onOpen(folder.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen(folder.id);
                  }
                }}
              >
                {/* 1. 접수 폴더 (묶음) */}
                <td className="col-folder">
                  <div className="folder-name-cell">
                    <span className="folder-icon" aria-hidden="true">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 18 18"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M2.25 4.5C2.25 4.30109 2.32902 4.11032 2.46967 3.96967C2.61032 3.82902 2.80109 3.75 3 3.75H6.75L8.25 5.25H15C15.1989 5.25 15.3897 5.32902 15.5303 5.46967C15.671 5.61032 15.75 5.80109 15.75 6V13.5C15.75 13.6989 15.671 13.8897 15.5303 14.0303C15.3897 14.171 15.1989 14.25 15 14.25H3C2.80109 14.25 2.61032 14.171 2.46967 14.0303C2.32902 13.8897 2.25 13.6989 2.25 13.5V4.5Z"
                          stroke="#8A5A00"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span
                      className="folder-title"
                      title={`${displayTitle} (${folder.id} · ${folder.volunteer})`}
                    >
                      {displayTitle}
                    </span>
                    {isNew && (
                      <span className="badge-new" aria-label="미열람 접수">
                        NEW
                      </span>
                    )}
                  </div>
                </td>

                {/* 2. 편지 수 */}
                <td className="col-letters">
                  <span className="letters-count">{total}통</span>
                </td>

                {/* 3. 우선 검토 */}
                <td className="col-urgent">
                  {isAnalyzing ? (
                    <span className="chip chip-analyzing">분석 중</span>
                  ) : urgentCount > 0 ? (
                    <span className="chip chip-urgent">{urgentCount}통</span>
                  ) : (
                    <span className="chip chip-zero">0</span>
                  )}
                </td>

                {/* 4. 일반 (피그마: 분석 중이거나 등록 완료면 '—', 그 외 숫자) */}
                <td className="col-normal">
                  <span className="cell-count">
                    {isAnalyzing || (isCompleted && normalCount === 0)
                      ? "—"
                      : normalCount}
                  </span>
                </td>

                {/* 5. 자동 폐기 (피그마: 분석 중이면 '—', 그 외 숫자) */}
                <td className="col-discard">
                  <span className="cell-count">
                    {isAnalyzing ? "—" : discardCount}
                  </span>
                </td>

                {/* 6. 자동 등록까지 */}
                <td className="col-deadline">
                  {isCompleted ? (
                    <span className="dday-text dday-none">—</span>
                  ) : daysLeft === 0 ? (
                    <span className="dday-text dday-today">
                      D-0 · 오늘 자동 등록
                    </span>
                  ) : daysLeft !== null && daysLeft <= 3 ? (
                    <span className="dday-text dday-urgent">
                      D-{daysLeft} · {dueDateFormatted}
                    </span>
                  ) : daysLeft !== null ? (
                    <span className="dday-text dday-normal">
                      D-{daysLeft} · {dueDateFormatted}
                    </span>
                  ) : (
                    <span className="dday-text dday-none">—</span>
                  )}
                </td>

                {/* 7. 상태 */}
                <td className="col-status">
                  {isCompleted ? (
                    <span className="status-chip status-completed">
                      등록 완료
                    </span>
                  ) : isAnalyzing ? (
                    <span className="status-chip status-analyzing">
                      AI 분석 중
                    </span>
                  ) : urgentCount > 0 ? (
                    <span className="status-chip status-reviewing">
                      검수 중
                    </span>
                  ) : (
                    <span className="status-chip status-done">
                      우선 검토 완료
                    </span>
                  )}
                </td>

                {/* 8. 이동 화살표 */}
                <td className="col-action">
                  <span className="action-arrow" aria-hidden="true">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M6 3.3335L10.6667 8.00016L6 12.6668"
                        stroke="#A8A49A"
                        strokeWidth="1.33333"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!folders.length && <Empty>조건에 맞는 접수 폴더가 없습니다.</Empty>}
    </div>
  );
}
