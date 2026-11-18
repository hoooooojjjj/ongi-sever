import type { DemoState, Folder, Letter } from "../prototype/model";
import { priority } from "../prototype/model";
import { processingActive } from "../prototype/processing-model";
import { inMailbox, selectMailbox } from "./mailboxes";
import type { MailboxId, MailboxQuery } from "./mailboxes";

export interface FolderSummary {
  folder: Folder;
  total: number;
  processing: number;
  review: number;
  held: number;
  classified: number;
  priority: number;
  matches: number;
  isNew: boolean;
  reviewDueAt: number | null;
  /** 미분류 고위험 의심 + 판독 불가 수 */
  urgentCount: number;
  /** AI 일반 판정 수 */
  normalCount: number;
  /** AI 미충족 판정(자동 폐기) 수 */
  discardCount: number;
  /** AI / OCR 분석 진행 중 여부 */
  isAnalyzing: boolean;
  /** 모든 편지 등록 / 분류 완료 여부 */
  isCompleted: boolean;
  /** 자동 등록까지 남은 일수 (D-day) */
  daysLeft: number | null;
}
type IntakeState = Pick<DemoState, "folders" | "letters" | "inbox">;

export function isLetterUrgent(l: Letter): boolean {
  return (
    l.status === "pending" &&
    (l.analysis.kind === "risk" ||
      (!!l.riskSignal && l.riskSignal !== "-") ||
      l.analysis.kind === "unreadable" ||
      l.processing.ocrStatus === "unreadable")
  );
}

export function isLetterDiscarded(l: Letter): boolean {
  return (
    l.status === "discarded" ||
    l.decision === "discard" ||
    l.analysis.necessity === "unnecessary" ||
    l.analysis.kind === "unnecessary"
  );
}

/** Counts always use the whole folder, independently of display filters. */
export function summarizeFolder(
  folder: Folder,
  letters: readonly Letter[],
  seen: readonly string[],
  now?: string,
): FolderSummary {
  const members = letters.filter((l) => l.folderId === folder.id);
  const due = members
    .filter((l) => l.status === "pending")
    .map((l) => Date.parse(l.receivedAt) + 7 * 86400000)
    .filter(Number.isFinite);
  const reviewDueAt = due.length ? Math.min(...due) : null;
  const currentTime = now ? Date.parse(now) : Date.now();
  const daysLeft =
    reviewDueAt === null
      ? null
      : Math.max(0, Math.ceil((reviewDueAt - currentTime) / 86400000));

  const processing = members.filter((l) =>
    processingActive(l.processing),
  ).length;
  const urgentCount = members.filter(isLetterUrgent).length;
  const normalCount = members.filter(
    (l) => l.analysis.kind === "normal",
  ).length;
  const discardCount = members.filter(isLetterDiscarded).length;
  const isCompleted =
    members.length > 0 && members.every((l) => l.status !== "pending");

  return {
    folder,
    total: members.length,
    processing,
    review: members.filter((l) => inMailbox(l, "review")).length,
    held: members.filter((l) => l.status === "held").length,
    classified: members.filter((l) => !!l.decision && l.status !== "held")
      .length,
    priority: members.filter(priority).length,
    matches: members.length,
    isNew: !seen.includes(folder.id),
    reviewDueAt,
    urgentCount,
    normalCount,
    discardCount,
    isAnalyzing: processing > 0,
    isCompleted,
    daysLeft,
  };
}

export function selectIntakeFolders(
  state: IntakeState,
  mailbox: MailboxId,
  query: MailboxQuery = {},
) {
  const search = query.search?.trim().toLowerCase();
  const matching = selectMailbox(state.letters, mailbox, {
    ...query,
    search: "",
  });
  const textMatches = new Set(
    selectMailbox(state.letters, mailbox, query).map((l) => l.id),
  );
  const hasLetterFilters = !!(
    query.region ||
    query.category ||
    query.progress ||
    query.classification ||
    query.ocr ||
    query.ai ||
    (query.tab && query.tab !== "all")
  );
  return state.folders
    .flatMap((folder) => {
      const metadataMatch =
        !search ||
        `${folder.id} ${folder.region} ${folder.volunteer} ${folder.collectedAt} ${folder.receivedAt}`
          .toLowerCase()
          .includes(search);
      const candidates = matching.filter((l) => l.folderId === folder.id);
      const count = candidates.filter(
        (l) => metadataMatch || textMatches.has(l.id),
      ).length;
      const summary = summarizeFolder(
        folder,
        state.letters,
        state.inbox.folderIds,
        (state as DemoState).now,
      );
      if (
        !count &&
        !(
          mailbox === "all" &&
          !summary.total &&
          !hasLetterFilters &&
          metadataMatch
        )
      )
        return [];
      return [{ ...summary, matches: count }];
    })
    .sort((a, b) => {
      // 1. 등록 완료는 맨 아래 (정렬 지정 시 적용)
      if (
        query.sort === "deadline" ||
        query.sort === "priority" ||
        query.sort === "urgent"
      ) {
        if (a.isCompleted !== b.isCompleted) {
          return a.isCompleted ? 1 : -1;
        }
      }

      if (query.sort === "deadline") {
        const aDays = a.daysLeft ?? Infinity;
        const bDays = b.daysLeft ?? Infinity;
        if (aDays !== bDays) return aDays - bDays;
        // 같은 D-day면 우선 검토 많은 순
        if (a.urgentCount !== b.urgentCount) {
          return b.urgentCount - a.urgentCount;
        }
        const due = (a.reviewDueAt ?? Infinity) - (b.reviewDueAt ?? Infinity);
        if (due) return due;
        if (a.priority !== b.priority) return b.priority - a.priority;
      } else if (query.sort === "urgent") {
        if (a.urgentCount !== b.urgentCount)
          return b.urgentCount - a.urgentCount;
      } else if (query.sort === "priority" && a.priority !== b.priority) {
        return b.priority - a.priority;
      }
      // Equal demo timestamps retain the repository's newest-upload-first order.
      return b.folder.receivedAt.localeCompare(a.folder.receivedAt);
    });
}

export function intakeMetrics(state: IntakeState) {
  return [
    { label: "접수 폴더", value: state.folders.length, unit: "개" },
    { label: "접수 편지", value: state.letters.length },
    {
      label: "사전 분석 대기·진행",
      value: state.letters.filter((l) => processingActive(l.processing)).length,
    },
    {
      label: "분류 검토 대기",
      value: state.letters.filter((l) => inMailbox(l, "review")).length,
    },
  ];
}

export interface IntakeKPIs {
  urgent: {
    total: number;
    riskCount: number;
    unreadableCount: number;
  };
  normal: {
    total: number;
  };
  meeting: {
    total: number;
  };
  discard: {
    total: number;
    letters: Letter[];
  };
  pendingTotal: number;
}

export function calculateIntakeKPIs(letters: readonly Letter[]): IntakeKPIs {
  const pendingLetters = letters.filter((l) => l.status === "pending");

  const riskLetters = pendingLetters.filter(
    (l) =>
      l.analysis.kind === "risk" || (!!l.riskSignal && l.riskSignal !== "-"),
  );
  const unreadableLetters = pendingLetters.filter(
    (l) =>
      l.analysis.kind === "unreadable" ||
      l.processing.ocrStatus === "unreadable",
  );

  // 우선 검토는 고위험 의심 + 판독 불가 중 미분류 수
  const urgentSet = new Set([
    ...riskLetters.map((l) => l.id),
    ...unreadableLetters.map((l) => l.id),
  ]);

  const normalLetters = pendingLetters.filter(
    (l) => l.analysis.kind === "normal",
  );

  const meetingLetters = letters.filter((l) => l.status === "meeting");

  const discardLetters = letters.filter(isLetterDiscarded);

  return {
    urgent: {
      total: urgentSet.size,
      riskCount: riskLetters.length,
      unreadableCount: unreadableLetters.length,
    },
    normal: {
      total: normalLetters.length,
    },
    meeting: {
      total: meetingLetters.length,
    },
    discard: {
      total: discardLetters.length,
      letters: [...discardLetters],
    },
    pendingTotal: pendingLetters.length,
  };
}
