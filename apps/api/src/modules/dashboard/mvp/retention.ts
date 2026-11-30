/** Six calendar months from staff confirmation, in UTC. */
export function discardExpiryAt(discardedAt: string): number {
  const date = new Date(discardedAt);
  if (Number.isNaN(date.getTime())) return NaN;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 6);
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}
