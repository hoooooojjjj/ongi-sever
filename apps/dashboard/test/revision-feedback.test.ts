import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  revisionOptions,
  samplePage,
} from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  revisionRequestError,
  otherRevisionReason,
} from "../src/features/prototype/revision-feedback";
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

test("basic revision reasons accept an empty or whitespace-only optional message and keep AI findings separate", () => {
  for (const message of ["", " \t\n "]) {
    const { state, reply, command } = setup();
    const issues = [revisionOptions[0], revisionOptions[2]];
    assert.equal(revisionRequestError(issues, message), "");
    const next = applyCommand(state, command(issues, message));
    const saved = next.replies.find((r) => r.id === reply.id)!;
    assert.equal(saved.status, "revision");
    assert.equal(saved.message, "");
    assert.deepEqual(saved.feedbackIssues, issues);
    assert.deepEqual(saved.issues, reply.issues);
    const letter = next.letters.find((l) => l.id === reply.letterId)!;
    assert.equal(letter.status, "revision");
    assert.equal(letter.postmanId, reply.postmanId);
    issues[0] = "changed caller input";
    assert.equal(saved.feedbackIssues[0], revisionOptions[0]);
  }
});

test("basic revision reasons and an additional message are saved in separate fields", () => {
  const { state, reply, command } = setup();
  const issues = [revisionOptions[1]];
  const next = applyCommand(
    state,
    command(issues, "  서명 위치를 확인해 주세요.  "),
  );
  const saved = next.replies.find((r) => r.id === reply.id)!;
  assert.deepEqual(saved.feedbackIssues, issues);
  assert.equal(saved.message, "서명 위치를 확인해 주세요.");
  assert.ok(saved.history.at(-1)!.note.includes(revisionOptions[1]));
});

test("other requires a non-whitespace message even when a basic reason is also checked", () => {
  const { state, command } = setup();
  const before = structuredClone(state);
  for (const issues of [
    [otherRevisionReason],
    [revisionOptions[0], otherRevisionReason],
  ])
    for (const message of ["", " \t\n "]) {
      assert.match(revisionRequestError(issues, message), /기타/);
      assert.throws(
        () => applyCommand(state, command(issues, message)),
        /기타/,
      );
      assert.deepEqual(state, before);
    }
});

test("other with a concrete message accepts the revision request", () => {
  const { state, reply, command } = setup();
  const message = "두 번째 장의 위쪽 여백을 포함해 다시 촬영해 주세요.";
  const next = applyCommand(state, command([otherRevisionReason], message));
  const saved = next.replies.find((r) => r.id === reply.id)!;
  assert.equal(saved.status, "revision");
  assert.deepEqual(saved.feedbackIssues, [otherRevisionReason]);
  assert.equal(saved.message, message);
});

test("no revision reason is invalid with or without an additional message", () => {
  const { state, command } = setup();
  for (const message of ["", "메시지만 입력"])
    assert.throws(() => applyCommand(state, command([], message)), /하나 이상/);
});

test("message-free feedback survives reload and reply resubmission, retains revisions and still needs a staff decision", async () => {
  const { state, reply, command } = setup();
  const values = new Map([[storageKey, JSON.stringify(state)]]);
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
  const repository = createMockRepository(storage);
  const reasons = [revisionOptions[0], revisionOptions[2]];
  await repository.execute(command(reasons, ""));
  const reloaded = createMockRepository(storage);
  const saved = reloaded.getSnapshot().replies.find((r) => r.id === reply.id)!;
  assert.equal(saved.message, "");
  assert.deepEqual(saved.feedbackIssues, reasons);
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
  assert.deepEqual(revised.previousVersions[0].feedbackIssues, reasons);
  assert.equal(revised.previousVersions[0].message, "");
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
