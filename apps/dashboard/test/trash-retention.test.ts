import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  discardExpiryAt,
  purgeExpiredDiscards,
} from "../src/features/prototype/trash";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";

function discarded() {
  const state = initialState();
  const letter = state.letters.find((item) => item.status === "pending")!;
  letter.processing.aiStatus = "completed";
  const next = applyCommand(state, {
    type: "classify",
    ids: [letter.id],
    decision: "discard",
    manualReview: true,
  });
  return { next, id: letter.id };
}

test("six calendar months clamp month-end dates in UTC", () => {
  assert.equal(
    new Date(discardExpiryAt("2026-08-31T15:30:00.000Z")).toISOString(),
    "2027-02-28T15:30:00.000Z",
  );
  assert.equal(
    new Date(discardExpiryAt("2027-08-31T15:30:00.000Z")).toISOString(),
    "2028-02-29T15:30:00.000Z",
  );
});

test("staff discard can be restored during six calendar months, then requires a new decision", () => {
  const { next, id } = discarded();
  assert.equal(
    next.letters.find((item) => item.id === id)?.status,
    "discarded",
  );
  const restored = applyCommand(next, { type: "restoreDiscarded", id });
  const letter = restored.letters.find((item) => item.id === id)!;
  assert.equal(letter.status, "pending");
  assert.equal(letter.decision, undefined);
  assert.equal(letter.discardedAt, undefined);
  assert.match(letter.history.at(-1)!.action, /복원/);
});

test("expired discard removes its letter and material but retains other letters and replies", () => {
  const { next, id } = discarded();
  const before = next.letters.find((item) => item.id === id)!;
  const purged = purgeExpiredDiscards(
    next,
    discardExpiryAt(before.discardedAt!),
  );
  assert.equal(
    purged.letters.some((item) => item.id === id),
    false,
  );
  assert.equal(purged.imports.includes(`letter:${id}`), false);
  assert.deepEqual(purged.replies, next.replies);
  assert.equal(purged.letters.length, next.letters.length - 1);
  assert.equal(
    purgeExpiredDiscards(next, discardExpiryAt(before.discardedAt!) - 1),
    next,
  );
});

test("legacy discard without timestamp and inconsistent discard with reply are protected", () => {
  const { next, id } = discarded();
  const letter = next.letters.find((item) => item.id === id)!;
  const future = discardExpiryAt(letter.discardedAt!) + 1;
  const legacy = structuredClone(next);
  delete legacy.letters.find((item) => item.id === id)!.discardedAt;
  assert.equal(purgeExpiredDiscards(legacy, future), legacy);
  const withReply = structuredClone(next);
  withReply.replies[0].letterId = id;
  assert.equal(purgeExpiredDiscards(withReply, future), withReply);
});

test("opening an isolated Mock store persists expiry without resetting other demo records", () => {
  const { next, id } = discarded();
  next.letters.find((item) => item.id === id)!.discardedAt = new Date(
    Date.now() - 215 * 86400000,
  ).toISOString();
  const values = new Map([[storageKey, JSON.stringify(next)]]);
  const repository = createMockRepository({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  });
  assert.equal(
    repository.getSnapshot().letters.some((item) => item.id === id),
    false,
  );
  assert.equal(
    JSON.parse(values.get(storageKey)!).letters.some(
      (item: { id: string }) => item.id === id,
    ),
    false,
  );
  assert.deepEqual(repository.getSnapshot().replies, next.replies);
});
