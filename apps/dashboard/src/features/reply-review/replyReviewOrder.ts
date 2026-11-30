import type { Reply } from "../prototype/model";

export const unreadableReply = (reply: Reply) =>
  reply.recommendation === "unreadable" ||
  ["failed", "unreadable"].includes(reply.processing.ocrStatus);

/** Keep the review groups in place while sorting within each group. */
export function sortReplyReview(replies: Reply[], sort: string) {
  const rank = (reply: Reply) =>
    reply.status === "shipping"
      ? 5
      : ["pending", "processing"].includes(reply.processing.aiStatus)
        ? 4
        : unreadableReply(reply)
          ? 0
          : reply.recommendation === "rewrite"
            ? 1
            : reply.recommendation === "pass"
              ? 2
              : 3;
  return [...replies].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (sort === "oldest"
        ? a.submittedAt.localeCompare(b.submittedAt)
        : b.submittedAt.localeCompare(a.submittedAt)) ||
      a.id.localeCompare(b.id),
  );
}
