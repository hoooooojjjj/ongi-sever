import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import {
  initialState,
  revisionOptions,
  samplePage,
} from "../src/features/prototype/fixtures";
import { createLetterDraft } from "../src/features/prototype/model";
import { createMockPrototypeService } from "../src/features/prototype/mock-service";
import { storageKey } from "../src/features/prototype/repository";
import type { ProcessingClock } from "../src/features/prototype/mock-processing-service";

class Clock implements ProcessingClock {
  time = Date.now();
  serial = 0;
  timers = new Map<number, { at: number; fn: () => void }>();
  now = () => this.time;
  setTimer = (fn: () => void, ms: number) => {
    const id = ++this.serial;
    this.timers.set(id, { at: this.time + ms, fn });
    return id;
  };
  clearTimer = (id: unknown) => {
    this.timers.delete(id as number);
  };
  async advance(ms = 20000) {
    const end = this.time + ms;
    let count = 0;
    while (true) {
      const next = [...this.timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      assert.ok(++count < 200, "processing must not spin");
      this.time = next[1].at;
      this.timers.delete(next[0]);
      next[1].fn();
      await new Promise<void>((done) => setImmediate(done));
    }
    this.time = end;
  }
}
function setup(raw = JSON.stringify(initialState())) {
  const values = new Map([[storageKey, raw]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const clock = new Clock();
  const data = createMockPrototypeService({ storage, clock });
  return { values, storage, clock, data };
}

test("application service alone connects upload, hold, meeting, autonomous choice, revision, rejection and pass", async (t) => {
  const { data, clock, storage } = setup();
  t.after(data.processing.start());
  let changes = 0;
  t.after(data.subscribe(() => changes++));
  const letters = Array.from({ length: 3 }, (_, i) =>
    createLetterDraft([samplePage(i)]),
  );
  const receipt = await data.uploadBatch({
    region: "서울",
    collectedAt: data.getSnapshot().now,
    volunteer: "합성 봉사자",
    letters,
  });
  const [normal, risk, held] = receipt.letterIds;
  assert.deepEqual(
    receipt.letterIds,
    letters.map((l) => l.id),
  );
  assert.ok((await data.listFolders()).some((f) => f.id === receipt.folder.id));
  assert.equal((await data.getLetter(normal))!.processing.ocrStatus, "pending");
  const intake = await data.loadNewLetters();
  await data.acknowledgeIntake(intake.receipt);
  assert.equal(data.getNewIntake().folders.length, 0);
  await data.classify({
    ids: [held],
    decision: "hold",
    holdReason: "합성 확인",
  });
  await clock.advance();
  assert.equal(
    data.processing.getStatus("letter", normal)!.aiStatus,
    "completed",
  );
  assert.equal(
    data.getSnapshot().letters.find((l) => l.id === held)!.status,
    "held",
  );
  await data.updateHeld({ id: held, reason: "합성 재확인", memo: "직원 메모" });
  await data.resumeReview(held);
  await data.requestDetailedReview({ target: "letter", id: held });
  assert.equal(
    data.getSnapshot().letters.find((l) => l.id === held)!.reviewPreference!
      .mode,
    "detailed",
  );
  await data.classify({ ids: [normal], decision: "normal" });
  await data.classify({ ids: [risk], decision: "risk" });
  await data.startMeeting();
  await data.saveMeetingDecision({
    letterId: risk,
    decision: {
      action: "일반 편지로 전환",
      assignee: "시연 직원",
      memo: "합성 회의",
      reason: "",
      todo: "",
    },
  });
  await data.finishMeeting();
  assert.ok(
    (await data.listAvailableLetters("시연 우체부 가")).some(
      (l) => l.id === risk,
    ),
  );
  const account = "시연 우체부 가";
  await data.requestLetter({ id: normal, postmanId: account });
  assert.equal(
    data.getSnapshot().letters.find((l) => l.id === normal)!.status,
    "claimed",
  );
  await assert.rejects(
    data.requestLetter({ id: normal, postmanId: "시연 우체부 나" }),
  );
  const input = {
    id: normal,
    postmanId: account,
    pages: [samplePage(0, true)],
    guidelines: true,
  };
  const reply = await data.submitReply(input);
  assert.ok(
    (await data.loadNewReplies()).replies.some((r) => r.id === reply.id),
  );
  await clock.advance();
  await data.reviewReply({
    ids: [reply.id],
    decision: "revision",
    memo: "",
    message: "답장 형식을 확인해 주세요.",
    issues: [revisionOptions[0]],
    evaluation: [],
    versions: { [reply.id]: 1 },
  });
  const revised = await data.submitReply(input);
  assert.equal(revised.version, 2);
  assert.deepEqual(revised.previousVersions[0].feedbackIssues, [
    revisionOptions[0],
  ]);
  await clock.advance();
  await data.reviewReply({
    ids: [reply.id],
    decision: "reject",
    memo: "합성 반려",
    message: "",
    issues: [],
    evaluation: [],
    versions: { [reply.id]: 2 },
  });
  const other = "시연 우체부 나";
  assert.ok(
    (await data.listAvailableLetters(other)).some((l) => l.id === normal),
  );
  assert.ok(
    !(await data.listAvailableLetters(account)).some((l) => l.id === normal),
  );
  await data.requestLetter({ id: normal, postmanId: other });
  await data.releaseLetter({ id: normal, postmanId: other });
  await data.requestLetter({ id: normal, postmanId: other });
  const replacement = await data.submitReply({ ...input, postmanId: other });
  await clock.advance();
  await data.reviewReply({
    ids: [replacement.id],
    decision: "pass",
    memo: "직원 확인",
    message: "",
    issues: [],
    evaluation: [],
    versions: { [replacement.id]: 1 },
  });
  assert.equal(
    data.getSnapshot().replies.find((r) => r.id === replacement.id)!.status,
    "shipping",
  );
  assert.equal(
    data.getSnapshot().letters.find((l) => l.id === normal)!.decision,
    "normal",
  );
  assert.ok(changes > 10);
  await data.recovery.refresh();
  const restored = createMockPrototypeService({ storage });
  assert.deepEqual(restored.getSnapshot(), data.getSnapshot());
  assert.ok(!("repository" in data) && !("execute" in data));
});

test("processing and demo ports retain status subscriptions, retry and deadline-only time advancement", async (t) => {
  const { data, clock } = setup();
  t.after(data.processing.start());
  await data.demo.importLetters();
  await data.demo.importReplies();
  const unreadable = data
    .getSnapshot()
    .letters.find(
      (l) => l.folderId === "F-NEW-SAMPLE" && l.processing.sampleIndex === 2,
    )!;
  let updates = 0;
  const unsubscribe = data.processing.subscribeStatus(
    "letter",
    unreadable.id,
    () => updates++,
  );
  await clock.advance();
  assert.equal(
    data.getProcessingStatus("letter", unreadable.id)!.ocrStatus,
    "unreadable",
  );
  assert.ok(updates > 0);
  await data.processing.retry({ target: "letter", id: unreadable.id });
  await clock.advance();
  assert.equal(
    data.processing.getStatus("letter", unreadable.id)!.aiStatus,
    "completed",
  );
  const before = data
    .getSnapshot()
    .letters.map((l) => [l.id, l.status, l.decision]);
  await data.demo.advanceTime(7);
  assert.deepEqual(
    data.getSnapshot().letters.map((l) => [l.id, l.status, l.decision]),
    before,
  );
  unsubscribe();
  const count = updates;
  await data.demo.advanceTime(1);
  assert.equal(updates, count);
});

test("service recovery blocks corrupt data across all business paths and permits only explicit reset or a valid reread", async () => {
  const bad = "{synthetic-corruption";
  const { data, values } = setup(bad);
  assert.ok(data.recovery.getError());
  for (const action of [
    () => data.demo.importLetters(),
    () => data.startMeeting(),
    () => data.resumeReview("unknown"),
    () => data.processing.retry({ target: "letter", id: "unknown" }),
    () => data.classify({ ids: [], decision: "normal" }),
  ])
    await assert.rejects(action());
  await assert.rejects(data.recovery.refresh());
  assert.equal(values.get(storageKey), bad);
  const normal = initialState();
  values.set(storageKey, JSON.stringify(normal));
  await data.recovery.refresh();
  assert.equal(data.recovery.getError(), "");
  assert.deepEqual(data.getSnapshot(), normal);
  values.set(storageKey, bad);
  await assert.rejects(data.recovery.refresh());
  values.set("ongi.prototype.reply-drafts", "synthetic draft");
  await data.demo.reset();
  assert.equal(data.recovery.getError(), "");
  assert.equal(values.get("ongi.prototype.reply-drafts"), "synthetic draft");
});

test("React UI and the public service contract cannot import repository commands or Mock adapter implementations", () => {
  const root = resolve("apps/dashboard/src");
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(resolve(dir, e.name)) : [resolve(dir, e.name)],
    );
  const files = walk(root).filter(
    (f) =>
      f.endsWith(".tsx") ||
      f.endsWith("useIntake.ts") ||
      (f.endsWith("service.ts") &&
        !f.endsWith("mock-service.ts") &&
        !f.endsWith("data-service.ts") &&
        !f.endsWith("mock-processing-service.ts")),
  );
  const errors: string[] = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const ast = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    function visit(node: ts.Node) {
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const target = node.moduleSpecifier.text;
        if (
          /\/(repository|data-service|mock-processing-service)$/.test(target) ||
          (/\/mock-service$/.test(target) &&
            !file.endsWith("PrototypeContext.tsx"))
        )
          errors.push(file + ": private adapter import " + target);
        if (
          node.importClause?.namedBindings &&
          ts.isNamedImports(node.importClause.namedBindings) &&
          node.importClause.namedBindings.elements.some(
            (e) => (e.propertyName ?? e.name).text === "Command",
          )
        )
          errors.push(file + ": private Command import");
      }
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "execute"
      )
        errors.push(file + ": private execute call");
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  assert.deepEqual(errors, []);
});
