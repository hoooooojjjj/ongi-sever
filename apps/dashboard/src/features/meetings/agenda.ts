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
