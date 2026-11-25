import type { Letter, Meeting } from "../prototype/model";

export type MeetingAgendaFilter = "all" | "repeat" | "first";

/** Display order only. Starting a meeting still uses the existing service command. */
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

/** Count final decisions once per letter; a re-discussion remains an agenda. */
export function completedMeetingLetterCount(meetings: readonly Meeting[]) {
  const ids = new Set<string>();
  for (const meeting of meetings) {
    if (!meeting.finishedAt) continue;
    for (const [id, decision] of Object.entries(meeting.decisions)) {
      if (decision.action !== "재논의") ids.add(id);
    }
  }
  return ids.size;
}
