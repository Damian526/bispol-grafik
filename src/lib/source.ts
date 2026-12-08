import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseScheduleCsv } from "./csv";
import type { Schedule } from "./schedule";

export interface SourceInfo {
  path: string;
  name: string;
  isDirectory: boolean;
  fileCount: number;
}

export interface SchedulePayload {
  schedule: Schedule;
  source: SourceInfo;
}

export function defaultDataPath(): string {
  return resolve(/*turbopackIgnore: true*/ process.env.BISPOL_DATA_PATH ?? join(process.cwd(), "csv"));
}

/** Wczytuje pojedynczy plik CSV albo wszystkie `*.csv` z katalogu (alfabetycznie, późniejsze nadpisują). */
export function loadSchedule(path: string): Schedule {
  if (!existsSync(path)) throw new Error(`Ścieżka nie istnieje: ${path}`);

  if (statSync(path).isDirectory()) {
    const merged: Schedule = {};
    for (const file of listCsvFiles(path)) {
      Object.assign(merged, parseScheduleCsv(readFileSync(join(path, file), "utf-8"), file));
    }
    return merged;
  }
  return parseScheduleCsv(readFileSync(path, "utf-8"), basename(path));
}

function listCsvFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith(".csv"))
    .sort();
}

export function describeSource(path: string): SourceInfo {
  const isDirectory = existsSync(path) && statSync(path).isDirectory();
  return {
    path,
    name: basename(path),
    isDirectory,
    fileCount: isDirectory ? listCsvFiles(path).length : 1,
  };
}

/** Zmiana źródła danych z przeglądarki jest wyłączona na Vercel (i gdy BISPOL_READONLY=1). */
export function isSourceChangeAllowed(): boolean {
  return !process.env.VERCEL && process.env.BISPOL_READONLY !== "1";
}

// Wybrane źródło danych żyje w pamięci procesu serwera (aplikacja lokalna, jeden użytkownik).
let currentPath: string | null = null;

export function getSourcePath(): string {
  return currentPath ?? defaultDataPath();
}

export function setSourcePath(path: string): void {
  currentPath = resolve(path);
}

/** Wczytuje aktualne źródło. Rzuca wyjątek przy błędzie (brak ścieżki, zły CSV). */
export function loadCurrent(): SchedulePayload {
  const path = getSourcePath();
  return { schedule: loadSchedule(path), source: describeSource(path) };
}
