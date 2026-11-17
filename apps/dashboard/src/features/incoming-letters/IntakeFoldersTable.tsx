import { Empty, dateLabel } from "../../shared/ui/Primitives";
import type { FolderSummary } from "./folders";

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

            const isUrgentRow =
              !isCompleted && daysLeft !== null && daysLeft <= 3;
            const dueDateFormatted = formatMonthDay(reviewDueAt);

            return (
              <tr
                key={folder.id}
                className={`folder-row ${isUrgentRow ? "folder-row-urgent" : ""} ${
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
                        width="20"
                        height="18"
                        viewBox="0 0 20 18"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M1 4C1 2.89543 1.89543 2 3 2H7.41421C7.94469 2 8.45349 2.21071 8.82843 2.58579L10.4142 4.17157C10.7891 4.54665 11.2979 4.75736 11.8284 4.75736H17C18.1046 4.75736 19 5.65193 19 6.75736V14C19 15.1046 18.1046 16 17 16H3C1.89543 16 1 15.1046 1 14V4Z"
                          fill="#FDD509"
                          stroke="#E0BA00"
                          strokeWidth="1.2"
                        />
                      </svg>
                    </span>
                    <div className="folder-title-wrap">
                      <span className="folder-title">
                        {dateLabel(folder.collectedAt)} · {folder.region}
                      </span>
                      <span className="folder-meta">
                        {folder.id} · {folder.volunteer}
                      </span>
                    </div>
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
                    <span className="chip chip-done">우선 검토 완료</span>
                  )}
                </td>

                {/* 4. 일반 */}
                <td className="col-normal">
                  <span className="cell-count">
                    {isAnalyzing && normalCount === 0
                      ? "—"
                      : `${normalCount}통`}
                  </span>
                </td>

                {/* 5. 자동 폐기 */}
                <td className="col-discard">
                  <span className="cell-count">
                    {isAnalyzing && discardCount === 0
                      ? "—"
                      : `${discardCount}통`}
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
                        d="M6 3.5L10.5 8L6 12.5"
                        stroke="#8C877D"
                        strokeWidth="1.5"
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
