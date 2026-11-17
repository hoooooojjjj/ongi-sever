import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  demoPostmen,
  samplePage,
} from "../src/features/prototype/fixtures";
import {
  canReadAssignedLetter,
  availableLetters,
} from "../src/features/prototype/model";
import type { DemoState } from "../src/features/prototype/model";
import { migrateDemoState } from "../src/features/prototype/migrations";
import {
  pendingSelectionIssues,
  knownSelectionTime,
} from "../src/features/prototype/selection";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";

// The reported ID is only a synthetic regression fixture, never a real letter.
function legacyPending() {
  const s = initialState();
  const l = s.letters.find((l) => l.status === "available")!;
  l.id = "A-35953DC0";
  l.status = "assignment_pending";
  l.decision = "normal";
  l.postmanId = demoPostmen[0];
  delete l.assignedAt;
  delete l.selectedAt;
  l.history.push({
    at: s.now,
    action: "배정 신청",
    actor: demoPostmen[0],
    note: "합성 선택 기록",
  });
  return { s, l };
}

test("normal self-selection immediately enables reading and upload, retains exclusive ownership and requires staff reply review", () => {
  let s = initialState();
  assert.ok(
    s.letters
      .filter(
        (l) =>
          l.decision === "risk" ||
          l.status === "held" ||
          l.status === "meeting",
      )
      .every(
        (l) => !availableLetters(s, demoPostmen[0]).some((x) => x.id === l.id),
      ),
  );
  const l = s.letters.find((l) => l.status === "available")!;
  s = applyCommand(s, { type: "claim", id: l.id, postmanId: demoPostmen[0] });
  const chosen = s.letters.find((x) => x.id === l.id)!;
  assert.equal(chosen.status, "claimed");
  assert.equal(chosen.selectedAt, s.now);
  assert.ok(canReadAssignedLetter(chosen, demoPostmen[0]));
  assert.ok(!canReadAssignedLetter(chosen, demoPostmen[1]));
  assert.ok(!availableLetters(s, demoPostmen[1]).some((x) => x.id === l.id));
  assert.throws(
    () =>
      applyCommand(s, { type: "claim", id: l.id, postmanId: demoPostmen[1] }),
    /선택/,
  );
  assert.throws(
    () =>
      applyCommand(s, {
        type: "submitReply",
        id: l.id,
        postmanId: demoPostmen[0],
        pages: [samplePage()],
        guidelines: false,
      }),
    /가이드라인/,
  );
  s = applyCommand(s, {
    type: "submitReply",
    id: l.id,
    postmanId: demoPostmen[0],
    pages: [samplePage()],
    guidelines: true,
  });
  const reply = s.replies.at(-1)!;
  s = applyCommand(s, {
    type: "processingTick",
    target: "reply",
    id: reply.id,
    jobId: reply.processing.id,
    inputVersion: reply.version,
    at: reply.processing.aiFinishedAt + 1,
  });
  assert.equal(s.replies.at(-1)!.status, "review");
  assert.equal(s.replies.at(-1)!.approvedVersion, undefined);
  assert.equal(s.letters.find((x) => x.id === l.id)!.decision, "normal");
});

test("legacy normal pending selection is repaired once, preserving original ID, pages, owner, processing and intake metadata", () => {
  const { s, l } = legacyPending();
  const snapshot = structuredClone(s);
  const migrated = migrateDemoState(s);
  const fixed = migrated.letters.find((x) => x.id === l.id)!;
  assert.equal(fixed.status, "claimed");
  assert.equal(fixed.selectedAt, s.now);
  assert.equal(fixed.postmanId, l.postmanId);
  assert.deepEqual(fixed.pages, l.pages);
  assert.deepEqual(fixed.processing, l.processing);
  assert.deepEqual(fixed.history.slice(0, -1), l.history);
  assert.deepEqual(migrated.replies, s.replies);
  assert.deepEqual(migrated.inbox, s.inbox);
  assert.deepEqual(migrated.folders, s.folders);
  assert.deepEqual(s, snapshot, "migration does not mutate the input snapshot");
  assert.deepEqual(migrateDemoState(migrated), migrated);
  assert.deepEqual(pendingSelectionIssues(migrated), []);
});

test("matching submitted replies restore review, revision and shipping without losing revisions or staff records", () => {
  for (const status of ["review", "revision", "shipping"] as const) {
    const { s, l } = legacyPending();
    const reply = structuredClone(
      s.replies.find((r) => r.status === "revision")!,
    );
    reply.id = "R-LEGACY";
    reply.letterId = l.id;
    reply.postmanId = l.postmanId!;
    reply.status = status;
    reply.previousVersions = [structuredClone({ ...reply, version: 1 })];
    if (status === "shipping") reply.approvedVersion = reply.version;
    s.replies.push(reply);
    const migrated = migrateDemoState(s);
    const fixed = migrated.letters.find((x) => x.id === l.id)!;
    assert.equal(fixed.status, status);
    assert.deepEqual(migrated.replies, s.replies);
    assert.ok(canReadAssignedLetter(fixed, demoPostmen[0]));
    if (status === "revision") {
      const submitted = applyCommand(migrated, {
        type: "submitReply",
        id: l.id,
        postmanId: demoPostmen[0],
        pages: [samplePage(1)],
        guidelines: true,
      });
      const updated = submitted.replies.find((r) => r.id === reply.id)!;
      assert.equal(updated.version, reply.version + 1);
      assert.equal(
        updated.previousVersions.length,
        reply.previousVersions.length + 1,
      );
    }
  }
});

test("unclear, high-risk and conflicting pending records remain unchanged and have audit reasons", () => {
  const cases: ((s: DemoState, l: DemoState["letters"][number]) => void)[] = [
    (_s, l) => {
      Object.assign(l, { postmanId: 123 });
    },
    (_s, l) => {
      Object.assign(l, { history: undefined });
    },
    (_s, l) => {
      Object.assign(l, { excludedPostmen: undefined });
    },
    (_s, l) => {
      l.decision = "risk";
    },
    (_s, l) => {
      delete l.decision;
    },
    (_s, l) => {
      delete l.postmanId;
    },
    (_s, l) => {
      l.postmanId = " ";
    },
    (_s, l) => {
      l.excludedPostmen.push(l.postmanId!);
    },
    (_s, l) => {
      l.history.at(-1)!.actor = demoPostmen[1];
    },
    (s, l) => {
      s.meetings.push({
        id: "M-CONFLICT",
        startedAt: s.now,
        letterIds: [l.id],
        decisions: {},
        rounds: {},
      });
    },
    (s, l) => {
      s.replies.push({
        ...structuredClone(s.replies[0]),
        id: "R-CONFLICT",
        letterId: l.id,
        postmanId: demoPostmen[1],
        status: "review",
      });
    },
    (s, l) => {
      for (let i = 0; i < 2; i++)
        s.replies.push({
          ...structuredClone(s.replies[0]),
          id: "R-" + i,
          letterId: l.id,
          postmanId: l.postmanId!,
          status: "review",
        });
    },
    (s, l) => {
      s.replies.push({
        ...structuredClone(s.replies[0]),
        letterId: l.id,
        postmanId: l.postmanId!,
        status: "rejected",
      });
    },
  ];
  for (const modify of cases) {
    const { s, l } = legacyPending();
    modify(s, l);
    const fixed = migrateDemoState(s);
    assert.deepEqual(
      fixed.letters.find((x) => x.id === l.id),
      l,
    );
    assert.equal(pendingSelectionIssues(fixed).length, 1);
    assert.ok(pendingSelectionIssues(fixed)[0].reason);
    assert.ok(
      !availableLetters(fixed, demoPostmen[1]).some((x) => x.id === l.id),
    );
    assert.ok(!canReadAssignedLetter(l, demoPostmen[0]));
  }
});

test("missing selection time is reported without inventing a timestamp or blocking an otherwise clear normal selection", () => {
  const { s, l } = legacyPending();
  l.history.pop();
  l.assignedAt = s.now; // A staff assignment time is not a selection time.
  const fixed = migrateDemoState(s);
  const restored = fixed.letters.find((x) => x.id === l.id)!;
  assert.equal(restored.status, "claimed");
  assert.equal(knownSelectionTime(restored), undefined);
  assert.equal(restored.selectedAt, undefined);
  assert.ok(canReadAssignedLetter(restored, demoPostmen[0]));
  assert.doesNotThrow(() =>
    applyCommand(fixed, {
      type: "submitReply",
      id: l.id,
      postmanId: demoPostmen[0],
      pages: [samplePage()],
      guidelines: true,
    }),
  );
});

test("repository reload persists repairs without resetting other keys or duplicating migration history", async () => {
  const { s, l } = legacyPending();
  const values = new Map([
    [storageKey, JSON.stringify(s)],
    ["ongi.prototype.reply-draft", "synthetic draft stays"],
  ]);
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
  const first = createMockRepository(storage);
  const repaired = first.getSnapshot();
  assert.equal(repaired.letters.find((x) => x.id === l.id)!.status, "claimed");
  const second = createMockRepository(storage);
  assert.deepEqual(second.getSnapshot(), repaired);
  assert.equal(
    values.get("ongi.prototype.reply-draft"),
    "synthetic draft stays",
  );
  const ordinary = repaired.letters.find((x) => x.status === "available")!;
  const race = await Promise.allSettled([
    first.execute({
      type: "claim",
      id: ordinary.id,
      postmanId: demoPostmen[0],
    }),
    second.execute({
      type: "claim",
      id: ordinary.id,
      postmanId: demoPostmen[1],
    }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
});
