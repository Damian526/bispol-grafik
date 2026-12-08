import { WEEKDAY_ABBR } from "./constants";
import {
  addDays,
  daysInMonth,
  diffDays,
  makeDate,
  weekdayIndex,
  type IsoDate,
} from "./dates";
import type { ShiftInfo } from "./shifts";

export interface DayEntry {
  date: IsoDate;
  weekday: string;
  shift: string;
  info: ShiftInfo;
}

/** Grafik: mapa "RRRR-MM-DD" → wpis (prosty obiekt, więc serializuje się do JSON). */
export type Schedule = Record<IsoDate, DayEntry>;

export interface ShiftBreakdown {
  shift: string;
  days: number;
  hours: number;
}

export interface MonthAnalytics {
  year: number;
  month: number;
  daysInMonth: number;
  scheduledDays: number;
  workingDays: number;
  freeDays: number;
  totalHours: number;
  nightHours: number;
  workingWeekends: number;
  longestWorkStreak: number;
  longestFreeStreak: number;
  /** Rozkład zmian w kolejności pierwszego wystąpienia w miesiącu. */
  shifts: ShiftBreakdown[];
}

export interface ShiftStreak {
  /** Numer dnia w ciągu (od 1). */
  index: number;
  total: number;
  start: IsoDate;
  end: IsoDate;
}

export function makeEntry(date: IsoDate, info: ShiftInfo): DayEntry {
  return { date, weekday: WEEKDAY_ABBR[weekdayIndex(date)]!, shift: info.canonical, info };
}

export function sortedDates(schedule: Schedule): IsoDate[] {
  return Object.keys(schedule).sort();
}

/** Posortowana lista dostępnych par (rok, miesiąc). */
export function listAvailableMonths(schedule: Schedule): { year: number; month: number }[] {
  const seen = new Set<string>();
  for (const date of Object.keys(schedule)) seen.add(date.slice(0, 7));
  return [...seen].sort().map((ym) => ({ year: Number(ym.slice(0, 4)), month: Number(ym.slice(5, 7)) }));
}

/** Domyślny (rok, miesiąc) na podstawie bieżącej daty i zawartości grafiku. */
export function getDefaultYearMonth(
  schedule: Schedule,
  today: IsoDate,
): { year: number; month: number } {
  const available = listAvailableMonths(schedule);
  const current = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
  if (available.some((m) => m.year === current.year && m.month === current.month)) return current;
  return available.at(-1) ?? current;
}

/** Różnica dni względem dzisiejszej daty, po polsku. */
export function formatRelativeDay(target: IsoDate, today: IsoDate): string {
  const delta = diffDays(target, today);
  if (delta === 0) return "Dzisiaj";
  if (delta === 1) return "Jutro";
  if (delta === -1) return "Wczoraj";
  if (delta > 1) return `za ${delta} dni`;
  return `${Math.abs(delta)} dni temu`;
}

/** Pozycja dnia w ciągu tej samej zmiany (kolejne dni z tą samą zmianą). */
export function getShiftStreak(schedule: Schedule, target: IsoDate): ShiftStreak | null {
  const entry = schedule[target];
  if (!entry) return null;

  let start = target;
  for (;;) {
    const prev = schedule[addDays(start, -1)];
    if (!prev || prev.shift !== entry.shift) break;
    start = addDays(start, -1);
  }

  let end = target;
  for (;;) {
    const next = schedule[addDays(end, 1)];
    if (!next || next.shift !== entry.shift) break;
    end = addDays(end, 1);
  }

  return { index: diffDays(target, start) + 1, total: diffDays(end, start) + 1, start, end };
}

/** Najbliższy kolejny dzień po `target` z inną zmianą. */
export function getNextShiftChange(
  schedule: Schedule,
  target: IsoDate,
): { date: IsoDate; entry: DayEntry } | null {
  const entry = schedule[target];
  if (!entry) return null;

  for (const date of sortedDates(schedule)) {
    const candidate = schedule[date]!;
    if (date > target && candidate.shift !== entry.shift) return { date, entry: candidate };
  }
  return null;
}

/** Statystyki i serie zmian dla wskazanego miesiąca. */
export function analyzeMonth(schedule: Schedule, year: number, month: number): MonthAnalytics {
  const total = daysInMonth(year, month);
  let scheduledDays = 0;
  let workingDays = 0;
  let freeDays = 0;
  let totalHours = 0;
  let nightHours = 0;
  let workingWeekends = 0;
  let longestWorkStreak = 0;
  let longestFreeStreak = 0;
  let currentWork = 0;
  let currentFree = 0;
  const breakdown = new Map<string, ShiftBreakdown>();

  for (let day = 1; day <= total; day++) {
    const date = makeDate(year, month, day);
    const entry = schedule[date];
    if (!entry) {
      currentWork = 0;
      currentFree = 0;
      continue;
    }

    scheduledDays++;
    const { info } = entry;
    totalHours += info.hours;
    if (info.isNight) nightHours += info.hours;

    if (info.isWorking) {
      workingDays++;
      currentWork++;
      currentFree = 0;
      longestWorkStreak = Math.max(longestWorkStreak, currentWork);
      if (weekdayIndex(date) >= 5) workingWeekends++;
    } else {
      freeDays++;
      currentFree++;
      currentWork = 0;
      longestFreeStreak = Math.max(longestFreeStreak, currentFree);
    }

    const row = breakdown.get(entry.shift) ?? { shift: entry.shift, days: 0, hours: 0 };
    row.days++;
    row.hours += info.hours;
    breakdown.set(entry.shift, row);
  }

  return {
    year,
    month,
    daysInMonth: total,
    scheduledDays,
    workingDays,
    freeDays,
    totalHours,
    nightHours,
    workingWeekends,
    longestWorkStreak,
    longestFreeStreak,
    shifts: [...breakdown.values()],
  };
}
