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
}
type IntakeState = Pick<DemoState, "folders" | "letters" | "inbox">;

/** Counts always use the whole folder, independently of display filters. */
export function summarizeFolder(
  folder: Folder,
  letters: readonly Letter[],
  seen: readonly string[],
): FolderSummary {
  const members = letters.filter((l) => l.folderId === folder.id);
  const due = members
    .filter((l) => l.status === "pending")
    .map((l) => Date.parse(l.receivedAt) + 7 * 86400000)
    .filter(Number.isFinite);
  return {
    folder,
    total: members.length,
    processing: members.filter((l) => processingActive(l.processing)).length,
    review: members.filter((l) => inMailbox(l, "review")).length,
    held: members.filter((l) => l.status === "held").length,
    classified: members.filter((l) => !!l.decision && l.status !== "held")
      .length,
    priority: members.filter(priority).length,
    matches: members.length,
    isNew: !seen.includes(folder.id),
    reviewDueAt: due.length ? Math.min(...due) : null,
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
      if (query.sort === "deadline") {
        const due = (a.reviewDueAt ?? Infinity) - (b.reviewDueAt ?? Infinity);
        if (due) return due;
        if (a.priority !== b.priority) return b.priority - a.priority;
      } else if (query.sort === "priority" && a.priority !== b.priority)
        return b.priority - a.priority;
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
