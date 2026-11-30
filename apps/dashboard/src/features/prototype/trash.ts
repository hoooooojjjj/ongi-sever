import type { DemoState, Letter } from "./model";

export const TRASH_RETENTION_MS = 30 * 86400000;

export function discardExpired(letter: Letter, nowMs: number): boolean {
  if (
    letter.status !== "discarded" ||
    letter.decision !== "discard" ||
    !letter.discardedAt
  )
    return false;
  const at = Date.parse(letter.discardedAt);
  return Number.isFinite(at) && nowMs >= at + TRASH_RETENTION_MS;
}

export function purgeExpiredDiscards(
  state: DemoState,
  nowMs: number,
): DemoState {
  const ids = new Set(
    state.letters
      .filter((letter) => discardExpired(letter, nowMs))
      .map((letter) => letter.id),
  );
  if (!ids.size) return state;
  // A discarded letter has no reply, but retain protection for inconsistent legacy data.
  for (const id of ids)
    if (
      state.replies.some((reply) => reply.letterId === id) ||
      state.letters.find((letter) => letter.id === id)?.postmanId ||
      state.meetings.some((meeting) => meeting.letterIds.includes(id))
    )
      ids.delete(id);
  if (!ids.size) return state;
  return {
    ...state,
    letters: state.letters.filter((letter) => !ids.has(letter.id)),
    folders: state.folders.filter(
      (folder) =>
        !state.letters.some(
          (letter) => ids.has(letter.id) && letter.folderId === folder.id,
        ) ||
        state.letters.some(
          (letter) => !ids.has(letter.id) && letter.folderId === folder.id,
        ),
    ),
    inbox: {
      ...state.inbox,
      folderIds: state.inbox.folderIds.filter(
        (id) =>
          !state.letters.some(
            (letter) => ids.has(letter.id) && letter.folderId === id,
          ) ||
          state.letters.some(
            (letter) => !ids.has(letter.id) && letter.folderId === id,
          ),
      ),
    },
    imports: state.imports.filter(
      (key) => ![...ids].some((id) => key === `letter:${id}`),
    ),
  };
}
