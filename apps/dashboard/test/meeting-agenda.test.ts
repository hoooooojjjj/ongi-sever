import assert from "node:assert/strict";
import test from "node:test";
import { sampleLetter } from "../src/features/prototype/fixtures";
import {
  completedMeetingLetterCount,
  selectCompletedMeetingRecords,
  selectMeetingAgenda,
  selectRelatedMeetingRecords,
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

test("related meeting records rank shared tags and letter wording ahead of recency", () => {
  const make = (id: string) => {
    const letter = sampleLetter(1, "F-1", "2026-11-01T00:00:00Z", "서울");
    letter.id = id;
    return letter;
  };
  const current = make("current");
  current.category = "학업 및 학교생활";
  current.keywords = ["학업 및 학교생활", "친구 및 대인관계"];
  current.text = "친구가 학교에서 어려움을 겪고 있어요.";
  const close = make("close");
  close.category = "학업 및 학교생활";
  close.keywords = ["친구 및 대인관계"];
  close.text = "친구와 학교에 관한 고민을 나눴어요.";
  const tagOnly = make("tag-only");
  tagOnly.category = "학업 및 학교생활";
  tagOnly.keywords = ["학업 및 학교생활"];
  tagOnly.text = "가정에서 잠을 잘 못 잤어요.";
  const textOnly = make("text-only");
  textOnly.category = "건강";
  textOnly.keywords = ["건강"];
  textOnly.text = "친구는 학교에 다녀요.";
  const unrelated = make("unrelated");
  unrelated.category = "건강";
  unrelated.keywords = ["건강"];
  unrelated.text = "식사와 운동에 관해 기록했어요.";
  const unfinished = make("unfinished");
  unfinished.category = "학업 및 학교생활";
  unfinished.keywords = ["친구 및 대인관계"];
  unfinished.text = close.text;
  const isolated = make("isolated");
  isolated.category = "진로 및 취업";
  isolated.keywords = ["진로 및 취업"];
  isolated.text = "우주선 항해 훈련을 준비해요.";
  const decision = {
    action: "전문 상담가 답장" as const,
    assignee: "시연 담당자",
    memo: "",
    reason: "",
    todo: "",
  };
  const meeting = (
    id: string,
    letterId: string,
    finishedAt?: string,
  ): Meeting => ({
    id,
    startedAt: "2026-11-01T00:00:00Z",
    finishedAt,
    letterIds: [letterId],
    rounds: { [letterId]: 1 },
    decisions: { [letterId]: decision },
  });
  const meetings = [
    meeting("M-close", close.id, "2026-11-01T01:00:00Z"),
    meeting("M-tag", tagOnly.id, "2026-11-20T01:00:00Z"),
    meeting("M-text", textOnly.id, "2026-11-15T01:00:00Z"),
    meeting("M-unrelated", unrelated.id, "2026-11-30T01:00:00Z"),
    meeting("M-unfinished", unfinished.id),
    meeting("M-current", current.id, "2026-11-29T01:00:00Z"),
  ];
  const letters = [
    current,
    close,
    tagOnly,
    textOnly,
    unrelated,
    unfinished,
    isolated,
  ];
  const related = selectRelatedMeetingRecords(current, meetings, letters);
  assert.deepEqual(
    related.map((record) => record.letter.id),
    ["close", "tag-only", "text-only"],
  );
  assert.deepEqual(related[0].sharedTags, [
    "학업 및 학교생활",
    "친구 및 대인관계",
  ]);
  assert.deepEqual(related[0].sharedWords, ["친구", "학교"]);
  assert.deepEqual(
    selectRelatedMeetingRecords(isolated, meetings, letters),
    [],
  );
});
