import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  samplePage,
  demoPostmen,
} from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  availableLetters,
  pending,
  priority,
} from "../src/features/prototype/model";
import type { DemoState } from "../src/features/prototype/model";
import { migrateDemoState } from "../src/features/prototype/migrations";
import { inReplyMailbox } from "../src/features/reply-review/mailboxes";
import {
  inMailbox,
  mailboxes,
  mailboxCounts,
  selectMailbox,
  staffClassification,
  replyProgress,
} from "../src/features/incoming-letters/mailboxes";
const at = 100000;
function uploaded() {
  const before = initialState();
  const state = applyCommand(
    before,
    {
      type: "uploadBatch",
      input: {
        region: "부산",
        volunteer: "합성 봉사자",
        collectedAt: before.now,
        letters: Array.from({ length: 5 }, (_, i) => ({
          id: `draft-${i}`,
          pages: i === 0 ? [samplePage(), samplePage(1)] : [samplePage(i)],
        })),
      },
    },
    at,
  );
  return {
    state,
    batch: state.letters.filter((l) => l.folderId === state.folders[0].id),
  };
}
function tick(s: DemoState, id: string, time?: number) {
  const p = s.letters.find((l) => l.id === id)!.processing;
  return applyCommand(s, {
    type: "processingTick",
    target: "letter",
    id,
    jobId: p.id,
    inputVersion: p.inputVersion,
    at: time ?? p.aiFinishedAt + 1,
  });
}
test("five letters arrive immediately and completed, unreadable or failed results enter staff review without classification", () => {
  const { state, batch } = uploaded();
  let s = state;
  assert.equal(batch[0].pages.length, 2);
  for (const l of batch) {
    assert.equal(inMailbox(l, "all"), true);
    assert.equal(inMailbox(l, "processing"), true);
    assert.equal(inMailbox(l, "review"), false);
  }
  s = tick(s, batch[0].id, batch[0].processing.ocrStartedAt);
  assert.equal(
    s.letters.find((l) => l.id === batch[0].id)!.processing.ocrStatus,
    "processing",
  );
  for (const l of batch) s = tick(s, l.id);
  const result = batch.map((l) => s.letters.find((x) => x.id === l.id)!);
  assert.deepEqual(
    result.map((l) => inMailbox(l, "review")),
    [true, true, true, true, true],
  );
  assert.deepEqual(
    result.map((l) => inMailbox(l, "processing")),
    [false, false, false, false, false],
  );
  assert.ok(result.every((l) => !l.decision && !inMailbox(l, "reply")));
  for (const l of s.letters)
    assert.ok(
      mailboxes.filter((m) => m.id !== "all" && inMailbox(l, m.id)).length <= 1,
      "operational boxes are exclusive",
    );
  assert.equal(mailboxCounts(s.letters).all, state.letters.length);
});
test("explicit hold survives late OCR/AI, reload, and deadlines; final classification is forbidden until resume", () => {
  const { state, batch } = uploaded();
  const id = batch[0].id;
  assert.throws(
    () =>
      applyCommand(state, { type: "classify", ids: [id], decision: "hold" }),
    /보류 사유/,
  );
  let s = applyCommand(state, {
    type: "classify",
    ids: [id],
    decision: "hold",
    holdReason: "추가 확인",
    memo: "직원 메모",
    category: "가족",
  });
  const heldAt = s.letters.find((l) => l.id === id)!.heldAt;
  s = tick(s, id);
  s = applyCommand(s, { type: "advanceTime", days: 14 });
  s = migrateDemoState(JSON.parse(JSON.stringify(s)));
  const l = s.letters.find((l) => l.id === id)!;
  assert.equal(l.status, "held");
  assert.equal(l.processing.aiStatus, "completed");
  assert.equal(l.holdReason, "추가 확인");
  assert.equal(l.heldAt, heldAt);
  assert.equal(l.memo, "직원 메모");
  assert.equal(l.category, "가족");
  assert.equal(pending(l), false);
  assert.equal(priority(l), false);
  assert.equal(inMailbox(l, "held"), true);
  assert.equal(inMailbox(l, "processing"), false);
  assert.equal(inMailbox(l, "review"), false);
  assert.equal(inMailbox(l, "reply"), false);
  assert.ok(!availableLetters(s, demoPostmen[0]).some((x) => x.id === id));
  assert.throws(
    () => applyCommand(s, { type: "classify", ids: [id], decision: "normal" }),
    /검토 대기/,
  );
  assert.throws(
    () => applyCommand(s, { type: "claim", id, postmanId: demoPostmen[0] }),
    /선택/,
  );
  s = applyCommand(s, {
    type: "updateHeld",
    id,
    reason: "가족 확인 후 재검토",
    memo: "변경 메모",
  });
  assert.equal(s.letters.find((l) => l.id === id)!.heldAt, heldAt);
  s = applyCommand(s, { type: "resumeReview", id });
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === id)!,
      "review",
    ),
    true,
  );
  s = applyCommand(s, { type: "classify", ids: [id], decision: "normal" });
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === id)!,
      "reply",
    ),
    true,
  );
  assert.ok(availableLetters(s, demoPostmen[0]).some((x) => x.id === id));
  assert.ok(
    s.letters
      .find((l) => l.id === id)!
      .history.some((h) => h.action.includes("보류 해제")),
  );
  assert.equal(
    s.letters.find((l) => l.id === id)!.memo,
    "변경 메모",
    "final classification without a memo preserves saved staff notes",
  );
});
test("resume while analysis is active reopens manual review and late AI never overwrites the employee category", () => {
  const { state, batch } = uploaded();
  const id = batch[0].id;
  let s = applyCommand(state, {
    type: "classify",
    ids: [id],
    decision: "hold",
    holdReason: "직접 검토",
    category: "가족",
  });
  s = applyCommand(s, { type: "resumeReview", id });
  s = migrateDemoState(JSON.parse(JSON.stringify(s)));
  const l = s.letters.find((l) => l.id === id)!;
  assert.equal(inMailbox(l, "review"), true);
  assert.equal(inMailbox(l, "processing"), false);
  assert.throws(
    () => applyCommand(s, { type: "classify", ids: [id], decision: "normal" }),
    /직접 확인/,
  );
  s = tick(s, id);
  assert.equal(s.letters.find((l) => l.id === id)!.category, "가족");
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === id)!,
      "review",
    ),
    true,
  );
});
test("legacy holds preserve IDs/pages/history and recover known hold metadata without inventing timestamps", () => {
  const s = initialState();
  const l = s.letters[1];
  l.status = "held";
  l.memo = "이전 메모";
  l.history.push({
    at: s.now,
    action: "직원 분류: hold",
    actor: "시연 직원",
    note: "추가 정보 필요",
  });
  const unknown = s.letters[2];
  unknown.status = "held";
  unknown.memo = "";
  unknown.history = [];
  const result = migrateDemoState(s);
  assert.equal(result.letters[1].holdReason, "추가 정보 필요");
  assert.equal(result.letters[1].heldAt, s.now);
  assert.equal(result.letters[2].heldAt, undefined);
  assert.equal(result.letters[2].holdReason, undefined);
  assert.deepEqual(result.letters[1].pages, l.pages);
  assert.deepEqual(result.letters[1].history, l.history);
  assert.equal(result.letters[1].id, l.id);
});
test("reply progress and records use staff decisions and retain letter/reply links through reject, revision and completion", () => {
  let s = initialState();
  const r = s.replies.find((r) => r.recommendation === "pass")!;
  const id = r.letterId;
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === id)!,
      "reply",
    ),
    true,
  );
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    decision: "revision",
    memo: "",
    message: "시연 수정",
    issues: ["상담 안내 QR 포함"],
    evaluation: [],
    versions: { [r.id]: r.version },
  });
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === id)!,
      "reply",
    ),
    true,
  );
  assert.equal(s.letters.find((l) => l.id === id)!.postmanId, r.postmanId);
  s = applyCommand(s, {
    type: "submitReply",
    id,
    postmanId: r.postmanId,
    pages: [samplePage()],
    guidelines: true,
  });
  const latest = s.replies.find((x) => x.id === r.id)!;
  const p = latest.processing;
  s = applyCommand(s, {
    type: "processingTick",
    target: "reply",
    id: r.id,
    jobId: p.id,
    inputVersion: p.inputVersion,
    at: p.aiFinishedAt + 1,
  });
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    decision: "pass",
    memo: "최종 확인",
    message: "",
    issues: [],
    evaluation: [],
    versions: { [r.id]: latest.version },
  });
  const l = s.letters.find((l) => l.id === id)!;
  assert.equal(inMailbox(l, "records"), false);
  assert.equal(inMailbox(l, "reply"), true);
  assert.equal(
    inReplyMailbox(
      s.replies.find((x) => x.id === r.id)!,
      "records",
    ),
    true,
  );
  assert.equal(s.replies.find((x) => x.id === r.id)!.letterId, id);
  assert.match(replyProgress(l), /발송 대기/);
  const other = s.replies.find(
    (x) => x.status === "review" && x.processing.aiStatus === "completed",
  )!;
  s = applyCommand(s, {
    type: "review",
    ids: [other.id],
    decision: "reject",
    memo: "직원 반려",
    message: "",
    issues: [],
    evaluation: [true, true, true, true, true],
    versions: { [other.id]: other.version },
    manualReview: true,
  });
  assert.equal(
    inMailbox(
      s.letters.find((l) => l.id === other.letterId)!,
      "reply",
    ),
    true,
  );
  assert.equal(s.replies.find((x) => x.id === other.id)!.status, "rejected");
});
test("selectors combine folder/search/category/progress/ordering and never mutate shared data or expose AI-only available letters", () => {
  const s = initialState();
  const before = structuredClone(s);
  const expected = s.letters.filter(
    (l) => l.status === "available" && l.decision === "normal",
  );
  assert.equal(
    selectMailbox(s.letters, "reply", { progress: "available" }).length,
    expected.length,
  );
  const l = expected[0];
  assert.deepEqual(
    selectMailbox(s.letters, "all", {
      folderId: l.folderId,
      search: l.id,
      category: l.category,
      progress: l.status,
    }).map((x) => x.id),
    [l.id],
  );
  assert.equal(
    selectMailbox(s.letters, "all", { search: "no such synthetic letter" })
      .length,
    0,
  );
  assert.deepEqual(s, before);
  assert.ok(
    selectMailbox(s.letters, "all", { ocr: "unreadable" }).every(
      (l) => l.processing.ocrStatus === "unreadable",
    ),
  );
  assert.ok(
    selectMailbox(s.letters, "all", { ai: "completed" }).every(
      (l) => l.processing.aiStatus === "completed",
    ),
  );
  const malformed = structuredClone(l);
  delete malformed.decision;
  assert.equal(inMailbox(malformed, "reply"), false);
  assert.equal(
    availableLetters({ ...s, letters: [malformed] }, demoPostmen[0]).length,
    0,
  );
  assert.match(staffClassification(malformed), /대기/);
});
