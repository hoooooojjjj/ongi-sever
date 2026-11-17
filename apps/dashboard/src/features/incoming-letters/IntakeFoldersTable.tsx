import { Badge, Button, Empty, dateLabel } from "../../shared/ui/Primitives";
import type { FolderSummary } from "./folders";

export function IntakeFoldersTable({
  folders,
  now,
  onOpen,
}: {
  folders: FolderSummary[];
  now: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="workflow-table" aria-label="접수 폴더 목록">
        <thead>
          <tr>
            <th>접수 폴더</th>
            <th>수거 지역·일시</th>
            <th>업로드 일시·봉사자</th>
            <th>접수 편지</th>
            <th>OCR·AI 진행</th>
            <th>직원 분류</th>
            <th>검토 기한</th>
          </tr>
        </thead>
        <tbody>
          {folders.map((summary) => {
            const {
              folder,
              total,
              processing,
              review,
              held,
              classified,
              isNew,
              reviewDueAt,
            } = summary;
            const days =
              reviewDueAt === null
                ? null
                : Math.ceil((reviewDueAt - Date.parse(now)) / 86400000);
            return (
              <tr key={folder.id}>
                <td>
                  <Button onClick={() => onOpen(folder.id)}>{folder.id}</Button>
                  <small>
                    <Badge tone={isNew ? "warning" : "neutral"}>
                      {isNew ? "새 접수" : "확인함"}
                    </Badge>
                  </small>
                </td>
                <td>
                  {folder.region}
                  <small>{dateLabel(folder.collectedAt)}</small>
                </td>
                <td>
                  {dateLabel(folder.receivedAt)}
                  <small>{folder.volunteer} · 시연용</small>
                </td>
                <td>
                  {total}통
                  {summary.matches !== total && (
                    <small>조건 일치 {summary.matches}통</small>
                  )}
                </td>
                <td>{processing}통</td>
                <td>
                  검토 대기 {review}
                  <small>
                    보류 {held} · 분류 완료 {classified}
                  </small>
                </td>
                <td>
                  {days === null
                    ? "분류 대기 없음"
                    : days <= 0
                      ? "검토 기한 경과"
                      : `D-${days}`}
                  <small>
                    {reviewDueAt !== null &&
                      dateLabel(new Date(reviewDueAt).toISOString())}
                  </small>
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
