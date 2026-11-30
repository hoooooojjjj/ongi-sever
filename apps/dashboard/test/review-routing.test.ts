import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  sampleLetter,
  sampleReply,
  samplePage,
  demoPostmen,
} from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";
import {
  canQuickLetter,
  canQuickReply,
  letterReviewReady,
  replyReviewReady,
  reviewStamp,
} from "../src/features/prototype/review-routing";
import { inMailbox } from "../src/features/incoming-letters/mailboxes";
import { inReplyMailbox } from "../src/features/reply-review/mailboxes";
import type { Letter, Reply, Command } from "../src/features/prototype/model";

function incoming() {
  const s = initialState();
  const a = sampleLetter(0, s.folders[0].id, s.now, "서울"),
    b = sampleLetter(4, s.folders[0].id, s.now, "서울");
  s.letters.push(a, b);
  return { s, a, b };
}
function replies() {
  const { s, a, b } = incoming();
  for (const l of [a, b]) {
    l.status = "review";
    l.decision = "normal";
    l.postmanId = demoPostmen[0];
  }
  const aReply = sampleReply(a.id, demoPostmen[0], s.now),
    bReply = sampleReply(b.id, demoPostmen[0], s.now);
  s.replies.push(aReply, bReply);
  return { s, a: aReply, b: bReply };
}
const proof = (item: Letter | Reply) => ({
  stamp: reviewStamp(item),
  confirmed: true,
});
function quickClassify(items: Letter[]): Command {
  return {
    type: "classify",
    ids: items.map((l) => l.id),
    decision: "normal",
    quickReview: Object.fromEntries(items.map((l) => [l.id, proof(l)])),
  };
}
function quickPass(items: Reply[]): Extract<Command, { type: "review" }> {
  return {
    type: "review",
    ids: items.map((r) => r.id),
    decision: "pass",
    issues: [],
    message: "",
    memo: "직원 확인",
    evaluation: [],
    versions: Object.fromEntries(items.map((r) => [r.id, r.version])),
    quickReview: Object.fromEntries(items.map((r) => [r.id, proof(r)])),
  };
}

test("letter quick eligibility requires complete readable normal recommendation, evidence and no risk; confidence never overrides conditions", () => {
  const { a } = incoming();
  assert.ok(canQuickLetter(a));
  assert.equal(a.analysis.confidence, null);
  const changes: ((l: Letter) => void)[] = [
    (l) => {
      l.analysis.kind = "risk";
    },
    (l) => {
      l.analysis.riskSignals = ["가상 신호"];
    },
    (l) => {
      l.riskSignal = "모르겠음";
    },
    (l) => {
      l.processing.ocrStatus = "unreadable";
    },
    (l) => {
      l.processing.aiStatus = "failed";
    },
    (l) => {
      l.processing.aiStatus = "processing";
    },
    (l) => {
      l.status = "held";
    },
    (l) => {
      l.decision = "risk";
    },
    (l) => {
      l.text = " ";
    },
    (l) => {
      l.analysis.evidence = [];
    },
    (l) => {
      l.analysis.necessity = "unknown";
    },
    (l) => {
      l.processing.error = "error";
    },
    (l) => {
      l.pages = [];
    },
  ];
  for (const change of changes) {
    const l = structuredClone(a);
    change(l);
    l.analysis.confidence = 99;
    assert.equal(canQuickLetter(l), false);
  }
  const copy = structuredClone(a);
  copy.analysis.confidence = 0;
  assert.ok(canQuickLetter(copy), "no made-up numeric safety threshold");
});
test("reply quick eligibility excludes unmet guidelines, rewrite, unreadable, failed, unknown references and stale versions; staff evaluation is not AI output", () => {
  const { a } = replies();
  assert.ok(canQuickReply(a));
  a.evaluation = [false, false, false, false];
  assert.ok(canQuickReply(a), "manual evaluation is a separate staff field");
  const changes: ((r: Reply) => void)[] = [
    (r) => {
      r.issues = ["미충족"];
    },
    (r) => {
      r.recommendation = "rewrite";
    },
    (r) => {
      r.recommendation = "unreadable";
    },
    (r) => {
      r.processing.ocrStatus = "failed";
    },
    (r) => {
      r.processing.aiStatus = "processing";
    },
    (r) => {
      r.text = "";
    },
    (r) => {
      r.rag = "";
      r.evidence = [];
    },
    (r) => {
      r.version++;
    },
    (r) => {
      r.status = "shipping";
    },
  ];
  for (const change of changes) {
    const r = structuredClone(a);
    change(r);
    r.confidence = 99;
    assert.equal(canQuickReply(r), false);
  }
});
test("technical progress stays in intake; failed and unreadable results enter detailed staff review, with held letters excluded", () => {
  const { a } = incoming();
  a.processing.ocrStatus = "processing";
  a.processing.aiStatus = "pending";
  assert.equal(letterReviewReady(a), false);
  for (const status of ["failed", "unreadable"] as const) {
    a.processing.ocrStatus = status;
    assert.ok(letterReviewReady(a));
    assert.ok(inMailbox(a, "review"));
    assert.ok(!canQuickLetter(a));
  }
  a.status = "held";
  assert.equal(letterReviewReady(a), false);
  const { a: r } = replies();
  r.processing.aiStatus = "failed";
  assert.ok(replyReviewReady(r));
  assert.ok(inReplyMailbox(r, "review"));
  assert.ok(!canQuickReply(r));
});
test("only explicitly confirmed eligible letters can be batch-classified; risk, held, unreadable and missing confirmations reject atomically", () => {
  const { s, a, b } = incoming();
  const before = structuredClone(s);
  assert.throws(
    () =>
      applyCommand(s, {
        type: "classify",
        ids: [a.id, b.id],
        decision: "normal",
      }),
    /직접 확인/,
  );
  const command = quickClassify([a, b]);
  const next = applyCommand(s, command);
  assert.ok(
    next.letters
      .filter((l) => [a.id, b.id].includes(l.id))
      .every((l) => l.decision === "normal" && l.status === "available"),
  );
  assert.deepEqual(s, before);
  for (const change of [
    (l: Letter) => {
      l.analysis.kind = "risk";
    },
    (l: Letter) => {
      l.status = "held";
    },
    (l: Letter) => {
      l.processing.ocrStatus = "unreadable";
    },
  ]) {
    const bad = structuredClone(s);
    change(bad.letters.find((l) => l.id === b.id)!);
    assert.throws(() => applyCommand(bad, command), /빠른 확인/);
    assert.equal(bad.letters.find((l) => l.id === a.id)!.status, "pending");
  }
  if (command.type === "classify") command.quickReview![a.id].confirmed = false;
  assert.throws(() => applyCommand(s, command), /직접 확인/);
});
test("new analysis, retry, staff risk edits or preference invalidate previously viewed letter results", () => {
  const { s, a } = incoming();
  const command = quickClassify([a]);
  for (const change of [
    (l: Letter) => {
      l.processing.id = "new-job";
    },
    (l: Letter) => {
      l.processing.updatedAt++;
    },
    (l: Letter) => {
      l.category = "건강";
    },
    (l: Letter) => {
      l.analysis.evidence = ["새 근거"];
    },
    (l: Letter) => {
      l.riskSignal = "있음";
    },
  ]) {
    const changed = structuredClone(s);
    change(changed.letters.find((l) => l.id === a.id)!);
    assert.throws(() => applyCommand(changed, command), /확인/);
  }
});
test("reply batch pass requires exact reviewed versions and reports only shipping, never dispatch; mixed invalid input never partially passes", () => {
  const { s, a, b } = replies();
  const command = quickPass([a, b]);
  assert.throws(
    () => applyCommand(s, { ...command, quickReview: undefined }),
    /직접 확인/,
  );
  const next = applyCommand(s, command);
  for (const r of next.replies.filter((r) => [a.id, b.id].includes(r.id))) {
    assert.equal(r.status, "shipping");
    assert.equal(r.approvedVersion, r.version);
  }
  for (const change of [
    (r: Reply) => {
      r.issues = ["미충족"];
    },
    (r: Reply) => {
      r.version++;
    },
    (r: Reply) => {
      r.processing.id = "retry";
    },
    (r: Reply) => {
      r.recommendation = "rewrite";
    },
  ]) {
    const changed = structuredClone(s);
    change(changed.replies.find((r) => r.id === b.id)!);
    assert.throws(() => applyCommand(changed, command), /확인|버전/);
    assert.equal(changed.replies.find((r) => r.id === a.id)!.status, "review");
  }
});
test("staff detailed preference persists by the same ID, keeps audit history, and survives late mock analysis without changing business status", async () => {
  const { s, a } = incoming();
  a.processing.ocrStatus = "processing";
  a.processing.aiStatus = "pending";
  const values = new Map([[storageKey, JSON.stringify(s)]]);
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, v);
    },
  };
  const repo = createMockRepository(storage);
  await repo.execute({
    type: "requestDetailedReview",
    target: "letter",
    id: a.id,
    reason: "가상 추가 확인",
  });
  const first = repo.getSnapshot().letters.find((l) => l.id === a.id)!;
  const history = first.history.length;
  assert.equal(first.status, "pending");
  assert.ok(letterReviewReady(first));
  await repo.execute({
    type: "requestDetailedReview",
    target: "letter",
    id: a.id,
  });
  assert.equal(
    repo.getSnapshot().letters.find((l) => l.id === a.id)!.history.length,
    history,
  );
  const job = first.processing;
  await repo.execute({
    type: "processingTick",
    target: "letter",
    id: a.id,
    jobId: job.id,
    inputVersion: job.inputVersion,
    at: job.aiFinishedAt + 1,
  });
  const reloaded = createMockRepository(storage)
    .getSnapshot()
    .letters.find((l) => l.id === a.id)!;
  assert.equal(reloaded.reviewPreference!.reason, "가상 추가 확인");
  assert.ok(!canQuickLetter(reloaded));
  assert.equal(reloaded.id, a.id);
  assert.equal(reloaded.status, "pending");
  assert.throws(
    () => applyCommand(repo.getSnapshot(), quickClassify([reloaded])),
    /빠른 확인/,
  );
});
test("reply detailed preference and feedback survive revision/resubmission, while staff still decides in detail", () => {
  const { s, a } = replies();
  let next = applyCommand(s, {
    type: "requestDetailedReview",
    target: "reply",
    id: a.id,
  });
  const r = next.replies.find((r) => r.id === a.id)!;
  assert.ok(!canQuickReply(r));
  next = applyCommand(next, {
    ...quickPass([a]),
    decision: "revision",
    quickReview: undefined,
    issues: ["상담 안내 QR 미동봉"],
    message: "상담 안내 QR을 동봉해 주세요.",
  });
  next = applyCommand(next, {
    type: "submitReply",
    id: a.letterId,
    postmanId: a.postmanId,
    pages: [samplePage(1, true)],
    guidelines: true,
  });
  const revised = next.replies.find((r) => r.id === a.id)!;
  assert.ok(revised.reviewPreference);
  assert.ok(revised.previousVersions[0].reviewPreference);
  assert.equal(revised.letterId, a.letterId);
  assert.equal(revised.status, "review");
  assert.ok(!canQuickReply(revised));
});
