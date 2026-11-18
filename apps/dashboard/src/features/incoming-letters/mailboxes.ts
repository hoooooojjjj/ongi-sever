import type { Letter, LetterStatus } from "../prototype/model";
import { daysLeft, priority } from "../prototype/model";
import {
  needsDirectReview,
  processingActive,
} from "../prototype/processing-model";
import { letterReviewReady } from "../prototype/review-routing";

/** Views over the one repository collection; never persisted as separate lists. */
export const mailboxes = [
  {
    id: "all",
    label: "접수 현황",
    description:
      "봉사자가 보낸 원 편지의 접수·사전 분석·직원 분류 상태를 확인합니다.",
  },
  {
    id: "processing",
    label: "분석 진행 중",
    description:
      "OCR·AI 대기와 진행 상태를 확인합니다. 실패·판독 불가는 분류 검토 대기의 정밀 검토에서 확인합니다.",
  },
  {
    id: "review",
    label: "분류 검토 대기",
    description:
      "AI 결과는 참고 정보입니다. 분석 완료·판독 불가·실패·보류 해제와 직원 지정 편지의 방향을 직원이 확정합니다.",
  },
  {
    id: "held",
    label: "분류 보류",
    description:
      "직원이 보류한 편지입니다. 분석이 끝나거나 검토 기한이 지나도 전달되지 않습니다.",
  },
  {
    id: "reply",
    label: "우체부 전달 현황",
    description:
      "일반 확정된 원 편지의 공개·배정·답장 진행을 조회합니다. 답장 검수는 별도 업무에서 진행합니다.",
  },
  {
    id: "records",
    label: "분류 처리 기록",
    description:
      "직원의 답장 불필요 결정과 회의 대응 완료 기록입니다. 답장 통과 기록은 답장 업무에서 확인합니다.",
  },
] as const;
export type MailboxId = (typeof mailboxes)[number]["id"];
export const letterNavigation = mailboxes.filter((m) =>
  ["all", "review", "held", "reply"].includes(m.id),
);
export function isMailboxId(value: string): value is MailboxId {
  return mailboxes.some((m) => m.id === value);
}
const replyStatuses: LetterStatus[] = [
  "available",
  "assignment_pending",
  "claimed",
  "review",
  "revision",
  "shipping",
];
export const replyProgressLabels: Partial<Record<LetterStatus, string>> = {
  available: "우체부 전달 가능",
  assignment_pending: "이전 선택 정보 확인 필요",
  claimed: "답장 작성 중",
  review: "답장 제출 · 검수 중",
  revision: "동일 우체부 수정 중",
  shipping: "답장 검수 완료 · 발송 대기",
};
export function inMailbox(l: Letter, mailbox: MailboxId): boolean {
  switch (mailbox) {
    case "all":
      return true;
    case "held":
      return l.status === "held";
    case "processing":
      return (
        l.status === "pending" &&
        !letterReviewReady(l) &&
        processingActive(l.processing)
      );
    case "review":
      return letterReviewReady(l);
    case "reply":
      return l.decision === "normal" && replyStatuses.includes(l.status);
    case "records":
      return ["discarded", "resolved"].includes(l.status);
  }
}
export function mailboxCounts(letters: Letter[]) {
  return Object.fromEntries(
    mailboxes.map((m) => [
      m.id,
      letters.filter((l) => inMailbox(l, m.id)).length,
    ]),
  ) as Record<MailboxId, number>;
}
export function staffClassification(l: Letter) {
  if (l.status === "held") return "직원 보류 · 미확정";
  if (!l.decision) return "직원 최종 분류 대기";
  return {
    normal: "직원 일반 확정",
    risk: "직원 고위험군 확정",
    discard: "직원 답장 불필요 확정",
  }[l.decision];
}
export function replyProgress(l: Letter) {
  return l.decision === "normal"
    ? (replyProgressLabels[l.status] ?? "답장 전달 제외")
    : "답장 전달 제외";
}
export interface MailboxQuery {
  folderId?: string;
  search?: string;
  region?: string;
  category?: string;
  progress?: string;
  ocr?: string;
  ai?: string;
  classification?: string;
  tab?: string;
  sort?: string;
}
export function selectMailbox(
  letters: Letter[],
  mailbox: MailboxId,
  query: MailboxQuery = {},
) {
  const search = query.search?.trim().toLowerCase();
  return letters
    .filter(
      (l) =>
        inMailbox(l, mailbox) &&
        (!query.folderId || l.folderId === query.folderId) &&
        (!query.region || l.region === query.region) &&
        (!query.category ||
          (l.keywords?.includes(query.category) ??
            l.category === query.category)) &&
        (!query.progress || l.status === query.progress) &&
        (!query.ocr || l.processing.ocrStatus === query.ocr) &&
        (!query.ai || l.processing.aiStatus === query.ai) &&
        (!query.classification ||
          (query.classification === "pending"
            ? l.status === "pending"
            : query.classification === "held"
              ? l.status === "held"
              : l.decision === query.classification)) &&
        (!search ||
          `${l.id} ${l.folderId} ${l.region} ${l.category} ${l.text} ${l.holdReason ?? ""} ${l.memo} ${l.postmanId ?? ""}`
            .toLowerCase()
            .includes(search)) &&
        (query.tab === "priority"
          ? priority(l)
          : query.tab === "normal"
            ? l.analysis.kind === "normal"
            : query.tab === "discard"
              ? l.status === "discarded"
              : true),
    )
    .sort(
      (a, b) =>
        (query.sort === "priority"
          ? Number(priority(b)) - Number(priority(a))
          : 0) ||
        (query.sort === "recent"
          ? b.receivedAt.localeCompare(a.receivedAt)
          : a.receivedAt.localeCompare(b.receivedAt)) ||
        a.id.localeCompare(b.id),
    );
}
export function mailboxPath(
  mailbox: MailboxId,
  folderId?: string,
  letterId?: string,
) {
  return `staff/letters/${mailbox}${folderId ? `/folders/${encodeURIComponent(folderId)}` : ""}${letterId ? `/letters/${encodeURIComponent(letterId)}` : ""}`;
}
export function letterMetrics(letters: Letter[], box: MailboxId, now: string) {
  const scope = letters.filter((l) => inMailbox(l, box));
  const metric = (label: string, value: number) => ({ label, value });
  if (box === "reply")
    return [
      metric("전달 가능", scope.filter((l) => l.status === "available").length),
      metric(
        "선택 정보 확인 필요",
        scope.filter((l) => l.status === "assignment_pending").length,
      ),
      metric(
        "답장 작성·수정 중",
        scope.filter((l) => ["claimed", "revision"].includes(l.status)).length,
      ),
      metric(
        "답장 제출됨",
        scope.filter((l) => ["review", "shipping"].includes(l.status)).length,
      ),
    ];
  if (box === "held")
    return [
      metric("분류 보류", scope.length),
      metric(
        "보류 중 분석 진행",
        scope.filter((l) => processingActive(l.processing)).length,
      ),
      metric(
        "검토 기한 경과",
        scope.filter((l) => daysLeft(l, now) === 0).length,
      ),
    ];
  if (box === "review")
    return [
      metric("분류 검토 대기", scope.length),
      metric(
        "직원 직접 확인",
        scope.filter((l) => needsDirectReview(l.processing)).length,
      ),
      metric(
        "고위험 검토 추천",
        scope.filter((l) => l.analysis.kind === "risk").length,
      ),
    ];
  if (box === "records")
    return [
      metric("분류 종료 기록", scope.length),
      metric(
        "답장 불필요 결정",
        scope.filter((l) => l.status === "discarded").length,
      ),
      metric(
        "회의 대응 완료",
        scope.filter((l) => l.status === "resolved").length,
      ),
    ];
  const counts = mailboxCounts(letters);
  return [
    metric("접수 편지", letters.length),
    metric(
      "사전 분석 대기·진행",
      letters.filter((l) => processingActive(l.processing)).length,
    ),
    metric("분류 검토 대기", counts.review),
    metric("분류 보류", counts.held),
  ];
}
