import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  samplePage,
  demoPostmen,
} from "../src/features/prototype/fixtures";
import { applyCommand } from "../src/features/prototype/transitions";
import {
  createMockRepository,
  storageKey,
} from "../src/features/prototype/repository";
import {
  availableLetters,
  canReadAssignedLetter,
} from "../src/features/prototype/model";
import { migrateDemoState } from "../src/features/prototype/migrations";
import type { Command, DemoState } from "../src/features/prototype/model";
import { processingActive } from "../src/features/prototype/processing-model";
function settle(
  s: DemoState,
  target: "letter" | "reply" = "letter",
): DemoState {
  for (const entity of target === "letter" ? s.letters : s.replies)
    if (processingActive(entity.processing)) {
      const p = entity.processing;
      s = applyCommand(s, {
        type: "processingTick",
        target,
        id: entity.id,
        jobId: p.id,
        inputVersion: p.inputVersion,
        at: p.aiFinishedAt + 1,
      });
    }
  return s;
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
test("five uploaded letters keep page groups and become a shared folder; duplicate sample imports fail atomically", () => {
  let s = initialState();
  const count = s.letters.length;
  const page = samplePage();
  s = applyCommand(s, {
    type: "uploadBatch",
    input: {
      region: "대구",
      collectedAt: s.now,
      volunteer: "시연 봉사자",
      letters: Array.from({ length: 5 }, (_, i) => ({
        id: String(i),
        pages: i === 0 ? [page, samplePage(1)] : [samplePage(i)],
      })),
    },
  });
  assert.equal(s.letters.length, count + 5);
  const folder = s.folders[0];
  assert.equal(s.letters.filter((l) => l.folderId === folder.id).length, 5);
  assert.equal(s.letters[count].pages.length, 2);
  s = applyCommand(s, { type: "importLetters" });
  assert.throws(() => applyCommand(s, { type: "importLetters" }), /이미/);
});
test("full upload, staff classification, exclusive selection, reply submission, revision, resubmission and pass", () => {
  let s = settle(applyCommand(initialState(), { type: "importLetters" }));
  const l = s.letters.find(
    (l) => l.folderId === "F-NEW-SAMPLE" && l.analysis.kind === "normal",
  )!;
  const run = (c: Command) => {
    s = applyCommand(s, c);
  };
  run({ type: "classify", ids: [l.id], decision: "normal", memo: "시연 확정" });
  assert.ok(availableLetters(s, demoPostmen[0]).some((x) => x.id === l.id));
  run({ type: "claim", id: l.id, postmanId: demoPostmen[0] });
  assert.equal(s.letters.find((x) => x.id === l.id)!.status, "claimed");
  assert.equal(
    canReadAssignedLetter(
      s.letters.find((x) => x.id === l.id)!,
      demoPostmen[0],
    ),
    true,
  );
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
        postmanId: demoPostmen[1],
        pages: [samplePage()],
        guidelines: true,
      }),
    /제출/,
  );
  assert.equal(s.letters.find((x) => x.id === l.id)!.selectedAt, s.now);
  assert.equal(
    canReadAssignedLetter(
      s.letters.find((x) => x.id === l.id)!,
      demoPostmen[0],
    ),
    true,
  );
  run({
    type: "submitReply",
    id: l.id,
    postmanId: demoPostmen[0],
    pages: [samplePage(0, true), samplePage(1, true)],
    guidelines: true,
  });
  const r = s.replies.at(-1)!;
  s = settle(s, "reply");
  assert.equal(r.letterId, l.id);
  assert.equal(r.pages.length, 2);
  run({
    type: "review",
    ids: [r.id],
    decision: "revision",
    memo: "메모",
    issues: ["QR"],
    message: "QR 확인 부탁해요.",
    evaluation: [],
    versions: { [r.id]: 1 },
  });
  assert.equal(s.letters.find((x) => x.id === l.id)!.postmanId, demoPostmen[0]);
  assert.equal(s.letters.find((x) => x.id === l.id)!.status, "revision");
  run({
    type: "submitReply",
    id: l.id,
    postmanId: demoPostmen[0],
    pages: [samplePage(0, true)],
    guidelines: true,
  });
  assert.equal(s.replies.find((x) => x.id === r.id)!.version, 2);
  s = settle(s, "reply");
  const revised = s.replies.find((x) => x.id === r.id)!;
  assert.deepEqual(revised.previousVersions[0].pages, r.pages);
  assert.equal(revised.approvedVersion, undefined);
  assert.throws(
    () =>
      applyCommand(s, {
        type: "review",
        ids: [r.id],
        decision: "pass",
        memo: "",
        issues: [],
        message: "",
        evaluation: [],
        versions: { [r.id]: 1 },
      }),
    /버전이 변경/,
  );
  run({
    type: "review",
    ids: [r.id],
    decision: "pass",
    memo: "직접 확인",
    issues: [],
    message: "",
    evaluation: [],
    versions: { [r.id]: 2 },
  });
  assert.equal(s.letters.find((x) => x.id === l.id)!.status, "shipping");
  assert.equal(s.replies.find((x) => x.id === r.id)!.approvedVersion, 2);
  assert.equal(s.replies.find((x) => x.id === r.id)!.history.length, 3);
});
test("rejection releases the letter to another postman and preserves the rejected reply", () => {
  let s = initialState();
  const r = s.replies.find(
    (r) => r.status === "review" && r.recommendation === "rewrite",
  )!;
  s = applyCommand(s, {
    type: "review",
    ids: [r.id],
    decision: "reject",
    memo: "시연",
    issues: [],
    message: "",
    evaluation: [],
    versions: { [r.id]: r.version },
  });
  assert.equal(s.replies.find((x) => x.id === r.id)!.status, "rejected");
  assert.ok(!availableLetters(s, r.postmanId).some((l) => l.id === r.letterId));
  assert.ok(
    availableLetters(s, demoPostmen[1]).some((l) => l.id === r.letterId),
  );
  s = applyCommand(s, {
    type: "claim",
    id: r.letterId,
    postmanId: demoPostmen[1],
  });
  assert.equal(
    s.letters.find((l) => l.id === r.letterId)!.postmanId,
    demoPostmen[1],
  );
});
test("time advancement never classifies, discards or publishes any unreviewed letter", () => {
  let s = applyCommand(initialState(), { type: "importLetters" });
  const letters = s.letters.filter((l) => l.folderId === "F-NEW-SAMPLE");
  s = applyCommand(s, {
    type: "classify",
    ids: [letters[4].id],
    decision: "hold",
    holdReason: "직원 직접 확인 필요",
  });
  s = applyCommand(s, { type: "advanceTime", days: 7 });
  assert.equal(
    s.letters.find((l) => l.id === letters[0].id)!.status,
    "pending",
  );
  assert.equal(
    s.letters.find((l) => l.id === letters[1].id)!.status,
    "pending",
  );
  assert.equal(
    s.letters.find((l) => l.id === letters[2].id)!.status,
    "pending",
  );
  assert.equal(
    s.letters.find((l) => l.id === letters[3].id)!.status,
    "pending",
  );
  assert.equal(s.letters.find((l) => l.id === letters[4].id)!.status, "held");
});
test("unreadable letters require manual review and unnecessary recommendations remain pending until staff decides", () => {
  const s = initialState();
  const l = s.letters.find(
    (l) => l.analysis.kind === "unreadable" && l.status === "pending",
  )!;
  assert.throws(
    () =>
      applyCommand(s, { type: "classify", ids: [l.id], decision: "normal" }),
    /사본 직접 확인/,
  );
  assert.throws(
    () =>
      applyCommand(s, {
        type: "classify",
        ids: [l.id],
        decision: "normal",
        category: "가족",
        riskSignal: "모르겠음",
        manualReview: true,
      }),
    /불명확/,
  );
  const next = applyCommand(s, {
    type: "classify",
    ids: [l.id],
    decision: "risk",
    category: "가족",
    riskSignal: "있음",
    manualReview: true,
  });
  assert.equal(next.letters.find((x) => x.id === l.id)!.status, "meeting");
  const unnecessary = s.letters.find((l) => l.analysis.kind === "unnecessary")!;
  assert.equal(unnecessary.status, "pending");
  const decided = applyCommand(s, {
    type: "classify",
    ids: [unnecessary.id],
    decision: "discard",
    memo: "직원 직접 확인",
  });
  const discarded = decided.letters.find((l) => l.id === unnecessary.id)!;
  assert.equal(discarded.status, "discarded");
  assert.deepEqual(discarded.pages, unnecessary.pages);
  assert.throws(
    () =>
      applyCommand(decided, {
        type: "classify",
        ids: [discarded.id],
        decision: "normal",
      }),
    /검토 대기/,
  );
});
test("counselor and external meeting outcomes permit replies, including historical resolved outcomes", () => {
  for (const scenario of ["new", "legacy", "external", "external-legacy"]) {
    let s = initialState();
    const id = s.letters.find((l) => l.status === "meeting")!.id;
    s = applyCommand(s, { type: "startMeeting" });
    s = applyCommand(s, {
      type: "saveMeeting",
      letterId: id,
      decision: {
        action: scenario.startsWith("external")
          ? "외부 기관 연계"
          : "전문 상담가 답장",
        assignee: "합성 상담가",
        memo: "답장 진행",
        reason: "",
        todo: "",
      },
    });
    s = applyCommand(s, { type: "finishMeeting" });
    const letter = s.letters.find((l) => l.id === id)!;
    assert.equal(letter.status, "available");
    assert.equal(letter.decision, "risk");
    if (scenario.endsWith("legacy")) letter.status = "resolved";
    assert.equal(
      availableLetters(s, demoPostmen[0]).some((l) => l.id === id),
      false,
    );
    assert.ok(availableLetters(s, demoPostmen[3]).some((l) => l.id === id));
    const deferred = structuredClone(s);
    deferred.letters.find((l) => l.id === id)!.status = "resolved";
    deferred.meetings.at(-1)!.decisions[id].action = "재논의";
    assert.equal(
      availableLetters(deferred, demoPostmen[3]).some((l) => l.id === id),
      false,
    );
    assert.throws(() =>
      applyCommand(deferred, { type: "claim", id, postmanId: demoPostmen[3] }),
    );
    s = applyCommand(s, { type: "claim", id, postmanId: demoPostmen[3] });
    assert.ok(
      canReadAssignedLetter(
        s.letters.find((l) => l.id === id)!,
        demoPostmen[3],
      ),
    );
    s = applyCommand(s, {
      type: "submitReply",
      id,
      postmanId: demoPostmen[3],
      pages: [samplePage(0, true)],
      guidelines: true,
    });
    assert.equal(s.letters.find((l) => l.id === id)!.status, "review");
  }
});

test("one-letter meeting decision is immediately final and re-discussion remains pending", () => {
  let state = initialState();
  const id = state.letters.find((letter) => letter.status === "meeting")!.id;
  const decision = {
    action: "재논의" as const,
    assignee: "시연 담당자",
    memo: "",
    reason: "추가 확인 필요",
    todo: "다음 회의에서 다시 검토",
  };
  state = applyCommand(state, {
    type: "recordMeeting",
    letterId: id,
    decision: { ...decision, reason: "", todo: "" },
  });
  assert.equal(state.meetings.at(-1)!.decisions[id].todo, "");
  assert.equal(state.letters.find((letter) => letter.id === id)!.round, 2);
  assert.equal(
    state.letters.find((letter) => letter.id === id)!.status,
    "meeting",
  );
  assert.equal(state.meetings.at(-1)!.finishedAt, state.now);
  state = applyCommand(state, {
    type: "recordMeeting",
    letterId: id,
    decision: {
      action: "일반 편지로 전환",
      assignee: "시연 담당자",
      memo: "",
      reason: "",
      todo: "",
    },
  });
  assert.equal(
    state.letters.find((letter) => letter.id === id)!.status,
    "available",
  );
  assert.equal(
    state.letters.find((letter) => letter.id === id)!.decision,
    "normal",
  );
  assert.equal(state.meetings.at(-1)!.rounds[id], 2);
  assert.throws(
    () =>
      applyCommand(state, { type: "recordMeeting", letterId: id, decision }),
    /안건/,
  );
});
test("meeting snapshot, deferred round and finalization are atomic; completed meetings cannot be edited", () => {
  let s = settle(applyCommand(initialState(), { type: "importLetters" }));
  const risk = s.letters.find(
    (l) => l.folderId === "F-NEW-SAMPLE" && l.analysis.kind === "risk",
  )!;
  s = applyCommand(s, { type: "classify", ids: [risk.id], decision: "risk" });
  s = applyCommand(s, { type: "startMeeting" });
  const m = s.meetings[0];
  const initial = s.letters.find((l) => l.id === m.letterIds[0])!;
  s = applyCommand(s, {
    type: "saveMeeting",
    letterId: initial.id,
    decision: {
      action: "재논의",
      assignee: "시연 직원",
      memo: "논의",
      reason: "정보 부족",
      todo: "다음 회의 확인",
    },
  });
  s = applyCommand(s, {
    type: "saveMeeting",
    letterId: risk.id,
    decision: {
      action: "일반 편지로 전환",
      assignee: "시연 직원",
      memo: "일반으로 확인",
      reason: "",
      todo: "",
    },
  });
  assert.equal(s.letters.find((l) => l.id === risk.id)!.status, "meeting");
  s = applyCommand(s, { type: "finishMeeting" });
  assert.equal(s.letters.find((l) => l.id === risk.id)!.status, "available");
  assert.equal(s.letters.find((l) => l.id === initial.id)!.round, 2);
  assert.throws(
    () =>
      applyCommand(s, {
        type: "saveMeeting",
        letterId: risk.id,
        decision: {
          action: "재논의",
          assignee: "시연",
          memo: "수정",
          reason: "정보 부족",
          todo: "확인",
        },
      }),
    /진행 중/,
  );
  s = applyCommand(s, { type: "startMeeting" });
  assert.deepEqual(s.meetings[1].letterIds, [initial.id]);
});
test("unreadable replies need manual evaluation; only pass recommendations allow bulk approval", () => {
  const s = initialState();
  const unreadable = s.replies.find((r) => r.recommendation === "unreadable")!;
  const pass = s.replies.find((r) => r.recommendation === "pass")!;
  const review: Command = {
    type: "review",
    ids: [unreadable.id],
    decision: "pass",
    memo: "",
    issues: [],
    message: "",
    evaluation: [],
    versions: { [unreadable.id]: unreadable.version },
    manualReview: true,
  };
  assert.throws(() => applyCommand(s, review), /직접 확인|직접 평가/);
  assert.throws(
    () => applyCommand(s, { ...review, ids: [unreadable.id, pass.id] }),
    /일괄|직접 확인/,
  );
  const next = applyCommand(s, {
    ...review,
    evaluation: [true, true, false, true],
  });
  assert.equal(
    next.replies.find((r) => r.id === unreadable.id)!.status,
    "shipping",
  );
  const analyzing = s.replies.find((r) => r.recommendation === "analyzing")!;
  assert.throws(
    () => applyCommand(s, { ...review, ids: [analyzing.id] }),
    /분석 완료/,
  );
});
test("repository reload preserves state, serializes races and refuses quota failures without partial state", async () => {
  const storage = memory();
  const repo = createMockRepository(storage);
  await repo.execute({ type: "importLetters" });
  const second = createMockRepository(storage);
  assert.deepEqual(second.getSnapshot(), repo.getSnapshot());
  const l = repo.getSnapshot().letters.find((l) => l.status === "available")!;
  const race = await Promise.allSettled([
    repo.execute({ type: "claim", id: l.id, postmanId: demoPostmen[0] }),
    repo.execute({ type: "claim", id: l.id, postmanId: demoPostmen[1] }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const failing = createMockRepository({
    getItem: storage.getItem,
    setItem: () => {
      throw new Error("quota");
    },
  });
  const before = failing.getSnapshot();
  await assert.rejects(
    () => failing.execute({ type: "advanceTime", days: 1 }),
    /반영하지/,
  );
  assert.equal(failing.getSnapshot(), before);
  await repo.execute({ type: "reset" });
  const saved = JSON.parse(storage.getItem(storageKey)!) as DemoState;
  assert.deepEqual(saved.imports, []);
  assert.equal(saved.folders.length, 1);
});
test("legacy demo migration preserves IDs, images and decisions while reopening automatic outcomes", () => {
  const legacy = JSON.parse(JSON.stringify(initialState()));
  legacy.version = 1;
  legacy.letters[0].analysis.confidence = 82;
  const unnecessary = legacy.letters.find(
    (l: { analysis: { kind: string } }) => l.analysis.kind === "unnecessary",
  );
  unnecessary.status = "auto_discarded";
  const published = legacy.letters.find(
    (l: { status: string }) => l.status === "available",
  );
  published.history.push({
    at: legacy.now,
    action: "7일 경과 · 모의 자동 등록",
    actor: "시연 시스템",
    note: "",
  });
  const current = migrateDemoState(legacy);
  assert.equal(current.version, 3);
  assert.equal(current.letters[0].analysis.confidence, null);
  assert.equal(current.letters[0].analysis.sampleConfidence, 82);
  assert.equal(current.letters.length, legacy.letters.length);
  assert.deepEqual(
    current.letters.map((l) => l.pages),
    legacy.letters.map((l: { pages: unknown }) => l.pages),
  );
  assert.equal(
    current.letters.find((l) => l.id === unnecessary.id)!.status,
    "pending",
  );
  assert.equal(
    current.letters.find((l) => l.id === published.id)!.status,
    "pending",
  );
  assert.equal(current.replies.length, legacy.replies.length);
  assert.deepEqual(current.meetings, legacy.meetings);
  const storage = memory();
  storage.setItem(storageKey, JSON.stringify(legacy));
  assert.deepEqual(createMockRepository(storage).getSnapshot(), current);
});
test("risk and reply necessity stay separate; completing mock analysis never approves or sends a reply", () => {
  const s = initialState();
  const risk = s.letters.find((l) => l.analysis.kind === "risk")!;
  risk.analysis.necessity = "unnecessary";
  const next = applyCommand(s, { type: "advanceTime", days: 30 });
  assert.equal(next.letters.find((l) => l.id === risk.id)!.status, "pending");
  const r = next.replies.find((r) => r.recommendation === "analyzing")!;
  const analyzed = applyCommand(next, {
    type: "processingTick",
    target: "reply",
    id: r.id,
    jobId: r.processing.id,
    inputVersion: r.version,
    at: r.processing.aiFinishedAt + 1,
  });
  assert.equal(analyzed.replies.find((x) => x.id === r.id)!.status, "review");
  assert.equal(
    analyzed.replies.find((x) => x.id === r.id)!.approvedVersion,
    undefined,
  );
  assert.equal(
    analyzed.letters.find((l) => l.id === r.letterId)!.status,
    "review",
  );
});
test("retired staff assignment commands cannot approve, decline or overwrite a postman's choice", () => {
  let s = initialState();
  const l = s.letters.find((l) => l.status === "available")!;
  s = applyCommand(s, { type: "claim", id: l.id, postmanId: demoPostmen[0] });
  assert.equal(
    canReadAssignedLetter(
      s.letters.find((x) => x.id === l.id)!,
      demoPostmen[0],
    ),
    true,
  );
  assert.throws(
    () =>
      applyCommand(s, {
        type: "assign",
        id: l.id,
        postmanId: demoPostmen[1],
        approve: true,
      }),
    /절차는 종료/,
  );
  assert.throws(
    () =>
      applyCommand(s, {
        type: "assign",
        id: l.id,
        postmanId: demoPostmen[0],
        approve: false,
      }),
    /절차는 종료/,
  );
  const released = s.letters.find((x) => x.id === l.id)!;
  assert.equal(released.status, "claimed");
  assert.equal(released.postmanId, demoPostmen[0]);
  assert.ok(released.history.some((h) => h.action === "우체부 선택"));
});

test("claimed letter tracks lastOpenedAt and auto-releases after 14 unopened days", () => {
  let s = initialState();
  const target = s.letters.find((l) => l.status === "available")!;
  s = applyCommand(s, {
    type: "claim",
    id: target.id,
    postmanId: demoPostmen[0],
  });
  let claimed = s.letters.find((l) => l.id === target.id)!;
  assert.equal(claimed.lastOpenedAt, s.now);

  // 14일 경과 시점에 열어봐도 selectedAt 기준이라 아직 claimed 유지(리마인드 구간)
  s = applyCommand(s, { type: "advanceTime", days: 14 });
  s = applyCommand(s, {
    type: "openLetter",
    id: target.id,
    postmanId: demoPostmen[0],
  });
  claimed = s.letters.find((l) => l.id === target.id)!;
  assert.equal(claimed.lastOpenedAt, s.now);
  assert.equal(claimed.status, "claimed");

  // selectedAt 기준 총 21일(3주)이 지나면 자동으로 available로 돌아가고 이전 우체부가 이력에 기록됨
  s = applyCommand(s, { type: "advanceTime", days: 7 });
  claimed = s.letters.find((l) => l.id === target.id)!;
  assert.equal(claimed.status, "available");
  assert.equal(claimed.postmanId, undefined);
  assert.equal(claimed.lastOpenedAt, undefined);
  assert.ok(
    claimed.history.some(
      (h) => h.action === "자동 포기" && h.note.includes(`[${demoPostmen[0]}]`),
    ),
  );
});

test("postman can hold at most 4 unwritten letters at a time, and submitting a reply frees a slot", () => {
  let s = initialState();
  s = applyCommand(s, {
    type: "uploadBatch",
    input: {
      region: "서울",
      collectedAt: s.now,
      volunteer: "시연 봉사자",
      letters: Array.from({ length: 5 }, (_, i) => ({
        id: `draft-${i}`,
        pages: [
          {
            id: `p-${i}`,
            name: `p-${i}.jpg`,
            src: "data:image/png;base64,AA==",
          },
        ],
      })),
    },
  });
  const pendingIds = s.letters
    .filter((l) => l.status === "pending")
    .map((l) => l.id);
  for (const id of pendingIds) {
    s = applyCommand(s, {
      type: "classify",
      ids: [id],
      decision: "normal",
      category: "진로 및 취업",
      keywords: ["진로 및 취업"],
      memo: "직접 확인",
      riskSignal: "위험 신호 없음",
      manualReview: true,
    });
  }
  const available = s.letters.filter((l) => l.status === "available");
  assert.ok(available.length >= 5);

  const freshPostman = "시연 우체부 다";
  // Claim 4 letters successfully
  for (let i = 0; i < 4; i++) {
    s = applyCommand(s, {
      type: "claim",
      id: available[i].id,
      postmanId: freshPostman,
    });
  }
  // 5th claim is blocked because 4 unwritten letters are already held
  assert.throws(
    () =>
      applyCommand(s, {
        type: "claim",
        id: available[4].id,
        postmanId: freshPostman,
      }),
    /가득 찼어요/,
  );

  // Submitting a reply on one moves it to 'review' (completed for postman), freeing a slot
  s = applyCommand(s, {
    type: "submitReply",
    id: available[0].id,
    postmanId: freshPostman,
    guidelines: true,
    pages: [
      { id: "rp-1", name: "reply.jpg", src: "data:image/png;base64,AA==" },
    ],
  });
  s = applyCommand(s, {
    type: "claim",
    id: available[4].id,
    postmanId: freshPostman,
  });
  assert.equal(
    s.letters.find((l) => l.id === available[4].id)?.status,
    "claimed",
  );
});
