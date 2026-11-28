/** Korean time formatting helpers for volunteer upload views (V-01, V-04, V-07). */

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

function parseKstLocal(collectedAt: string): Date | null {
  if (!collectedAt) return null;
  const iso =
    collectedAt.includes("+") || collectedAt.endsWith("Z")
      ? collectedAt
      : `${collectedAt}+09:00`;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + 9 * 3600 * 1000);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Returns current KST `YYYY-MM-DDTHH:mm` string for `<input type="datetime-local">`. */
export function currentKstDateTimeLocal(referenceIso?: string): string {
  const baseMs = referenceIso ? Date.parse(referenceIso) : Date.now();
  const safeMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(safeMs + 9 * 3600 * 1000).toISOString().slice(0, 16);
}

/** Formats V-04 subtitle: e.g. `대구 · 11.12(목) 13:30 수거`. */
export function formatCollectedShort(
  collectedAt: string,
  region: string,
): string {
  const d = parseKstLocal(collectedAt);
  if (!d) return `${region} 수거`;
  const month = pad2(d.getUTCMonth() + 1);
  const day = pad2(d.getUTCDate());
  const weekday = WEEKDAYS_KO[d.getUTCDay()];
  const hour = pad2(d.getUTCHours());
  const minute = pad2(d.getUTCMinutes());
  return `${region} · ${month}.${day}(${weekday}) ${hour}:${minute} 수거`;
}

/** Formats V-07 auto-recorded intake time: e.g. `11.12 (목) 13:30 · 자동 기록`. */
export function formatAutoRecordedTime(collectedAt: string): string {
  const d = parseKstLocal(collectedAt);
  if (!d) return "자동 기록";
  const month = pad2(d.getUTCMonth() + 1);
  const day = pad2(d.getUTCDate());
  const weekday = WEEKDAYS_KO[d.getUTCDay()];
  const hour = pad2(d.getUTCHours());
  const minute = pad2(d.getUTCMinutes());
  return `${month}.${day} (${weekday}) ${hour}:${minute} · 자동 기록`;
}

/** Formats V-07 batch summary label: e.g. `26.11.12.(목).13:30.대구`. */
export function formatBatchLabel(collectedAt: string, region: string): string {
  const d = parseKstLocal(collectedAt);
  if (!d) return region;
  const yy = String(d.getUTCFullYear()).slice(-2);
  const month = pad2(d.getUTCMonth() + 1);
  const day = pad2(d.getUTCDate());
  const weekday = WEEKDAYS_KO[d.getUTCDay()];
  const hour = pad2(d.getUTCHours());
  const minute = pad2(d.getUTCMinutes());
  return `${yy}.${month}.${day}.(${weekday}).${hour}:${minute}.${region}`;
}
