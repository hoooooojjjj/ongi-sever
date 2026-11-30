import type { Folder, Letter, MeetingAction } from "../prototype/model";

function mockAddress(letter: Letter) {
  const seed = Array.from(letter.id).reduce(
    (value, character) => (value * 31 + character.charCodeAt(0)) >>> 0,
    0,
  );
  return `${letter.region || "지역 미상"} 가상구 시연로 ${10 + (seed % 190)}`;
}

function collectionStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "수거시간확인필요";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}${part("month")}${part("day")}·${part("hour")}${part("minute")}`;
}

/** Display index only. Stored IDs and the meeting command still use letter.id. */
export function meetingIndex(letter: Letter, folder?: Folder) {
  const sender = letter.senderAddress?.trim() || letter.senderEmail?.trim();
  const synthetic = !sender;
  const title = sender || mockAddress(letter);
  const contactCode = title.replace(/\s+/g, "");
  return {
    title,
    code: `W-${contactCode}-${collectionStamp(folder?.collectedAt || letter.receivedAt)}`,
    synthetic,
  };
}

export function meetingResultLabel(action: MeetingAction) {
  if (action === "전문 상담가 답장") return "고위험군 · 전문 상담가";
  if (action === "외부 기관 연계") return "고위험군 · 외부 기관 연계";
  return action;
}
