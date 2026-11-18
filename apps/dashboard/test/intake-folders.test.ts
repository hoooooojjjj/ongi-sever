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
import { createPrototypeDataService } from "../src/features/prototype/data-service";
import { createMockProcessingService } from "../src/features/prototype/mock-processing-service";
import {
  selectIntakeFolders,
  summarizeFolder,
  intakeMetrics,
  calculateIntakeKPIs,
} from "../src/features/incoming-letters/folders";
import { formatFolderDisplayTitle } from "../src/features/incoming-letters/IntakeFoldersTable";
import {
  selectMailbox,
  inMailbox,
} from "../src/features/incoming-letters/mailboxes";
import type { DemoState } from "../src/features/prototype/model";
function input(
  region: string,
  volunteer: string,
  count: number,
  prefix: string,
) {
  return {
    region,
    volunteer,
    collectedAt: "2026-11-17T01:30:00.000Z",
    letters: Array.from({ length: count }, (_, i) => ({
      id: `${prefix}-${i}`,
      pages: [samplePage(i)],
    })),
  };
}
function uploaded() {
  let s = applyCommand(
    initialState(),
    { type: "uploadBatch", input: input("서울", "합성 봉사자 A", 5, "SEOUL") },
    1000,
  );
  const seoul = s.folders[0];
  s = applyCommand(
    s,
    { type: "uploadBatch", input: input("대구", "합성 봉사자 B", 3, "DAEGU") },
    1000,
  );
  return { s, seoul, daegu: s.folders[0] };
}
function settle(s: DemoState, id: string) {
  const p = s.letters.find((l) => l.id === id)!.processing;
  return applyCommand(s, {
    type: "processingTick",
    target: "letter",
    id,
    jobId: p.id,
    inputVersion: p.inputVersion,
    at: p.aiFinishedAt + 1,
  });
}

test("volunteer batches create independent folders by ID, including identical volunteer/region/time; repeated intake never creates data", async () => {
  const dataMap = new Map<string, string>();
  const storage = {
    getItem: (k: string) => dataMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      dataMap.set(k, v);
    },
  };
  const repo = createMockRepository(storage);
  const service = createPrototypeDataService(
    repo,
    createMockProcessingService(repo),
  );
  const a = input("서울", "합성 봉사자 A", 5, "SEOUL");
  const first = await service.uploadBatch(a);
  const second = await service.uploadBatch(
    input("대구", "합성 봉사자 B", 3, "DAEGU"),
  );
  const third = await service.uploadBatch(
    input("서울", "합성 봉사자 A", 2, "SEOUL-AGAIN"),
  );
  assert.equal(
    new Set([first.folder.id, second.folder.id, third.folder.id]).size,
    3,
  );
  assert.equal((await service.uploadBatch(a)).folder.id, first.folder.id);
  const snapshot = structuredClone(repo.getSnapshot());
  const fresh = await service.loadNewLetters();
  assert.deepEqual(
    new Set(fresh.folders.map((f) => f.id)),
    new Set([first.folder.id, second.folder.id, third.folder.id]),
  );
  await service.acknowledgeIntake(fresh.receipt);
  assert.equal((await service.loadNewLetters()).folders.length, 0);
  assert.deepEqual(repo.getSnapshot().folders, snapshot.folders);
  assert.deepEqual(repo.getSnapshot().letters, snapshot.letters);
  for (const [receipt, count] of [
    [first, 5],
    [second, 3],
    [third, 2],
  ] as const) {
    const summary = selectIntakeFolders(repo.getSnapshot(), "all").find(
      (x) => x.folder.id === receipt.folder.id,
    )!;
    assert.equal(summary.total, count);
    assert.equal(summary.isNew, false);
  }
  assert.equal(
    createMockRepository(storage).getSnapshot().letters.length,
    snapshot.letters.length,
  );
  assert.ok(dataMap.has(storageKey));
});

test("folder counts update per asynchronous letter while analysis never completes staff classification and hold survives", () => {
  let { s, seoul, daegu } = uploaded();
  assert.equal(summarizeFolder(seoul, s.letters, []).processing, 5);
  assert.equal(summarizeFolder(seoul, s.letters, []).review, 0);
  s = applyCommand(s, {
    type: "classify",
    ids: ["SEOUL-1"],
    decision: "hold",
    holdReason: "합성 확인 대기",
  });
  const otherBefore = summarizeFolder(daegu, s.letters, []);
  s = settle(s, "SEOUL-0");
  let summary = summarizeFolder(seoul, s.letters, []);
  assert.equal(summary.processing, 4);
  assert.equal(summary.review, 1);
  assert.equal(summary.classified, 0);
  assert.equal(summary.held, 1);
  for (let i = 1; i < 5; i++) s = settle(s, `SEOUL-${i}`);
  summary = summarizeFolder(seoul, s.letters, []);
  assert.equal(summary.processing, 0);
  assert.equal(summary.review, 4); // Normal + unreadable + failed OCR/AI all need staff review.
  assert.equal(summary.held, 1);
  assert.equal(summary.classified, 0);
  assert.deepEqual(summarizeFolder(daegu, s.letters, []), otherBefore);
  s = applyCommand(s, {
    type: "classify",
    ids: ["SEOUL-0"],
    decision: "normal",
  });
  assert.equal(summarizeFolder(seoul, s.letters, []).classified, 1);
  assert.equal(s.letters.find((l) => l.id === "SEOUL-1")!.status, "held");
});

test("folder search combines volunteer metadata and letter conditions without shrinking real folder counts", () => {
  let { s, seoul } = uploaded();
  assert.equal(
    selectIntakeFolders(s, "all", { search: "합성 봉사자 A" })[0].folder.id,
    seoul.id,
  );
  assert.equal(
    selectIntakeFolders(s, "all", { search: "SEOUL-3" })[0].total,
    5,
  );
  assert.equal(
    selectIntakeFolders(s, "all", { search: "SEOUL-3" })[0].matches,
    1,
  );
  s = applyCommand(s, {
    type: "classify",
    ids: ["SEOUL-0"],
    decision: "hold",
    holdReason: "확인",
  });
  const filtered = selectIntakeFolders(s, "all", {
    search: "합성 봉사자 A",
    classification: "held",
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].total, 5);
  assert.equal(filtered[0].held, 1);
  assert.equal(filtered[0].matches, 1);
  assert.equal(selectIntakeFolders(s, "all", { search: "no-match" }).length, 0);
  assert.equal(
    selectIntakeFolders(s, "all", { region: "대구", classification: "held" })
      .length,
    0,
  );
});

test("latest uploads are first with tied demo timestamps; deadline ordering uses unheld unclassified letters only", () => {
  const { s, seoul, daegu } = uploaded();
  assert.equal(selectIntakeFolders(s, "all")[0].folder.id, daegu.id);
  const oldest = s.folders.find((f) => f.id !== seoul.id && f.id !== daegu.id)!;
  for (const l of s.letters.filter((l) => l.folderId === oldest.id)) {
    l.status = "held";
    delete l.decision;
  }
  for (const l of s.letters.filter((l) => l.folderId === seoul.id))
    l.receivedAt = "2026-11-01T00:00:00.000Z";
  assert.equal(
    selectIntakeFolders(s, "all", { sort: "deadline" })[0].folder.id,
    seoul.id,
  );
  for (const l of s.letters.filter((l) => l.folderId === seoul.id)) {
    l.status = "available";
    l.decision = "normal";
  }
  assert.equal(summarizeFolder(seoul, s.letters, []).reviewDueAt, null);
  assert.equal(
    selectIntakeFolders(s, "all", { sort: "deadline" })[0].folder.id,
    daegu.id,
  );
});

test("folder details and bulk selection remain scoped while integrated review/hold/transfer share the original IDs", () => {
  let { s, seoul, daegu } = uploaded();
  for (let i = 0; i < 3; i++) s = settle(s, `DAEGU-${i}`);
  s = applyCommand(s, {
    type: "classify",
    ids: ["SEOUL-0"],
    decision: "hold",
    holdReason: "확인 대기",
  });
  const held = selectMailbox(s.letters, "held");
  assert.equal(held.find((l) => l.id === "SEOUL-0")!.folderId, seoul.id);
  const detail = selectMailbox(s.letters, "all", { folderId: daegu.id });
  assert.deepEqual(
    new Set(detail.map((l) => l.id)),
    new Set(["DAEGU-0", "DAEGU-1", "DAEGU-2"]),
  );
  const selected = selectMailbox(s.letters, "review", {
    folderId: daegu.id,
    search: "DAEGU-0",
  });
  s = applyCommand(s, {
    type: "classify",
    ids: selected.map((l) => l.id),
    decision: "normal",
  });
  const published = s.letters.find((l) => l.id === "DAEGU-0")!;
  assert.ok(inMailbox(published, "reply"));
  assert.equal(published.folderId, daegu.id);
  assert.equal(s.letters.find((l) => l.id === "SEOUL-0")!.status, "held");
  assert.ok(
    selectMailbox(s.letters, "all", { folderId: seoul.id }).some(
      (l) => l.id === "SEOUL-0",
    ),
  );
  s = applyCommand(s, {
    type: "claim",
    id: published.id,
    postmanId: demoPostmen[0],
  });
  assert.equal(s.letters.find((l) => l.id === published.id)!.status, "claimed");
});

test("empty legacy folders remain visible, totals are unfiltered and selectors never mutate shared data", () => {
  const { s } = uploaded();
  s.folders.unshift({ ...s.folders[0], id: "F-EMPTY" });
  const before = structuredClone(s);
  const summaries = selectIntakeFolders(s, "all");
  assert.equal(summaries[0].total, 0);
  assert.equal(summaries[0].isNew, true);
  const metrics = intakeMetrics(s);
  assert.equal(metrics.length, 4);
  assert.equal(metrics[0].value, s.folders.length);
  assert.equal(metrics[1].value, s.letters.length);
  selectIntakeFolders(s, "review", { search: "서울", sort: "deadline" });
  assert.deepEqual(s, before);
});

test("W-02 intake KPIs and folder summary calculate urgent, normal, discard counts and D-day deadline sort correctly", () => {
  let { s, seoul, daegu } = uploaded();
  // seoul 편지 0: risk (우선 검토)
  s.letters.find((l) => l.id === "SEOUL-0")!.analysis.kind = "risk";
  // seoul 편지 1: unreadable (우선 검토)
  s.letters.find((l) => l.id === "SEOUL-1")!.analysis.kind = "unreadable";
  // seoul 편지 2: normal
  s.letters.find((l) => l.id === "SEOUL-2")!.analysis.kind = "normal";
  // seoul 편지 3: unnecessary (자동 폐기)
  s.letters.find((l) => l.id === "SEOUL-3")!.analysis.kind = "unnecessary";
  s.letters.find((l) => l.id === "SEOUL-3")!.analysis.necessity = "unnecessary";
  // seoul 편지 4: normal
  s.letters.find((l) => l.id === "SEOUL-4")!.analysis.kind = "normal";

  const seoulSummary = summarizeFolder(seoul, s.letters, [], s.now);
  assert.equal(seoulSummary.urgentCount, 2);
  assert.equal(seoulSummary.normalCount, 2);
  assert.equal(seoulSummary.discardCount, 1);
  assert.equal(seoulSummary.isCompleted, false);
  assert.equal(seoulSummary.daysLeft, 7);

  // daegu의 모든 편지를 완료 상태(available, normal)로 변경
  for (const l of s.letters.filter((l) => l.folderId === daegu.id)) {
    l.status = "available";
    l.decision = "normal";
  }
  const daeguSummary = summarizeFolder(daegu, s.letters, [], s.now);
  assert.equal(daeguSummary.isCompleted, true);
  assert.equal(daeguSummary.daysLeft, null);

  // 정렬 확인: 등록 완료(daegu)는 맨 아래, 미완료(seoul)가 맨 앞
  const sorted = selectIntakeFolders(s, "all", { sort: "deadline" });
  const sortedIds = sorted.map((x) => x.folder.id);
  assert.ok(sortedIds.indexOf(seoul.id) < sortedIds.indexOf(daegu.id));

  // 같은 D-day일 때 우선 검토 많은 순 정렬 검증
  // 새로운 폴더 busan을 추가하고 seoul과 동일한 D-day(7일)를 부여하되, urgentCount를 0으로 설정
  s = applyCommand(
    s,
    { type: "uploadBatch", input: input("부산", "합성 봉사자 C", 2, "BUSAN") },
    1000,
  );
  const busan = s.folders[0];
  // busan의 편지는 모두 normal (urgent = 0)
  for (const l of s.letters.filter((l) => l.folderId === busan.id)) {
    l.analysis.kind = "normal";
  }
  const busanSummary = summarizeFolder(busan, s.letters, [], s.now);
  assert.equal(busanSummary.urgentCount, 0);
  assert.equal(busanSummary.daysLeft, 7);
  assert.equal(seoulSummary.daysLeft, 7);

  // 둘 다 D-7이지만 seoul(urgentCount=2)이 busan(urgentCount=0)보다 앞에 와야 함 (우선 검토 많은 순)
  const tiedSorted = selectIntakeFolders(s, "all", { sort: "deadline" });
  const tiedIds = tiedSorted.map((x) => x.folder.id);
  assert.ok(tiedIds.indexOf(seoul.id) < tiedIds.indexOf(busan.id));

  // KPI 집계 확인
  const kpis = calculateIntakeKPIs(s.letters);
  assert.ok(kpis.urgent.total >= 2);
  assert.ok(kpis.normal.total >= 2);
  assert.ok(kpis.discard.total >= 1);
});

test("formatFolderDisplayTitle formats date, weekday, time and region matching Figma specification", () => {
  const title1 = formatFolderDisplayTitle("2026-11-05T14:00:00.000Z", "광주");
  assert.ok(title1.includes("광주"));
  assert.ok(title1.includes("."));
  // 11월 5일, 2자리 연도, 괄호 요일 포함 확인
  assert.match(
    title1,
    /^\d{2}\.\d{2}\.\d{2}\.\([일월화수목금토]\)\.\d{2}:\d{2}\.광주$/,
  );

  const title2 = formatFolderDisplayTitle("2026-11-12T13:30:00.000Z", "대구");
  assert.match(
    title2,
    /^\d{2}\.\d{2}\.\d{2}\.\([일월화수목금토]\)\.\d{2}:\d{2}\.대구$/,
  );

  // 잘못된 날짜인 경우 fallback
  assert.equal(formatFolderDisplayTitle("invalid-date", "서울"), "서울 접수");
});

test("W-03 folder letters list filters, bulk classification, and urgent confirmation requirements", () => {
  let { s, seoul } = uploaded();
  for (let i = 0; i < 5; i++) s = settle(s, `SEOUL-${i}`);
  const seoulLetters = s.letters.filter((l) => l.folderId === seoul.id);
  assert.equal(seoulLetters.length, 5);

  // 편지 상태 세팅
  seoulLetters[0].analysis.kind = "normal";
  seoulLetters[1].analysis.kind = "risk";
  seoulLetters[1].analysis.sampleConfidence = 82;
  seoulLetters[2].analysis.kind = "unreadable";
  seoulLetters[3].analysis.kind = "unnecessary";
  seoulLetters[4].analysis.kind = "normal";

  // 1. 카운트 확인
  const urgent = seoulLetters.filter(
    (l) => l.analysis.kind === "risk" || l.analysis.kind === "unreadable",
  );
  assert.equal(urgent.length, 2);

  const discard = seoulLetters.filter((l) => l.analysis.kind === "unnecessary");
  assert.equal(discard.length, 1);

  // 2. 일괄 회의 안건 지정 (risk)
  const afterRisk = applyCommand(
    s,
    {
      type: "classify",
      ids: [seoulLetters[1].id],
      decision: "risk",
      manualReview: true,
    },
    1000,
  );
  assert.equal(
    afterRisk.letters.find((l) => l.id === seoulLetters[1].id)?.decision,
    "risk",
  );

  // 3. 고위험 의심 편지를 확인 모달 거쳐 일반 편지로 확정 (manualReview: true)
  const afterNormal = applyCommand(
    s,
    {
      type: "classify",
      ids: [seoulLetters[1].id],
      decision: "normal",
      category: seoulLetters[1].category,
      riskSignal: seoulLetters[1].riskSignal,
      manualReview: true,
    },
    1000,
  );
  assert.equal(
    afterNormal.letters.find((l) => l.id === seoulLetters[1].id)?.decision,
    "normal",
  );

  // 4. 일반 편지 일괄 확정
  seoulLetters[0].processing.aiStatus = "completed";
  seoulLetters[1].processing.aiStatus = "completed";
  const afterBulkNormal = applyCommand(
    s,
    {
      type: "classify",
      ids: [seoulLetters[0].id],
      decision: "normal",
      manualReview: true,
    },
    1000,
  );
  assert.equal(
    afterBulkNormal.letters.find((l) => l.id === seoulLetters[0].id)?.decision,
    "normal",
  );
});
