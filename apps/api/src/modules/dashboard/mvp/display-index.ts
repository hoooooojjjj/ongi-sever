import type { LetterDisplayIndex } from "@ongi/contracts";

function collectionStamp(value: string): string {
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

export function normalizePostalCode(value?: string | null): string | undefined {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length === 5 || digits.length === 6 ? digits : undefined;
}

export function extractAddressFromOcrPages(
  pages: Array<{
    result?: {
      senderAddress?: string | null;
      senderPostalCode?: string | null;
    } | null;
  }>,
): { senderAddress?: string; senderPostalCode?: string } {
  let senderAddress: string | undefined;
  let senderPostalCode: string | undefined;
  for (const page of pages) {
    const addr = page.result?.senderAddress?.replace(/\s+/g, " ").trim();
    const postal = normalizePostalCode(page.result?.senderPostalCode);
    if (!senderAddress && addr) senderAddress = addr;
    if (!senderPostalCode && postal) senderPostalCode = postal;
  }
  return { senderAddress, senderPostalCode };
}

export function buildLetterDisplayIndex(
  letter: {
    id: string;
    receivedAt: string;
    senderAddress?: string;
    senderPostalCode?: string;
    addressStatus?: "extracted" | "missing" | "unchecked";
  },
  folder?: { collectedAt?: string },
): LetterDisplayIndex | undefined {
  const stamp = collectionStamp(folder?.collectedAt || letter.receivedAt);
  const address = letter.senderAddress?.replace(/\s+/g, " ").trim();
  const postal = normalizePostalCode(letter.senderPostalCode);
  if (address) {
    const title = postal ? `${address}(${postal})` : address;
    const compact = address.replace(/\s+/g, "");
    const body = postal
      ? `${compact}-${postal}-${stamp}`
      : `${compact}-${stamp}`;
    return {
      title,
      letterCode: `W-${body}`,
      replyCode: `R-${body}`,
    };
  }
  if (letter.addressStatus === "missing") {
    const shortId =
      letter.id
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 4)
        .toLowerCase() || "0000";
    const body = `주소미기재-${shortId}-${stamp}`;
    return {
      title: "주소 미기재",
      letterCode: `W-${body}`,
      replyCode: `R-${body}`,
    };
  }
  return undefined;
}
