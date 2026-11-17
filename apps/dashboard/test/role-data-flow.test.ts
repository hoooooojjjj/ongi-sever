import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  samplePage,
  revisionOptions,
} from "../src/features/prototype/fixtures";
import { createLetterDraft } from "../src/features/prototype/model";
import type { DemoState } from "../src/features/prototype/model";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";
import { createMockProcessingService } from "../src/features/prototype/mock-processing-service";
import { createPrototypeDataService } from "../src/features/prototype/data-service";
import { migrateDemoState } from "../src/features/prototype/migrations";
import { readRoute } from "../src/app/router";
function setup(initial = initialState()) {
  const values = new Map([[storageKey, JSON.stringify(initial)]]);
  let fail = false;
  const storage = {
    getItem: (key: string) => {
      if (fail) throw new Error("mock read failure");
      return values.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const repository = createMockRepository(storage);
  const data = createPrototypeDataService(
    repository,
    createMockProcessingService(repository),
  );
  return {
    repository,
    data,
    storage,
    values,
    failRead: () => {
      fail = true;
    },
  };
}
function batch(now: string, count = 3) {
  return {
    region: "부산",
    collectedAt: now,
    volunteer: "합성 봉사자",
    letters: Array.from({ length: count }, (_, i) =>
      createLetterDraft(
        i === 0 ? [samplePage(), samplePage(1)] : [samplePage(i)],
      ),
    ),
  };
}
async function settle(
  x: ReturnType<typeof setup>,
  target: "letter" | "reply",
  id: string,
) {
  const entity = (
    target === "letter"
      ? x.repository.getSnapshot().letters
      : x.repository.getSnapshot().replies
  ).find((x) => x.id === id)!;
  const p = entity.processing;
  await x.repository.execute({
    type: "processingTick",
    target,
    id,
    jobId: p.id,
    inputVersion: p.inputVersion,
    at: p.aiFinishedAt + 1,
  });
}
test("upload keeps draft IDs and page groups; intake queries cannot generate data or restart analysis; repeat upload returns one receipt", async () => {
  const x = setup(),
    input = batch(x.repository.getSnapshot().now),
    before = x.repository.getSnapshot();
  const receipt = await x.data.uploadBatch(input);
  assert.deepEqual(
    receipt.letterIds,
    input.letters.map((l) => l.id),
  );
  const s = x.repository.getSnapshot();
  assert.equal(s.letters.length, before.letters.length + 3);
  assert.equal(s.folders.length, before.folders.length + 1);
  assert.equal(
    s.letters.find((l) => l.id === input.letters[0].id)!.pages.length,
    2,
  );
  assert.ok(
    s.letters
      .filter((l) => receipt.letterIds.includes(l.id))
      .every(
        (l) =>
          l.processing.ocrStatus === "pending" &&
          l.processing.aiStatus === "pending",
      ),
  );
  const snapshot = JSON.stringify(s),
    fresh = await x.data.loadNewLetters();
  assert.equal(fresh.folders.length, 1);
  assert.equal(fresh.letters.length, 3);
  assert.equal(JSON.stringify(x.repository.getSnapshot()), snapshot);
  await x.data.acknowledgeIntake(fresh.receipt);
  assert.equal((await x.data.loadNewLetters()).folders.length, 0);
  assert.deepEqual(x.repository.getSnapshot().letters, s.letters);
  assert.deepEqual(x.repository.getSnapshot().replies, s.replies);
  assert.deepEqual(
    await x.data.uploadBatch({
      ...input,
      letters: [...input.letters].reverse(),
    }),
    receipt,
  );
  const reload = createMockRepository(x.storage);
  assert.equal(
    reload.getSnapshot().inbox.folderIds.includes(receipt.folder.id),
    true,
  );
  assert.equal(reload.getSnapshot().letters.length, before.letters.length + 3);
});
test("separate repository instances share uploads and confirmations without duplicating IDs or restarting jobs", async () => {
  const x = setup(),
    other = createMockRepository(x.storage),
    service = createPrototypeDataService(
      other,
      createMockProcessingService(other),
    );
  const inputs = [
    batch(x.repository.getSnapshot().now, 1),
    batch(x.repository.getSnapshot().now, 1),
  ];
  const [a, b] = await Promise.all(
    inputs.map((input) => x.data.uploadBatch(input)),
  );
  assert.notEqual(a.folder.id, b.folder.id);
  assert.deepEqual(
    a.letterIds,
    inputs[0].letters.map((l) => l.id),
  );
  const jobs = x.repository.getSnapshot().letters.map((l) => l.processing.id),
    fresh = await service.loadNewLetters();
  assert.equal(fresh.folders.length, 2);
  await service.acknowledgeIntake(fresh.receipt);
  assert.equal((await x.data.loadNewLetters()).folders.length, 0);
  assert.deepEqual(
    x.repository.getSnapshot().letters.map((l) => l.processing.id),
    jobs,
  );
});
test("three-role data flow preserves hold and locks; revision is a new receipt and old acknowledgements cannot hide it", async () => {
  const x = setup(),
    input = batch(x.repository.getSnapshot().now),
    receipt = await x.data.uploadBatch(input);
  for (const id of receipt.letterIds) await settle(x, "letter", id);
  await x.data.classify({
    ids: [receipt.letterIds[2]],
    decision: "hold",
    holdReason: "합성 추가 확인",
  });
  // The second mock is risk-suspected: staff reviews it individually, never in a quick batch.
  for (const id of receipt.letterIds.slice(0, 2))
    await x.data.classify({ ids: [id], decision: "normal" });
  assert.ok(
    !(await x.data.listAvailableLetters("시연 우체부 가")).some(
      (l) => l.id === receipt.letterIds[2],
    ),
  );
  const id = receipt.letterIds[0];
  await x.data.requestLetter({ id, postmanId: "시연 우체부 가" });
  assert.ok(
    !(await x.data.listAvailableLetters("시연 우체부 나")).some(
      (l) => l.id === id,
    ),
  );
  await assert.rejects(
    x.data.requestLetter({ id, postmanId: "시연 우체부 나" }),
    /선택/,
  );
  assert.equal(
    x.repository.getSnapshot().letters.find((l) => l.id === id)!.status,
    "claimed",
  );
  const r = await x.data.submitReply({
    id,
    postmanId: "시연 우체부 가",
    pages: [samplePage(0, true)],
    guidelines: true,
  });
  assert.equal(r.letterId, id);
  assert.equal(r.processing.ocrStatus, "pending");
  const first = await x.data.loadNewReplies();
  assert.deepEqual(
    first.replies.map((r) => r.id),
    [r.id],
  );
  await x.data.acknowledgeIntake(first.receipt);
  assert.equal((await x.data.loadNewReplies()).replies.length, 0);
  await settle(x, "reply", r.id);
  await x.data.reviewReply({
    ids: [r.id],
    decision: "revision",
    memo: "",
    message: "합성 수정 요청",
    issues: [revisionOptions[0]],
    evaluation: [],
    versions: { [r.id]: r.version },
  });
  const revision = await x.data.submitReply({
    id,
    postmanId: "시연 우체부 가",
    pages: [samplePage(1, true)],
    guidelines: true,
  });
  assert.equal(revision.id, r.id);
  assert.equal(revision.version, 2);
  assert.equal(revision.previousVersions[0].message, "합성 수정 요청");
  await x.data.acknowledgeIntake(first.receipt);
  const second = await x.data.loadNewReplies();
  assert.equal(second.replies[0].version, 2);
  await x.data.acknowledgeIntake(second.receipt);
  await settle(x, "reply", r.id);
  await x.data.reviewReply({
    ids: [r.id],
    decision: "pass",
    memo: "직원 확인",
    message: "",
    issues: [],
    evaluation: [],
    versions: { [r.id]: 2 },
  });
  const final = x.repository.getSnapshot();
  assert.equal(final.replies.find((x) => x.id === r.id)!.status, "shipping");
  assert.equal(final.letters.find((l) => l.id === id)!.decision, "normal");
  assert.equal(
    final.letters.find((l) => l.id === receipt.letterIds[2])!.status,
    "held",
  );
});
test("failed reads cannot acknowledge data; old stored workflow migrates without losing letters or replies", async () => {
  const x = setup();
  await x.data.uploadBatch(batch(x.repository.getSnapshot().now, 1));
  const before = JSON.stringify(x.repository.getSnapshot());
  x.failRead();
  await assert.rejects(x.data.loadNewLetters(), /읽지 못/);
  assert.equal(JSON.stringify(x.repository.getSnapshot()), before);
  const legacy = initialState() as Partial<DemoState>;
  delete legacy.inbox;
  const migrated = migrateDemoState(legacy);
  assert.deepEqual(migrated.letters, legacy.letters);
  assert.deepEqual(migrated.replies, legacy.replies);
  assert.deepEqual(
    migrated.inbox.folderIds,
    legacy.folders!.map((f) => f.id),
  );
});
test("role entry paths and legacy hashes resolve without changing employee routes", () => {
  assert.deepEqual(readRoute("/dashboard/upload/", ""), ["volunteer", "home"]);
  assert.deepEqual(readRoute("/dashboard/postman/", ""), ["postman", "home"]);
  assert.deepEqual(readRoute("/dashboard/", ""), ["staff", "letters", "all"]);
  assert.deepEqual(readRoute("/dashboard/", "#/upload"), ["volunteer"]);
  assert.deepEqual(readRoute("/dashboard/", "#/staff/replies/review"), [
    "staff",
    "replies",
    "review",
  ]);
  assert.deepEqual(readRoute("/dashboard/", "#/volunteer/home"), [
    "volunteer",
    "home",
  ]);
});
