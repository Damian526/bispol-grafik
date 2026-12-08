import { makeDate, type IsoDate } from "./dates";
import { makeEntry, type Schedule } from "./schedule";
import { classifyShift } from "./shifts";

const FILENAME_YM_RE = /(\d{4})[-_](\d{2})/;
const ISO_FULL_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Minimalny parser CSV (cudzysłowy, "" jako escape, \r\n, BOM). */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Rok i miesiąc z nazwy pliku, np. `2026-12.csv` lub `2026_12.csv`. */
export function inferYearMonthFromFilename(fileName: string): { year: number; month: number } {
  const stem = fileName.replace(/^.*[\\/]/, "").replace(/\.[^.]*$/, "");
  const match = FILENAME_YM_RE.exec(stem);
  if (!match) {
    throw new Error(`Nie można odczytać roku i miesiąca z nazwy pliku: ${fileName}`);
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}

/**
 * Zamienia zawartość pojedynczego pliku CSV w grafik.
 * Wymagane kolumny: `zmiana` oraz `data` (RRRR-MM-DD) lub `dzien` (rok i miesiąc z nazwy pliku).
 * Opcjonalna kolumna `godziny` nadpisuje standardowy przedział zmiany.
 */
export function parseScheduleCsv(text: string, fileName: string): Schedule {
  const schedule: Schedule = {};
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header || header.every((h) => !h.trim())) return schedule;

  const columns = new Map<string, number>();
  header.forEach((name, index) => {
    const key = name.trim().toLowerCase();
    if (key && !columns.has(key)) columns.set(key, index);
  });

  const shiftCol = columns.get("zmiana");
  if (shiftCol === undefined) throw new Error(`Brak kolumny 'zmiana' w pliku: ${fileName}`);
  const dataCol = columns.get("data");
  const dzienCol = columns.get("dzien");
  if (dataCol === undefined && dzienCol === undefined) {
    throw new Error(`Plik ${fileName} musi zawierać kolumnę 'data' lub 'dzien'.`);
  }
  const hoursCol = columns.get("godziny");

  let inferred: { year: number; month: number } | null = null;
  const cell = (row: string[], col: number | undefined) =>
    col === undefined ? "" : (row[col] ?? "").trim();

  for (const row of rows.slice(1)) {
    if (row.every((value) => !value.trim())) continue;

    let date: IsoDate;
    const rawDate = cell(row, dataCol);
    const rawDay = cell(row, dzienCol);
    if (rawDate) {
      if (!ISO_FULL_RE.test(rawDate)) {
        throw new Error(`Nieprawidłowa data '${rawDate}' w pliku ${fileName} (oczekiwano RRRR-MM-DD).`);
      }
      date = makeDate(
        Number(rawDate.slice(0, 4)),
        Number(rawDate.slice(5, 7)),
        Number(rawDate.slice(8, 10)),
      );
    } else if (rawDay) {
      if (!/^\d+$/.test(rawDay)) {
        throw new Error(`Nieprawidłowy dzień '${rawDay}' w pliku ${fileName}.`);
      }
      inferred ??= inferYearMonthFromFilename(fileName);
      date = makeDate(inferred.year, inferred.month, Number(rawDay));
    } else {
      continue;
    }

    const info = classifyShift(cell(row, shiftCol) || null, cell(row, hoursCol) || null);
    schedule[date] = makeEntry(date, info);
  }

  return schedule;
}
