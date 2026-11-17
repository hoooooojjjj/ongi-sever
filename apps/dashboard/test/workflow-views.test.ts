import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  samplePage,
  demoPostmen,
  revisionOptions,
} from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  letterNavigation,
  inMailbox,
  letterMetrics,
  mailboxes,
  selectMailbox,
} from "../src/features/incoming-letters/mailboxes";
import {
  inReplyMailbox,
  replyMailboxCounts,
  selectReplies,
  feedbackDecisions,
  replyMetrics,
  replyMailboxes,
} from "../src/features/reply-review/mailboxes";
import type { DemoState } from "../src/features/prototype/model";

function submitted() {
  let s = initialState();
  const l = s.letters.find((l) => l.status === "available")!;
  const classification = structuredClone({
    decision: l.decision,
    history: l.history,
  });
  s = applyCommand(
    s,
    { type: "claim", id: l.id, postmanId: demoPostmen[0] },
    1000,
  );
  s = applyCommand(
    s,
    {
      type: "submitReply",
      id: l.id,
      postmanId: demoPostmen[0],
      pages: [samplePage(0, true)],
      guidelines: true,
    },
    1000,
  );
  const r = s.replies.find((r) => r.letterId === l.id)!;
  return { s, lid: l.id, rid: r.id, classification };
}
function settle(s: DemoState, id: string) {
  const p = s.replies.find((r) => r.id === id)!.processing;
  return applyCommand(s, {
    type: "processingTick",
    target: "reply",
    id,
    jobId: p.id,
    inputVersion: p.inputVersion,
    at: p.aiFinishedAt + 1,
  });
}
test("staff menus split four incoming-letter views and four submitted-reply views without creating replies from letters", () => {
  const before = initialState();
  const after = applyCommand(
    before,
    {
      type: "uploadBatch",
      input: {
        region: "서울",
        volunteer: "합성 봉사자",
        collectedAt: before.now,
        letters: [{ id: "split-demo", pages: [samplePage()] }],
      },
    },
    1000,
  );
  assert.deepEqual(
    letterNavigation.map((m) => m.id),
    ["all", "review", "held", "reply"],
  );
  assert.deepEqual(
    replyMailboxes.map((m) => m.id),
    ["intake", "review", "feedback", "records"],
  );
  assert.equal(
    selectMailbox(after.letters, "all").length,
    before.letters.length + 1,
  );
  assert.equal(
    selectReplies(after.replies, "intake").length,
    before.replies.length,
  );
  assert.deepEqual(after.replies, before.replies);
});
test("submitted replies appear immediately in intake; review includes finished analysis or direct review, never pending technical work alone", () => {
  let { s, rid } = submitted();
  let r = s.replies.find((r) => r.id === rid)!;
  assert.equal(inReplyMailbox(r, "intake"), true);
  assert.equal(inReplyMailbox(r, "review"), false);
  assert.equal(r.processing.ocrStatus, "pending");
  for (const time of [
    r.processing.ocrStartedAt,
    r.processing.ocrFinishedAt,
    r.processing.aiStartedAt,
  ]) {
    s = applyCommand(s, {
      type: "processingTick",
      target: "reply",
      id: rid,
      jobId: r.processing.id,
      inputVersion: r.version,
      at: time,
    });
    assert.equal(
      inReplyMailbox(
        s.replies.find((r) => r.id === rid)!,
        "review",
      ),
      false,
    );
  }
  s = settle(s, rid);
  r = s.replies.find((r) => r.id === rid)!;
  assert.equal(inReplyMailbox(r, "review"), true);
  assert.equal(inReplyMailbox(r, "records"), false);
  for (const key of ["unreadable", "failed"] as const) {
    const direct = structuredClone(r);
    direct.processing.ocrStatus = key;
    direct.processing.aiStatus = "skipped";
    assert.equal(inReplyMailbox(direct, "review"), true);
  }
});
test("feedback survives resubmission and staff pass while source-letter classification history stays intact", () => {
  const setup = submitted();
  let s = settle(setup.s, setup.rid);
  let r = s.replies.find((r) => r.id === setup.rid)!;
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    decision: "revision",
    memo: "시연 검수",
    message: "합성 수정 요청",
    issues: [revisionOptions[0]],
    evaluation: [],
    versions: { [r.id]: r.version },
  });
  r = s.replies.find((x) => x.id === setup.rid)!;
  assert.equal(
    inReplyMailbox(
      s.replies.find((x) => x.id === setup.rid)!,
      "feedback",
    ),
    true,
  );
  s = applyCommand(
    s,
    {
      type: "submitReply",
      id: setup.lid,
      postmanId: demoPostmen[0],
      pages: [samplePage(1, true)],
      guidelines: true,
    },
    20000,
  );
  r = s.replies.find((x) => x.id === setup.rid)!;
  assert.equal(r.version, 2);
  assert.equal(inReplyMailbox(r, "feedback"), true);
  assert.equal(inReplyMailbox(r, "review"), false);
  assert.equal(feedbackDecisions(r)[0].message, "합성 수정 요청");
  s = settle(s, r.id);
  r = s.replies.find((x) => x.id === setup.rid)!;
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    decision: "pass",
    memo: "직원 확인",
    message: "",
    issues: [],
    evaluation: [],
    versions: { [r.id]: r.version },
  });
  r = s.replies.find((x) => x.id === setup.rid)!;
  assert.equal(inReplyMailbox(r, "records"), true);
  assert.equal(inReplyMailbox(r, "feedback"), true);
  assert.equal(inReplyMailbox(r, "review"), false);
  const l = s.letters.find((l) => l.id === setup.lid)!;
  assert.equal(l.decision, setup.classification.decision);
  assert.deepEqual(
    l.history.slice(0, setup.classification.history.length),
    setup.classification.history,
  );
  assert.equal(
    inMailbox(l, "reply"),
    true,
    "delivery view tracks the source letter after reply review too",
  );
  assert.equal(
    inMailbox(l, "records"),
    false,
    "reply decisions are not original-letter classification records",
  );
});
test("reply selectors combine search/status/OCR/AI/result/sort without mutation; each page has at most four metrics", () => {
  const s = initialState();
  const before = structuredClone(s);
  const r = s.replies.find(
    (r) => r.status === "review" && r.recommendation === "pass",
  )!;
  assert.deepEqual(
    selectReplies(s.replies, "review", {
      search: r.id.toLowerCase(),
      status: "ready",
      recommendation: "pass",
      ocr: "completed",
      ai: "completed",
    }).map((x) => x.id),
    [r.id],
  );
  assert.ok(
    selectReplies(s.replies, "review", { status: "direct" }).some(
      (r) => r.recommendation === "unreadable",
    ),
  );
  assert.equal(selectReplies(s.replies, "records").length, 0);
  assert.equal(
    selectReplies(s.replies, "intake", { search: "no such synthetic reply" })
      .length,
    0,
  );
  const times = [structuredClone(r), structuredClone(r)];
  times[0].id = "older";
  times[1].id = "newer";
  times[0].submittedAt = "2026-11-01T00:00:00Z";
  times[1].submittedAt = "2026-11-02T00:00:00Z";
  assert.equal(
    selectReplies(times, "intake", { sort: "recent" })[0].id,
    "newer",
  );
  assert.equal(
    selectReplies(times, "intake", { sort: "oldest" })[0].id,
    "older",
  );
  assert.equal(replyMailboxCounts(s.replies).intake, s.replies.length);
  assert.equal(
    replyMetrics(s.replies, "feedback").find(
      (m) => m.label === "수정 요청 기록",
    )!.unit,
    "건",
  );
  for (const box of replyMailboxes)
    assert.ok(replyMetrics(s.replies, box.id).length <= 4);
  for (const box of mailboxes)
    assert.ok(letterMetrics(s.letters, box.id, s.now).length <= 4);
  assert.deepEqual(s, before);
});
