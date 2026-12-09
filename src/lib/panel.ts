import { daysInMonth, makeDate, weekdayIndex } from "./dates";
import type { Schedule } from "./schedule";
import { classifyShift } from "./shifts";

/** 0 = wolne, 1–3 = numer zmiany. */
export type ShiftCode = 0 | 1 | 2 | 3;

export interface PlanDay {
  code: ShiftCode;
  /** Niestandardowe godziny (kolumna `godziny` w CSV), np. `06:00–18:00` albo `10h`. */
  hours?: string;
}

/** Grafik jednego miesiąca: element `i` to dzień `i + 1`; `null` = brak danych. */
export type MonthPlan = (PlanDay | null)[];

export const SHIFT_CODES: readonly ShiftCode[] = [0, 1, 2, 3];

const CANONICAL_BY_CODE: readonly string[] = ["wolne", "pierwsza zmiana", "druga zmiana", "trzecia zmiana"];
const CSV_CELL_BY_CODE: readonly string[] = ["W", "1", "2", "3"];
const CSS_BY_CODE: readonly string[] = ["shift-free", "shift-1", "shift-2", "shift-3"];
const LABEL_BY_CODE: readonly string[] = ["Wolne", "1. zmiana", "2. zmiana", "3. zmiana"];

export const shiftCodeLabel = (code: ShiftCode) => LABEL_BY_CODE[code]!;
export const shiftCodeCss = (code: ShiftCode | null) => (code === null ? "shift-none" : CSS_BY_CODE[code]!);

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Nazwa pliku miesiąca w folderze `csv/`, np. `2027-02.csv`. */
export const monthFileName = (year: number, month: number) => `${year}-${pad2(month)}.csv`;

export function emptyPlan(year: number, month: number): MonthPlan {
  return Array.from({ length: daysInMonth(year, month) }, () => null);
}

/** Zamienia wczytany grafik na edytowalny plan jednego miesiąca. `skipped` = dni z niestandardową zmianą (pominięte). */
export function planFromSchedule(
  schedule: Schedule,
  year: number,
  month: number,
): { plan: MonthPlan; skipped: number } {
  const plan = emptyPlan(year, month);
  let skipped = 0;
  for (let day = 1; day <= plan.length; day++) {
    const entry = schedule[makeDate(year, month, day)];
    if (!entry || entry.shift === "brak danych") continue;
    const code = CANONICAL_BY_CODE.indexOf(entry.shift) as ShiftCode | -1;
    if (code === -1) {
      skipped++;
      continue;
    }
    const customHours = entry.info.hoursRange !== classifyShift(entry.shift).hoursRange;
    plan[day - 1] = customHours ? { code, hours: entry.info.hoursRange } : { code };
  }
  return { plan, skipped };
}

/** Plan → CSV w formacie `dzien,zmiana[,godziny]` (jak pliki w `csv/`). Dni bez danych są pomijane. */
export function planToCsv(plan: MonthPlan): string {
  const withHours = plan.some((d) => d?.hours);
  const lines = [withHours ? "dzien,zmiana,godziny" : "dzien,zmiana"];
  plan.forEach((day, index) => {
    if (!day) return;
    lines.push(`${index + 1},${CSV_CELL_BY_CODE[day.code]}${withHours ? `,${day.hours ?? ""}` : ""}`);
  });
  return lines.join("\n") + "\n";
}

export const filledDays = (plan: MonthPlan) => plan.filter((d) => d !== null).length;

// ——— układ kalendarza na zdjęciu ———

export type WeekStart = "mon" | "sun";

export interface CalendarLayout {
  /** Liczba pustych komórek przed 1. dniem miesiąca. */
  offset: number;
  days: number;
  rows: number;
  cols: 7;
}

export function calendarLayout(
  year: number,
  month: number,
  weekStart: WeekStart,
  rowsOverride = 0,
): CalendarLayout {
  const first = weekdayIndex(makeDate(year, month, 1));
  const offset = weekStart === "mon" ? first : (first + 1) % 7;
  const days = daysInMonth(year, month);
  const needed = Math.ceil((offset + days) / 7);
  return { offset, days, rows: Math.max(rowsOverride, needed), cols: 7 };
}

/**
 * Liczba kropek w komórkach (wiersz po wierszu) → plan miesiąca.
 * 0 kropek = wolne, 1–3 = zmiana; więcej niż 3 to zapewne błąd odczytu — dzień zostaje pusty i trafia do `suspicious`.
 */
export function countsToPlan(
  counts: readonly number[],
  layout: CalendarLayout,
): { plan: MonthPlan; suspicious: number[] } {
  const plan: MonthPlan = [];
  const suspicious: number[] = [];
  for (let day = 1; day <= layout.days; day++) {
    const count = counts[layout.offset + day - 1] ?? 0;
    if (count > 3) {
      plan.push(null);
      suspicious.push(day);
    } else {
      plan.push({ code: count as ShiftCode });
    }
  }
  return { plan, suspicious };
}
