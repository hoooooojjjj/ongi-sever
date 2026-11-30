import assert from "node:assert/strict";
import test from "node:test";
import type { Letter } from "../src/features/prototype/model";
import {
  findAutoReleasedNotice,
  findPostmanReminder,
} from "../src/features/postman/reminders";

const ACCOUNT = "시연 우체부 가";

function claimedLetter(id: string, selectedAt: string): Letter {
  return {
    id,
    status: "claimed",
    postmanId: ACCOUNT,
    selectedAt,
    history: [],
  } as unknown as Letter;
}

test("findPostmanReminder triggers only between 14 and 21 days from selectedAt with exact remainingDays", () => {
  const base = Date.parse("2026-11-01T00:00:00.000Z");
  const day = 86400000;
  const letter = claimedLetter("L-1", new Date(base).toISOString());

  // 13 days: no reminder
  assert.equal(
    findPostmanReminder(
      [letter],
      ACCOUNT,
      new Date(base + 13 * day).toISOString(),
    ),
    null,
  );

  // 14 days: reminder with 7 days remaining
  const at14 = findPostmanReminder(
    [letter],
    ACCOUNT,
    new Date(base + 14 * day).toISOString(),
  );
  assert.ok(at14);
  assert.equal(at14.count, 1);
  assert.equal(at14.remainingDays, 7);

  // 19 days: reminder with 2 days remaining
  const at19 = findPostmanReminder(
    [letter],
    ACCOUNT,
    new Date(base + 19 * day).toISOString(),
  );
  assert.ok(at19);
  assert.equal(at19.remainingDays, 2);

  // 21 days: out of reminder window (handled by auto-release)
  assert.equal(
    findPostmanReminder(
      [letter],
      ACCOUNT,
      new Date(base + 21 * day).toISOString(),
    ),
    null,
  );
});

test("findAutoReleasedNotice surfaces unacknowledged 3-week release for the matching postman only", () => {
  const releasedAt = "2026-11-22T00:00:00.000Z";
  const letters = [
    {
      id: "L-EXP",
      status: "available",
      history: [
        {
          at: releasedAt,
          action: "자동 포기",
          actor: "시스템",
          note: `[${ACCOUNT}] 3주 동안 답장이 작성되지 않아 편지함으로 자동 반환되었습니다.`,
        },
      ],
    },
  ] as unknown as Letter[];

  const notice = findAutoReleasedNotice(letters, ACCOUNT, new Set());
  assert.ok(notice);
  assert.equal(notice.count, 1);
  assert.deepEqual(notice.keys, [`L-EXP:${releasedAt}`]);

  // Other postman does not see it
  assert.equal(
    findAutoReleasedNotice(letters, "시연 우체부 나", new Set()),
    null,
  );

  // Acknowledged key suppresses repeat popup
  assert.equal(
    findAutoReleasedNotice(letters, ACCOUNT, new Set(notice.keys)),
    null,
  );
});
