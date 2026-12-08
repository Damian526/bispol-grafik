import { MONTH_ABBR, MONTH_NOMINATIVE, WEEKDAY_ABBR } from "../lib/constants";
import { addDays, dayOf, weekdayIndex, type IsoDate } from "../lib/dates";
import type { MonthAnalytics, Schedule } from "../lib/schedule";
import { classifyShift } from "../lib/shifts";

const RESET = "\u001b[0m";
const BOLD = "\u001b[1m";
const DIM = "\u001b[2m";
const SHIFT_ANSI: Record<string, string> = {
  "shift-1": "\u001b[36m",
  "shift-2": "\u001b[33m",
  "shift-3": "\u001b[35m",
  "shift-free": "\u001b[32m",
  "shift-other": "\u001b[34m",
  "shift-none": "\u001b[2m",
};

function colorize(text: string, code: string, useColor: boolean): string {
  return !useColor || !code ? text : `${code}${text}${RESET}`;
}

/** Godziny jako `144h` lub `7.5h`. */
export function formatHoursSuffix(hours: number): string {
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

/** Wiersze grafiku z wyrównanymi kolumnami i znacznikami wczoraj/dzisiaj/jutro. */
export function formatLines(
  dates: IsoDate[],
  schedule: Schedule,
  today: IsoDate,
  useColor = false,
): string[] {
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);

  const rows = dates.map((date) => {
    const entry = schedule[date];
    const info = entry?.info ?? classifyShift(null);
    const weekday = entry?.weekday ?? WEEKDAY_ABBR[weekdayIndex(date)]!;
    const tag =
      date === yesterday ? "[wczoraj]" : date === today ? "[dzisiaj]" : date === tomorrow ? "[jutro]" : "";
    return { date, weekday, shift: info.canonical, hoursRange: info.hoursRange, cssClass: info.cssClass, tag };
  });

  const hasTags = rows.some((r) => r.tag);
  const maxShift = Math.max(0, ...rows.map((r) => r.shift.length));
  const maxHours = Math.max(0, ...rows.map((r) => r.hoursRange.length));

  return rows.map(({ date, weekday, shift, hoursRange, cssClass, tag }) => {
    const month = MONTH_ABBR[Number(date.slice(5, 7))]!;
    const dateCol = `${String(dayOf(date)).padStart(2)} ${month} ${date.slice(0, 4)}`;
    const weekdayCol = `(${weekday})`.padEnd(7);
    const shiftCol = colorize(shift.padEnd(maxShift), SHIFT_ANSI[cssClass] ?? "", useColor);

    let right: string;
    if (hasTags && tag) {
      const hoursCol = colorize(hoursRange.padEnd(maxHours), DIM, useColor);
      const tagCol = colorize(tag, tag === "[dzisiaj]" ? BOLD : DIM, useColor);
      right = `${shiftCol}  ${hoursCol}  ${tagCol}`;
    } else {
      right = `${shiftCol}  ${colorize(hoursRange, DIM, useColor)}`;
    }
    return `${dateCol} ${weekdayCol} : ${right}`;
  });
}

/** Miesięczne podsumowanie godzin pracy i rozkładu zmian. */
export function formatMonthStats(analytics: MonthAnalytics, useColor = false): string[] {
  const header =
    `=== ${MONTH_NOMINATIVE[analytics.month]} ${analytics.year} ` +
    `(${analytics.daysInMonth} dni w miesiącu, ${analytics.scheduledDays} w grafiku) ===`;
  const lines = [colorize(header, BOLD, useColor)];

  const summary: [string, string][] = [
    ["Dni robocze", String(analytics.workingDays)],
    ["Dni wolne", String(analytics.freeDays)],
    [
      "Godziny pracy",
      `${formatHoursSuffix(analytics.totalHours)} (w tym nocne: ${formatHoursSuffix(analytics.nightHours)})`,
    ],
    ["Pracujące sob/nd", String(analytics.workingWeekends)],
    [
      "Najdłuższy ciąg",
      `praca ${analytics.longestWorkStreak} dni | wolne ${analytics.longestFreeStreak} dni`,
    ],
  ];
  for (const [label, value] of summary) lines.push(`  ${label.padEnd(17)}: ${value}`);

  if (analytics.shifts.length > 0) {
    lines.push("  Rozkład zmian:");
    const maxName = Math.max(...analytics.shifts.map((s) => s.shift.length));
    for (const { shift, days, hours } of analytics.shifts) {
      const name = colorize(
        shift.padEnd(maxName),
        SHIFT_ANSI[classifyShift(shift).cssClass] ?? "",
        useColor,
      );
      lines.push(`    ${name} : ${String(days).padStart(2)} dni  (${formatHoursSuffix(hours).padStart(4)})`);
    }
  }
  return lines;
}
