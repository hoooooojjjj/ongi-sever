import assert from "node:assert/strict";
import test from "node:test";
import { sampleLetter } from "../src/features/prototype/fixtures";
import {
  completedMeetingLetterCount,
  selectCompletedMeetingRecords,
  selectMeetingAgenda,
} from "../src/features/meetings/agenda";
import type { Meeting } from "../src/features/prototype/model";

test("W-06 agenda shows repeat discussions first, then older letters without mutating source", () => {
  const first = sampleLetter(1, "F-1", "2026-11-01T00:00:00.000Z", "서울");
  const second = sampleLetter(1, "F-1", "2026-11-02T00:00:00.000Z", "서울");
  const repeat = sampleLetter(1, "F-2", "2026-11-03T00:00:00.000Z", "대구");
  const done = sampleLetter(1, "F-2", "2026-10-01T00:00:00.000Z", "대구");
  for (const item of [first, second, repeat]) item.status = "meeting";
  repeat.round = 2;
  repeat.memo = "다시 확인할 내용";
  done.status = "resolved";
  const source = [second, done, repeat, first];
  assert.deepEqual(
    selectMeetingAgenda(source).map((item) => item.id),
    [repeat.id, first.id, second.id],
  );
  assert.deepEqual(
    source.map((item) => item.id),
    [second.id, done.id, repeat.id, first.id],
  );
  assert.deepEqual(
    selectMeetingAgenda(source, "다시 확인").map((item) => item.id),
    [repeat.id],
  );
  assert.deepEqual(
    selectMeetingAgenda(source, "", "first").map((item) => item.id),
    [first.id, second.id],
  );
  assert.deepEqual(
    selectMeetingAgenda(source, "", "repeat").map((item) => item.id),
    [repeat.id],
  );
});

test("W-06 completed count excludes re-discussions and unfinished meetings", () => {
  const decision = (action: "재논의" | "전문 상담가 답장") => ({
    action,
    assignee: "시연 담당자",
    memo: "회의 메모",
    reason: "",
    todo: "",
  });
  const meetings: Meeting[] = [
    {
      id: "M-1",
      startedAt: "2026-11-01T00:00:00.000Z",
      finishedAt: "2026-11-01T01:00:00.000Z",
      letterIds: ["A-1", "A-2"],
      rounds: { "A-1": 1, "A-2": 1 },
      decisions: {
        "A-1": decision("재논의"),
        "A-2": decision("전문 상담가 답장"),
      },
    },
    {
      id: "M-2",
      startedAt: "2026-11-02T00:00:00.000Z",
      finishedAt: "2026-11-02T01:00:00.000Z",
      letterIds: ["A-1", "A-2"],
      rounds: { "A-1": 2, "A-2": 2 },
      decisions: {
        "A-1": decision("전문 상담가 답장"),
        "A-2": decision("전문 상담가 답장"),
      },
    },
    {
      id: "M-3",
      startedAt: "2026-11-03T00:00:00.000Z",
      letterIds: ["A-3"],
      rounds: { "A-3": 1 },
      decisions: { "A-3": decision("전문 상담가 답장") },
    },
  ];
  assert.equal(completedMeetingLetterCount(meetings), 2);
});

test("W-06-4 lists latest final decisions per letter in recent decision order", () => {
  const first = sampleLetter(1, "F-1", "2026-11-01T00:00:00.000Z", "서울");
  const second = sampleLetter(1, "F-2", "2026-11-02T00:00:00.000Z", "부산");
  const decision = (action: "재논의" | "일반 편지로 전환") => ({
    action,
    assignee: "시연 직원",
    memo: "",
    reason: "",
    todo: "",
  });
  const meetings: Meeting[] = [
    {
      id: "M-old",
      startedAt: "2026-11-01T00:00:00Z",
      finishedAt: "2026-11-01T01:00:00Z",
      letterIds: [first.id, second.id],
      rounds: { [first.id]: 1, [second.id]: 1 },
      decisions: {
        [first.id]: decision("일반 편지로 전환"),
        [second.id]: decision("일반 편지로 전환"),
      },
    },
    {
      id: "M-new",
      startedAt: "2026-11-03T00:00:00Z",
      finishedAt: "2026-11-03T01:00:00Z",
      letterIds: [first.id],
      rounds: { [first.id]: 2 },
      decisions: { [first.id]: decision("재논의") },
    },
  ];
  const rows = selectCompletedMeetingRecords(meetings, [first, second]);
  assert.deepEqual(
    rows.map((row) => row.letter.id),
    [second.id],
  );
  assert.equal(completedMeetingLetterCount(meetings), 1);
});
