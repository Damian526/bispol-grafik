/** Liczba godzin bez jednostki: `144` lub `7.5`. */
export function formatHours(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}
