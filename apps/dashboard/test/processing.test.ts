import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, samplePage } from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";
import { createMockProcessingService } from "../src/features/prototype/mock-processing-service";
import { processingCounts } from "../src/features/prototype/processing-model";
import type { ProcessingClock } from "../src/features/prototype/mock-processing-service";
import type { Command, DemoState } from "../src/features/prototype/model";
const imported = () =>
  applyCommand(initialState(), { type: "importLetters" }, 10000);
function tick(
  s: DemoState,
  id: string,
  at: number,
  target: "letter" | "reply" = "letter",
) {
  const entity = (target === "letter" ? s.letters : s.replies).find(
    (x) => x.id === id,
  )!;
  const job = entity.processing;
  return applyCommand(s, {
    type: "processingTick",
    target,
    id,
    jobId: job.id,
    inputVersion: job.inputVersion,
    at,
  });
}
function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}
class FakeClock implements ProcessingClock {
  time = Date.now();
  id = 0;
  timers = new Map<number, { at: number; fn: () => void }>();
  now = () => this.time;
  setTimer = (fn: () => void, ms: number) => {
    const id = ++this.id;
    this.timers.set(id, { at: this.time + ms, fn });
    return id;
  };
  clearTimer = (id: unknown) => {
    this.timers.delete(id as number);
  };
  async advance(ms: number) {
    const until = this.time + ms;
    let guard = 0;
    while (true) {
      const next = [...this.timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > until) break;
      if (++guard > 200) throw new Error("timer spin");
      this.time = next[1].at;
      this.timers.delete(next[0]);
      next[1].fn();
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    this.time = until;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}
test("acceptance stores five IDs and pages before any OCR or AI result and deduplicates batch requests", () => {
  const s = initialState();
  const command: Command = {
    type: "uploadBatch",
    input: {
      region: "서울",
      collectedAt: s.now,
      volunteer: "시연",
      letters: Array.from({ length: 5 }, (_, i) => ({
        id: `draft-${i}`,
        pages: i === 0 ? [samplePage(), samplePage(1)] : [samplePage(i)],
      })),
    },
  };
  const accepted = applyCommand(s, command, 10000);
  const batch = accepted.letters.filter(
    (l) => l.folderId === accepted.folders[0].id,
  );
  assert.equal(batch.length, 5);
  assert.equal(batch[0].pages.length, 2);
  assert.equal(new Set(batch.map((l) => l.id)).size, 5);
  assert.ok(
    batch.every(
      (l) =>
        l.text === "" &&
        l.analysis.kind === "awaiting" &&
        l.processing.ocrStatus === "pending" &&
        l.processing.aiStatus === "pending" &&
        l.status === "pending",
    ),
  );
  assert.equal(applyCommand(accepted, command), accepted);
  assert.throws(
    () =>
      applyCommand(accepted, {
        type: "uploadBatch",
        input: { ...command.input, letters: [command.input.letters[0]] },
      }),
    /이미 접수/,
  );
  const duplicate = { id: "duplicate", pages: [samplePage()] };
  assert.throws(
    () =>
      applyCommand(s, {
        type: "uploadBatch",
        input: { ...command.input, letters: [duplicate, duplicate] },
      }),
    /중복/,
  );
});
test("independent OCR and AI stages expose text first and only then the prepared analysis", () => {
  let s = imported();
  const [first, second] = s.letters.filter(
    (l) => l.folderId === "F-NEW-SAMPLE",
  );
  const p = first.processing;
  s = tick(s, first.id, p.ocrStartedAt);
  assert.equal(
    s.letters.find((l) => l.id === first.id)!.processing.ocrStatus,
    "processing",
  );
  assert.equal(
    s.letters.find((l) => l.id === second.id)!.processing.ocrStatus,
    "pending",
  );
  s = tick(s, first.id, p.ocrFinishedAt);
  let l = s.letters.find((l) => l.id === first.id)!;
  assert.ok(l.text);
  assert.equal(l.processing.aiStatus, "pending");
  assert.equal(l.analysis.kind, "awaiting");
  s = tick(s, first.id, p.aiStartedAt);
  assert.equal(
    s.letters.find((l) => l.id === first.id)!.processing.aiStatus,
    "processing",
  );
  s = tick(s, first.id, p.aiFinishedAt);
  l = s.letters.find((l) => l.id === first.id)!;
  assert.equal(l.analysis.kind, "normal");
  assert.equal(l.status, "pending");
  assert.equal(l.analysis.confidence, null);
  assert.equal(
    tick(s, first.id, p.aiFinishedAt + 10),
    s,
    "completed jobs are not rerun",
  );
});
test("unreadable and failed OCR skip AI; AI retry keeps successful OCR and rejects stale runs", () => {
  let s = imported();
  const batch = s.letters.filter((l) => l.folderId === "F-NEW-SAMPLE");
  for (const l of batch) s = tick(s, l.id, l.processing.aiFinishedAt + 1);
  const unreadable = s.letters.find((l) => l.id === batch[2].id)!;
  assert.equal(unreadable.processing.ocrStatus, "unreadable");
  assert.equal(unreadable.processing.aiStatus, "skipped");
  assert.equal(unreadable.analysis.evidence.length, 0);
  const failed = s.letters.find((l) => l.id === batch[3].id)!;
  assert.equal(failed.processing.ocrStatus, "failed");
  assert.equal(failed.text, "");
  assert.equal(failed.processing.aiStatus, "skipped");
  const aiFailed = s.letters.find((l) => l.id === batch[4].id)!;
  assert.equal(aiFailed.processing.aiStatus, "failed");
  const text = aiFailed.text;
  s = applyCommand(
    s,
    { type: "retryProcessing", target: "letter", id: aiFailed.id },
    50000,
  );
  let retried = s.letters.find((l) => l.id === aiFailed.id)!;
  assert.equal(retried.text, text);
  assert.equal(retried.processing.ocrStatus, "completed");
  assert.notEqual(retried.processing.id, aiFailed.processing.id);
  assert.equal(
    applyCommand(s, {
      type: "processingTick",
      target: "letter",
      id: aiFailed.id,
      jobId: aiFailed.processing.id,
      inputVersion: 1,
      at: 90000,
    }),
    s,
  );
  s = tick(s, retried.id, retried.processing.aiFinishedAt);
  retried = s.letters.find((l) => l.id === retried.id)!;
  assert.equal(retried.processing.aiStatus, "completed");
  assert.equal(retried.status, "pending");
  s = applyCommand(
    s,
    { type: "retryProcessing", target: "letter", id: unreadable.id },
    80000,
  );
  const readable = s.letters.find((l) => l.id === unreadable.id)!;
  s = tick(s, readable.id, readable.processing.aiFinishedAt);
  const recovered = s.letters.find((l) => l.id === readable.id)!;
  assert.equal(recovered.processing.ocrStatus, "completed");
  assert.equal(recovered.analysis.kind, "normal");
  assert.ok(!recovered.text.includes("판독 불가"));
});
test("late analysis cannot overwrite a staff classification or manual reply feedback", () => {
  let s = imported();
  const risk = s.letters.find(
    (l) => l.folderId === "F-NEW-SAMPLE" && l.processing.sampleIndex === 1,
  )!;
  s = applyCommand(s, {
    type: "classify",
    ids: [risk.id],
    decision: "normal",
    category: "가족",
    riskSignal: "없음",
    manualReview: true,
    memo: "직원 직접 확인",
  });
  s = tick(s, risk.id, risk.processing.aiFinishedAt);
  const l = s.letters.find((l) => l.id === risk.id)!;
  assert.equal(l.analysis.kind, "risk");
  assert.equal(l.status, "available");
  assert.equal(l.category, "가족");
  assert.equal(l.memo, "직원 직접 확인");
  assert.equal(l.decision, "normal");
  s = applyCommand(s, { type: "claim", id: l.id, postmanId: "시연 우체부 가" });
  const submission: Command = {
    type: "submitReply",
    id: l.id,
    postmanId: "시연 우체부 가",
    pages: [samplePage(0, true)],
    guidelines: true,
  };
  s = applyCommand(s, submission, 70000);
  const r = s.replies.at(-1)!;
  assert.equal(r.text, "");
  assert.equal(r.processing.ocrStatus, "pending");
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    versions: { [r.id]: 1 },
    decision: "revision",
    memo: "직원 메모",
    issues: ["장 누락"],
    message: "다시 등록해 주세요",
    manualReview: true,
    evaluation: [true, true, true, false],
  });
  s = tick(s, r.id, r.processing.aiFinishedAt, "reply");
  let current = s.replies.find((x) => x.id === r.id)!;
  assert.equal(current.status, "revision");
  assert.equal(current.message, "다시 등록해 주세요");
  assert.deepEqual(current.feedbackIssues, ["장 누락"]);
  assert.equal(current.memo, "직원 메모");
  s = applyCommand(s, submission, 100000);
  current = s.replies.find((x) => x.id === r.id)!;
  assert.equal(current.version, 2);
  assert.equal(current.text, "");
  assert.equal(current.processing.aiStatus, "pending");
  assert.equal(current.previousVersions.length, 1);
  const before = s;
  assert.equal(
    applyCommand(s, {
      type: "processingTick",
      target: "reply",
      id: r.id,
      jobId: r.processing.id,
      inputVersion: 1,
      at: 200000,
    }),
    before,
  );
});
test("service events, refresh catch-up and reset work with a controllable clock and no React timers", async () => {
  const storage = memory();
  const repo = createMockRepository(storage);
  await repo.execute({ type: "importLetters" });
  const batch = repo
    .getSnapshot()
    .letters.filter((l) => l.folderId === "F-NEW-SAMPLE");
  const clock = new FakeClock();
  clock.time = batch[0].processing.queuedAt;
  const source = createMockProcessingService(repo, clock);
  let events = 0;
  const unlisten = source.subscribeStatus(
    "letter",
    batch[0].id,
    () => events++,
  );
  const stop = source.start();
  const id = source.getStatus("letter", batch[0].id)!.id;
  for (let i = 0; i < 5; i++)
    assert.equal(source.getStatus("letter", batch[0].id)!.id, id);
  assert.equal(events, 0);
  await clock.advance(1000);
  assert.equal(
    source.getStatus("letter", batch[0].id)!.ocrStatus,
    "processing",
  );
  assert.equal(source.getStatus("letter", batch[1].id)!.ocrStatus, "pending");
  assert.ok(events > 0);
  stop();
  unlisten();
  assert.equal(clock.timers.size, 0);
  clock.time += 5000;
  const restored = createMockRepository(storage);
  const resumed = createMockProcessingService(restored, clock);
  const stopResumed = resumed.start();
  await clock.advance(0);
  assert.equal(resumed.getStatus("letter", batch[0].id)!.aiStatus, "completed");
  assert.equal(resumed.getStatus("letter", batch[0].id)!.id, id);
  await clock.advance(10000);
  const counts = processingCounts(
    restored.getSnapshot().letters.filter((l) => l.folderId === "F-NEW-SAMPLE"),
  );
  assert.equal(counts.completed, 2);
  assert.equal(counts.attention, 3);
  await restored.execute({ type: "importReplies" });
  await restored.execute({ type: "reset" });
  const resetIds = restored.getSnapshot().letters.map((l) => l.id);
  await clock.advance(20000);
  assert.deepEqual(
    restored.getSnapshot().letters.map((l) => l.id),
    resetIds,
  );
  assert.ok(
    !restored.getSnapshot().letters.some((l) => l.folderId === "F-NEW-SAMPLE"),
  );
  stopResumed();
  assert.equal(clock.timers.size, 0);
});
test("storage failure suspends automatic processing instead of spinning and can resume", async () => {
  const storage = memory();
  let fail = false;
  const repo = createMockRepository({
    getItem: storage.getItem,
    setItem: (k, v) => {
      if (fail) throw new Error("quota");
      storage.setItem(k, v);
    },
  });
  await repo.execute({ type: "importLetters" });
  const clock = new FakeClock();
  clock.time = repo.getSnapshot().letters.at(-5)!.processing.queuedAt;
  const source = createMockProcessingService(repo, clock);
  source.start();
  fail = true;
  await clock.advance(3000);
  assert.ok(source.getError());
  assert.equal(clock.timers.size, 0);
  fail = false;
  await repo.refresh();
  source.resume();
  await clock.advance(15000);
  assert.equal(source.getError(), "");
  source.start()();
});
test("older saved jobs/results migrate without resetting completed work or request IDs", () => {
  const storage = memory();
  const saved = JSON.parse(JSON.stringify(initialState()));
  saved.version = 2;
  for (const l of saved.letters) delete l.processing;
  for (const r of saved.replies) delete r.processing;
  const archived = {
    ...saved.replies[0],
    status: "revision",
    issues: ["기존 직원 수정 항목"],
  };
  delete archived.feedbackIssues;
  saved.replies[0].previousVersions = [archived];
  storage.setItem(storageKey, JSON.stringify(saved));
  const first = createMockRepository(storage);
  const second = createMockRepository(storage);
  assert.deepEqual(
    first.getSnapshot().replies[0].previousVersions[0].feedbackIssues,
    ["기존 직원 수정 항목"],
  );
  assert.equal(second.getSnapshot().version, 3);
  assert.deepEqual(first.getSnapshot(), second.getSnapshot());
  assert.equal(first.getSnapshot().letters[0].text, saved.letters[0].text);
  assert.equal(first.getSnapshot().letters[0].processing.aiStatus, "completed");
});
