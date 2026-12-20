export function freshnessMs(interval?: number | null) {
  return Math.max(30000, (Number(interval) || 2) * 3000);
}
