import type { Reply } from "../prototype/model";
import { reviewOrder } from "../prototype/model";
import { replyReviewReady } from "../prototype/review-routing";
import {
  needsDirectReview,
  processingActive,
} from "../prototype/processing-model";

export const replyMailboxes = [
  {
    id: "intake",
    label: "답장 접수 현황",
    description:
      "우체부가 제출한 답장과 OCR·AI 가이드라인 검수 진행을 확인합니다.",
  },
  {
    id: "review",
    label: "답장 검수 대기",
    description:
      "AI 검수가 끝났거나 직원 직접 확인이 필요한 답장입니다. 최종 결정은 직원이 합니다.",
  },
  {
    id: "feedback",
    label: "수정 요청·반려 내역",
    description:
      "직원이 남긴 수정 요청과 반려를 조회합니다. 재제출 전 버전의 피드백도 유지합니다.",
  },
  {
    id: "records",
    label: "발송 대기·처리 기록",
    description:
      "직원이 통과시킨 답장과 검수 버전 이력입니다. 실제 발송은 실행하지 않습니다.",
  },
] as const;
export type ReplyMailboxId = (typeof replyMailboxes)[number]["id"];
export function isReplyMailboxId(id: string): id is ReplyMailboxId {
  return replyMailboxes.some((m) => m.id === id);
}
export function replyMailboxPath(box: ReplyMailboxId, id?: string) {
  return (
    "staff/replies/" + box + (id ? "/items/" + encodeURIComponent(id) : "")
  );
}
export function feedbackDecisions(r: Reply) {
  return [...r.previousVersions, r].filter(
    (v) => v.status === "revision" || v.status === "rejected",
  );
}
export function inReplyMailbox(r: Reply, box: ReplyMailboxId) {
  switch (box) {
    case "intake":
      return true;
    case "review":
      return replyReviewReady(r);
    case "feedback":
      return feedbackDecisions(r).length > 0;
    case "records":
      return r.status === "shipping";
  }
}
export function replyMailboxCounts(replies: Reply[]) {
  return Object.fromEntries(
    replyMailboxes.map((m) => [
      m.id,
      replies.filter((r) => inReplyMailbox(r, m.id)).length,
    ]),
  ) as Record<ReplyMailboxId, number>;
}
export interface ReplyQuery {
  search?: string;
  status?: string;
  sort?: string;
  recommendation?: string;
  ocr?: string;
  ai?: string;
}
export function selectReplies(
  replies: Reply[],
  box: ReplyMailboxId,
  q: ReplyQuery = {},
) {
  const search = q.search?.trim().toLowerCase();
  return replies
    .filter(
      (r) =>
        inReplyMailbox(r, box) &&
        (!search ||
          (r.id + " " + r.letterId + " " + r.postmanId)
            .toLowerCase()
            .includes(search)) &&
        (!q.status ||
          (q.status === "processing"
            ? processingActive(r.processing)
            : q.status === "direct"
              ? needsDirectReview(r.processing)
              : q.status === "ready"
                ? r.status === "review" && r.processing.aiStatus === "completed"
                : r.status === q.status)) &&
        (!q.recommendation || r.recommendation === q.recommendation) &&
        (!q.ocr || r.processing.ocrStatus === q.ocr) &&
        (!q.ai || r.processing.aiStatus === q.ai),
    )
    .sort((a, b) => {
      if (box === "review") {
        const rank = (r: Reply) =>
          r.recommendation === "unreadable" ||
          ["failed", "unreadable"].includes(r.processing.ocrStatus)
            ? 0
            : r.recommendation === "rewrite"
              ? 1
              : r.recommendation === "pass"
                ? 2
                : 3;
        const priority = rank(a) - rank(b);
        if (priority) return priority;
      }
      return q.sort === "recent"
        ? b.submittedAt.localeCompare(a.submittedAt) || a.id.localeCompare(b.id)
        : q.sort === "oldest"
          ? a.submittedAt.localeCompare(b.submittedAt) ||
            a.id.localeCompare(b.id)
          : reviewOrder(a, b) || a.id.localeCompare(b.id);
    });
}
export function replyMetrics(replies: Reply[], box: ReplyMailboxId) {
  const scope = replies.filter((r) => inReplyMailbox(r, box));
  const metric = (label: string, value: number, unit = "통") => ({
    label,
    value,
    unit,
  });
  if (box === "feedback") {
    const entries = scope.flatMap(feedbackDecisions);
    return [
      metric("피드백 대상 답장", scope.length),
      metric(
        "수정 요청 기록",
        entries.filter((v) => v.status === "revision").length,
        "건",
      ),
      metric(
        "반려 기록",
        entries.filter((v) => v.status === "rejected").length,
        "건",
      ),
    ];
  }
  if (box === "records")
    return [
      metric("직원 검수 통과", scope.length),
      metric(
        "수정 후 통과",
        scope.filter((r) => r.previousVersions.length > 0).length,
      ),
      metric(
        "첫 제출 통과",
        scope.filter((r) => r.previousVersions.length === 0).length,
      ),
    ];
  if (box === "review")
    return [
      metric("답장 검수 대기", scope.length),
      metric(
        "직원 직접 확인",
        scope.filter((r) => needsDirectReview(r.processing)).length,
      ),
      metric(
        "재작성 검토 추천",
        scope.filter((r) => r.recommendation === "rewrite").length,
      ),
      metric(
        "통과 추천",
        scope.filter(
          (r) =>
            r.processing.aiStatus === "completed" &&
            r.recommendation === "pass",
        ).length,
      ),
    ];
  const counts = replyMailboxCounts(replies);
  return [
    metric("접수 답장", replies.length),
    metric(
      "가이드라인 검수 대기·진행",
      replies.filter(
        (r) => r.status === "review" && processingActive(r.processing),
      ).length,
    ),
    metric("직원 검수 대기", counts.review),
    metric("검수 통과·발송 대기", counts.records),
  ];
}
