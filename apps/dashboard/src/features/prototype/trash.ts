import type { DemoState, Letter } from "./model";

export function discardExpiryAt(discardedAt: string): number {
  const date = new Date(discardedAt);
  if (Number.isNaN(date.getTime())) return NaN;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 6);
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

export function discardExpired(letter: Letter, nowMs: number): boolean {
  if (
    letter.status !== "discarded" ||
    letter.decision !== "discard" ||
    !letter.discardedAt
  )
    return false;
  const expiry = discardExpiryAt(letter.discardedAt);
  return Number.isFinite(expiry) && nowMs >= expiry;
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
