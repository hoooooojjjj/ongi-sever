import { shortCode } from "../../shared/code";
import {
  Badge,
  Button,
  Card,
  Empty,
  TaskFeedback,
  dateLabel,
} from "../../shared/ui/Primitives";
import type { Letter, Reply } from "./model";
import { usePrototype, useTask } from "./PrototypeContext";
import { postmanLabel } from "./postman-identity";

type Item = Letter | Reply;
const isLetter = (item: Item): item is Letter => "analysis" in item;

/** Legacy quick-review route: the final decision now happens in each detail. */
export function QuickReviewCards({
  target,
  items,
  onDetail,
  onDetailed,
}: {
  target: "letter" | "reply";
  items: Item[];
  onDetail: (id: string) => void;
  onDetailed: () => void;
}) {
  const { data } = usePrototype();
  const task = useTask();
  return (
    <div className="quick-review-list">
      <TaskFeedback {...task} />
      <p className="notice">
        편지와 답장을 한 건씩 열어 사본과 근거를 확인한 뒤 직원이 최종
        결정합니다.
      </p>
      {!items.length && <Empty>검토할 항목이 없습니다.</Empty>}
      {items.map((item) => (
        <Card key={item.id} className="quick-review-card">
          <div className="row between">
            <strong>
              {shortCode(isLetter(item) ? item.id : item.letterId)}
            </strong>
            <Badge tone="success">
              AI {target === "letter" ? "일반 편지 추천" : "통과 추천"}
            </Badge>
          </div>
          <p className="muted">
            {isLetter(item)
              ? `${item.category} · ${shortCode(item.folderId)}`
              : `${postmanLabel(item.postmanId)} · ${dateLabel(item.submittedAt)} · ${shortCode(item.id)} v${item.version}`}
          </p>
          <p className="paper-excerpt">
            {item.text.slice(0, 180)}
            {item.text.length > 180 ? "…" : ""}
          </p>
          <Button onClick={() => onDetail(item.id)}>상세 검토</Button>
          <Button
            disabled={task.busy}
            onClick={async () => {
              if (
                await task.run(() =>
                  data.requestDetailedReview({ target, id: item.id }),
                )
              )
                onDetailed();
            }}
          >
            정밀 검토로 이동
          </Button>
        </Card>
      ))}
    </div>
  );
}
