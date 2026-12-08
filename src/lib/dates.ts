/**
 * Daty kalendarzowe jako ciągi "RRRR-MM-DD" (IsoDate).
 * Cała arytmetyka odbywa się w UTC, więc nie zależy od strefy czasowej
 * ani przejść na czas letni, a daty bezpiecznie przechodzą przez JSON.
 */
export type IsoDate = string;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const pad = (value: number, width: number) => String(value).padStart(width, "0");

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidYmd(year: number, month: number, day: number): boolean {
  return (
    Number.isInteger(year) &&
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    year >= 1 &&
    year <= 9999 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

/** Buduje IsoDate z części; rzuca RangeError dla nieistniejących dat. */
export function makeDate(year: number, month: number, day: number): IsoDate {
  if (!isValidYmd(year, month, day)) {
    throw new RangeError(`Nieprawidłowa data: ${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`);
  }
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

export function parseIso(value: string): { year: number; month: number; day: number } | null {
  const match = ISO_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return isValidYmd(year, month, day) ? { year, month, day } : null;
}

export function isIsoDate(value: string): boolean {
  return parseIso(value) !== null;
}

function toUtcMs(iso: IsoDate): number {
  const parts = parseIso(iso);
  if (!parts) throw new RangeError(`Nieprawidłowa data: ${iso}`);
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function fromUtcMs(ms: number): IsoDate {
  const d = new Date(ms);
  return makeDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(iso) + days * MS_PER_DAY);
}

/** Liczba dni od `from` do `to` (dodatnia, gdy `to` jest późniejsza). */
export function diffDays(to: IsoDate, from: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

/** 0 = poniedziałek … 6 = niedziela. */
export function weekdayIndex(iso: IsoDate): number {
  return (new Date(toUtcMs(iso)).getUTCDay() + 6) % 7;
}

export function yearMonthOf(iso: IsoDate): { year: number; month: number } {
  const parts = parseIso(iso);
  if (!parts) throw new RangeError(`Nieprawidłowa data: ${iso}`);
  return { year: parts.year, month: parts.month };
}

export function dayOf(iso: IsoDate): number {
  return Number(iso.slice(8, 10));
}

/** Dzisiejsza data w lokalnej strefie czasowej. */
export function todayIso(now: Date = new Date()): IsoDate {
  return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Dzisiejsza data w podanej strefie czasowej (np. "Europe/Warsaw") — serwery często działają w UTC. */
export function todayInZone(timeZone: string, now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Przesuwa (rok, miesiąc) o `delta` miesięcy. */
export function shiftYearMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 };
}
