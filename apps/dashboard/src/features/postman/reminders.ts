import type { Letter } from "../prototype/model";

export const REMINDER_AFTER_DAYS = 14;
export const AUTO_RELEASE_AFTER_DAYS = 21;
const DAY_MS = 86400000;

export interface PostmanReminderNotice {
  letterIds: string[];
  count: number;
  remainingDays: number;
  urgentLetter: Letter;
}

export interface PostmanAutoReleasedNotice {
  keys: string[];
  count: number;
  latestAt: string;
}

/**
 * Finds letters claimed by `account` that have been waiting 14+ days (and < 21 days)
 * since `selectedAt` without a submitted reply.
 */
export function findPostmanReminder(
  letters: Letter[],
  account: string,
  nowIso: string,
): PostmanReminderNotice | null {
  const nowMs = Date.parse(nowIso);
  if (Number.isNaN(nowMs)) return null;

  const due: Array<{
    letter: Letter;
    remainingDays: number;
    elapsedMs: number;
  }> = [];
  for (const letter of letters) {
    if (letter.postmanId !== account) continue;
    if (letter.status !== "claimed") continue;
    const ref = letter.selectedAt ?? letter.assignedAt;
    const refMs = ref ? Date.parse(ref) : NaN;
    if (Number.isNaN(refMs)) continue;
    const elapsedMs = nowMs - refMs;
    if (
      elapsedMs >= REMINDER_AFTER_DAYS * DAY_MS &&
      elapsedMs < AUTO_RELEASE_AFTER_DAYS * DAY_MS
    ) {
      const remainingMs = AUTO_RELEASE_AFTER_DAYS * DAY_MS - elapsedMs;
      const remainingDays = Math.max(
        1,
        Math.min(7, Math.ceil(remainingMs / DAY_MS)),
      );
      due.push({ letter, remainingDays, elapsedMs });
    }
  }

  if (!due.length) return null;
  due.sort((a, b) => b.elapsedMs - a.elapsedMs);

  return {
    letterIds: due.map((item) => item.letter.id),
    count: due.length,
    remainingDays: due[0].remainingDays,
    urgentLetter: due[0].letter,
  };
}

/**
 * Finds unacknowledged 3-week auto-release events belonging to `account`.
 */
export function findAutoReleasedNotice(
  letters: Letter[],
  account: string,
  acknowledgedKeys: ReadonlySet<string>,
): PostmanAutoReleasedNotice | null {
  const prefix = `[${account}]`;
  const found: Array<{ key: string; at: string }> = [];

  for (const letter of letters) {
    for (const entry of letter.history ?? []) {
      if (entry.action !== "자동 포기") continue;
      if (!entry.note.includes(prefix)) continue;
      const key = `${letter.id}:${entry.at}`;
      if (acknowledgedKeys.has(key)) continue;
      found.push({ key, at: entry.at });
    }
  }

  if (!found.length) return null;
  found.sort((a, b) => b.at.localeCompare(a.at));
  return {
    keys: found.map((item) => item.key),
    count: found.length,
    latestAt: found[0].at,
  };
}
