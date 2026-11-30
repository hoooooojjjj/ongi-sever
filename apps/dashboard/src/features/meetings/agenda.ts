import type { Letter, Meeting, MeetingDecision } from "../prototype/model";

export type MeetingAgendaFilter = "all" | "repeat" | "first";

/** Re-discussion first, followed by the oldest first-round letter. */
export function selectMeetingAgenda(
  letters: readonly Letter[],
  search = "",
  filter: MeetingAgendaFilter = "all",
): Letter[] {
  const query = search.trim().toLocaleLowerCase();
  return letters
    .filter((letter) => letter.status === "meeting")
    .filter(
      (letter) =>
        filter === "all" ||
        (filter === "repeat" ? letter.round > 1 : letter.round <= 1),
    )
    .filter(
      (letter) =>
        !query ||
        [
          letter.id,
          letter.folderId,
          letter.region,
          letter.memo,
          letter.riskSignal,
          ...letter.analysis.evidence,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query),
    )
    .sort(
      (a, b) =>
        Number(b.round > 1) - Number(a.round > 1) ||
        a.receivedAt.localeCompare(b.receivedAt) ||
        a.id.localeCompare(b.id),
    );
}

export interface CompletedMeetingRecord {
  letter: Letter;
  decision: MeetingDecision;
  finishedAt: string;
  round: number;
  meetingId: string;
}

export interface RelatedMeetingRecord extends CompletedMeetingRecord {
  sharedTags: string[];
  sharedWords: string[];
}

const genericTags = new Set(["기타", "고민", "일상"]);
const genericWords = new Set([
  "안녕하세요",
  "고맙습니다",
  "감사합니다",
  "편지를",
  "편지에",
  "생각이",
  "생각",
  "이야기",
  "들어",
  "마음",
  "고민",
  "정말",
  "너무",
  "많이",
  "있어요",
  "없어요",
  "요즘",
  "저는",
  "제가",
]);
const endings = [
  "에서",
  "에게",
  "으로",
  "부터",
  "까지",
  "처럼",
  "보다",
  "하고",
  "하는",
  "은",
  "는",
  "이",
  "가",
  "을",
  "를",
  "에",
  "와",
  "과",
  "도",
];

function tags(letter: Letter) {
  return [
    ...new Set(
      [letter.category, ...(letter.keywords ?? [])]
        .map((value) => value.trim())
        .filter((value) => value && !genericTags.has(value)),
    ),
  ];
}

function words(text: string) {
  return new Set(
    (text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .filter((word) => !genericWords.has(word))
      .map((word) => {
        const ending = endings.find(
          (part) => word.length >= part.length + 2 && word.endsWith(part),
        );
        return ending ? word.slice(0, -ending.length) : word;
      })
      .filter((word) => word.length >= 2 && !genericWords.has(word)),
  );
}

/** Explainable text overlap only; never treats this as a clinical similarity score. */
export function selectRelatedMeetingRecords(
  letter: Letter,
  meetings: readonly Meeting[],
  letters: readonly Letter[],
  limit = 3,
): RelatedMeetingRecord[] {
  const currentTags = new Set(tags(letter));
  const currentWords = words(letter.text);
  return selectCompletedMeetingRecords(meetings, letters)
    .filter((record) => record.letter.id !== letter.id)
    .map((record) => ({
      ...record,
      sharedTags: tags(record.letter).filter((tag) => currentTags.has(tag)),
      sharedWords: [...words(record.letter.text)].filter((word) =>
        currentWords.has(word),
      ),
    }))
    .filter(
      (record) =>
        record.sharedTags.length > 0 || record.sharedWords.length >= 2,
    )
    .sort(
      (a, b) =>
        b.sharedTags.length * 4 +
          Math.min(b.sharedWords.length, 4) -
          (a.sharedTags.length * 4 + Math.min(a.sharedWords.length, 4)) ||
        b.finishedAt.localeCompare(a.finishedAt) ||
        a.letter.id.localeCompare(b.letter.id),
    )
    .slice(0, limit);
}

function finishedMeetingsRecentFirst(meetings: readonly Meeting[]) {
  return meetings
    .map((meeting, index) => ({ meeting, index }))
    .filter(({ meeting }) => meeting.finishedAt)
    .sort(
      (a, b) =>
        b.meeting.finishedAt!.localeCompare(a.meeting.finishedAt!) ||
        b.index - a.index,
    )
    .map(({ meeting }) => meeting);
}

/** Latest decision per letter, with re-discussion kept in the pending agenda. */
export function selectCompletedMeetingRecords(
  meetings: readonly Meeting[],
  letters: readonly Letter[],
): CompletedMeetingRecord[] {
  const byId = new Map(letters.map((letter) => [letter.id, letter]));
  const seen = new Set<string>();
  const rows: CompletedMeetingRecord[] = [];
  for (const meeting of finishedMeetingsRecentFirst(meetings)) {
    for (const [id, decision] of Object.entries(meeting.decisions)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const letter = byId.get(id);
      if (!letter || decision.action === "재논의") continue;
      rows.push({
        letter,
        decision,
        finishedAt: meeting.finishedAt!,
        round: meeting.rounds[id] ?? letter.round,
        meetingId: meeting.id,
      });
    }
  }
  return rows;
}

/** Count only the latest final decision for each letter. */
export function completedMeetingLetterCount(meetings: readonly Meeting[]) {
  const latest = new Map<string, MeetingDecision>();
  for (const meeting of finishedMeetingsRecentFirst(meetings)) {
    for (const [id, decision] of Object.entries(meeting.decisions)) {
      if (!latest.has(id)) latest.set(id, decision);
    }
  }
  return [...latest.values()].filter((decision) => decision.action !== "재논의")
    .length;
}
