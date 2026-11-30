import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, samplePage } from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import { revisionRequestError } from "../src/features/prototype/revision-feedback";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";
import type { Command } from "../src/features/prototype/model";

function setup() {
  const state = initialState();
  const reply = state.replies.find(
    (r) =>
      r.status === "review" &&
      r.recommendation === "pass" &&
      r.processing.aiStatus === "completed",
  )!;
  const command = (
    issues: string[],
    message: string,
  ): Extract<Command, { type: "review" }> => ({
    type: "review",
    ids: [reply.id],
    decision: "revision",
    memo: "직원 직접 확인",
    issues,
    message,
    evaluation: [],
    versions: { [reply.id]: reply.version },
  });
  return { state, reply, command };
}

test("revision request requires concrete free text and keeps AI findings separate", () => {
  for (const message of ["", " \t\n "]) {
    const { state, command } = setup();
    assert.match(revisionRequestError([], message), /입력/);
    assert.throws(() => applyCommand(state, command([], message)), /입력/);
  }
});

test("free text saves without invented reason codes", () => {
  const { state, reply, command } = setup();
  const next = applyCommand(
    state,
    command([], "  서명 위치를 확인해 주세요.  "),
  );
  const saved = next.replies.find((r) => r.id === reply.id)!;
  assert.deepEqual(saved.feedbackIssues, []);
  assert.equal(saved.message, "서명 위치를 확인해 주세요.");
  assert.deepEqual(saved.issues, reply.issues);
  assert.equal(
    next.letters.find((l) => l.id === reply.letterId)!.postmanId,
    reply.postmanId,
  );
});

test("message alone is valid", () => {
  const { state, reply, command } = setup();
  const next = applyCommand(state, command([], "메시지만 입력"));
  assert.equal(
    next.replies.find((item) => item.id === reply.id)?.status,
    "revision",
  );
});

test("free-text feedback survives reload and reply resubmission, retains revisions and still needs a staff decision", async () => {
  const { state, reply, command } = setup();
  const values = new Map([[storageKey, JSON.stringify(state)]]);
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
  const repository = createMockRepository(storage);
  const message = "내용을 더 분명하게 적어 주세요.";
  await repository.execute(command([], message));
  const reloaded = createMockRepository(storage);
  const saved = reloaded.getSnapshot().replies.find((r) => r.id === reply.id)!;
  assert.equal(saved.message, message);
  assert.deepEqual(saved.feedbackIssues, []);
  await reloaded.execute({
    type: "submitReply",
    id: reply.letterId,
    postmanId: reply.postmanId,
    pages: [samplePage(1, true)],
    guidelines: true,
  });
  const revised = reloaded
    .getSnapshot()
    .replies.find((r) => r.id === reply.id)!;
  assert.equal(revised.version, reply.version + 1);
  assert.equal(revised.status, "review");
  assert.equal(revised.postmanId, reply.postmanId);
  assert.equal(revised.letterId, reply.letterId);
  assert.deepEqual(revised.previousVersions[0].feedbackIssues, []);
  assert.equal(revised.previousVersions[0].message, message);
  assert.deepEqual(revised.previousVersions[0].pages, reply.pages);
  assert.equal(revised.approvedVersion, undefined);
  await reloaded.execute({
    type: "processingTick",
    target: "reply",
    id: revised.id,
    jobId: revised.processing.id,
    inputVersion: revised.version,
    at: revised.processing.aiFinishedAt + 1,
  });
  await reloaded.execute({
    ...command([], ""),
    decision: "pass",
    versions: { [revised.id]: revised.version },
  });
  assert.equal(
    reloaded.getSnapshot().replies.find((r) => r.id === revised.id)!.status,
    "shipping",
  );
});
