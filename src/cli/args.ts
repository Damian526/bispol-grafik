import { parseArgs } from "node:util";
import { addDays, diffDays, isIsoDate, makeDate, yearMonthOf, type IsoDate } from "../lib/dates";
import {
  getDefaultYearMonth,
  listAvailableMonths,
  sortedDates,
  type Schedule,
} from "../lib/schedule";

/** Błąd użytkownika CLI: komunikat trafia na stderr, a proces kończy się kodem `exitCode`. */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode = 1,
  ) {
    super(message);
    this.name = "CliError";
  }
}

export interface CliOptions {
  dzien?: string;
  dni?: number;
  przed?: number;
  po?: number;
  od?: string;
  do?: string;
  all: boolean;
  zmiana?: string;
  statystyki: boolean;
  plik: string;
  noColor: boolean;
  help: boolean;
}

/** Aliasy długich opcji znane z wersji w Pythonie. */
const LONG_ALIASES: Record<string, string> = {
  "--caly": "--all",
  "--stats": "--statystyki",
  "--no-color": "--bez-kolorow",
};

export const HELP_TEXT = `użycie: bispol [-h] [-d DATA] [--przed N] [--po N] [--od DATA] [--do DATA]
              [-a] [-z ZMIANA] [-s] [--plik PLIK] [--bez-kolorow] [dni]

Sprawdza grafik pracy i analizuje godziny zmian.
Domyślnie wyświetla wczoraj, dzisiaj i jutro.

argumenty pozycyjne:
  dni                    Liczba kolejnych dni do wyświetlenia od dnia początkowego.

opcje:
  -h, --help             Pokazuje tę pomoc.
  -d, --dzien DATA       Konkretny dzień (np. 15, 2026-12-15, wczoraj, dzisiaj, jutro)
                         lub dzień początkowy.
  --przed N              Liczba dni przed dniem odniesienia (domyślnie: 0 przy -d).
  --po N                 Liczba dni po dniu odniesienia (domyślnie: 0 przy -d).
  --od DATA              Początek zakresu dat (dzień, RRRR-MM-DD lub wczoraj/dzisiaj/jutro).
  --do DATA              Koniec zakresu dat (dzień, RRRR-MM-DD lub wczoraj/dzisiaj/jutro).
  -a, --all, --caly      Wyświetla cały grafik (lub statystyki wszystkich miesięcy z -s).
  -z, --zmiana ZMIANA    Filtruje wiersze do wybranej zmiany (np. 1, 2, 3, W, pierwsza, wolne).
  -s, --statystyki, --stats
                         Wyświetla podsumowanie godzin pracy i zmian dla miesiąca
                         (lub wszystkich z -a).
  --plik PLIK            Ścieżka do pliku CSV lub folderu z plikami miesięcznymi CSV
                         (domyślnie: katalog csv/ w projekcie lub $BISPOL_DATA_PATH).
  --bez-kolorow, --no-color
                         Wyłącza kolory ANSI w wyjściu terminala.
`;

function parseInteger(name: string, raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  if (!/^[+-]?\d+$/.test(raw.trim())) {
    throw new CliError(`Nieprawidłowa wartość ${name}: '${raw}' (oczekiwano liczby całkowitej).`, 2);
  }
  return Number(raw);
}

export function parseCliArgs(argv: string[], defaultPath: string): CliOptions {
  const normalized = argv.map((arg) => LONG_ALIASES[arg] ?? arg);

  let parsed;
  try {
    parsed = parseArgs({
      args: normalized,
      allowPositionals: true,
      strict: true,
      options: {
        dzien: { type: "string", short: "d" },
        przed: { type: "string" },
        po: { type: "string" },
        od: { type: "string" },
        do: { type: "string" },
        all: { type: "boolean", short: "a" },
        zmiana: { type: "string", short: "z" },
        statystyki: { type: "boolean", short: "s" },
        plik: { type: "string" },
        "bez-kolorow": { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    throw new CliError(error instanceof Error ? error.message : String(error), 2);
  }

  const { values, positionals } = parsed;
  if (positionals.length > 1) {
    throw new CliError(`Nierozpoznane argumenty: ${positionals.slice(1).join(" ")}`, 2);
  }

  return {
    dzien: values.dzien,
    dni: parseInteger("liczby dni", positionals[0]),
    przed: parseInteger("--przed", values.przed),
    po: parseInteger("--po", values.po),
    od: values.od,
    do: values.do,
    all: values.all ?? false,
    zmiana: values.zmiana,
    statystyki: values.statystyki ?? false,
    plik: values.plik ?? defaultPath,
    noColor: values["bez-kolorow"] ?? false,
    help: values.help ?? false,
  };
}

/** Interpretuje słowo względne, dzień miesiąca albo datę RRRR-MM-DD. */
export function parseDateArg(
  value: string,
  defaultYear: number,
  defaultMonth: number,
  today: IsoDate,
): IsoDate {
  const normalized = value.trim().toLowerCase();
  if (normalized === "wczoraj") return addDays(today, -1);
  if (["dzisiaj", "dzis", "dziś"].includes(normalized)) return today;
  if (normalized === "jutro") return addDays(today, 1);

  if (/^\d+$/.test(normalized)) {
    try {
      return makeDate(defaultYear, defaultMonth, Number(normalized));
    } catch {
      throw new Error(
        `Nieprawidłowy dzień miesiąca: ${value} dla ${String(defaultYear).padStart(4, "0")}-${String(defaultMonth).padStart(2, "0")}.`,
      );
    }
  }

  if (isIsoDate(normalized)) return normalized;
  throw new Error(
    `Nieprawidłowa data: '${value}'. Użyj dnia (np. 15), daty RRRR-MM-DD albo słowa wczoraj/dzisiaj/jutro.`,
  );
}

function range(start: IsoDate, count: number): IsoDate[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** Ustala uporządkowaną listę dat do wyświetlenia na podstawie opcji CLI. */
export function resolveDates(options: CliOptions, schedule: Schedule, today: IsoDate): IsoDate[] {
  const hasRange = options.od !== undefined || options.do !== undefined;
  const hasAnchor =
    options.dzien !== undefined ||
    options.dni !== undefined ||
    options.przed !== undefined ||
    options.po !== undefined;

  if (options.all && (hasRange || hasAnchor)) {
    throw new Error("Opcji -a/--all nie można łączyć z innymi filtrami dat.");
  }
  if (hasRange && hasAnchor) {
    throw new Error("Opcji --od/--do nie można łączyć z -d/--dzien, liczbą dni ani --przed/--po.");
  }
  if (options.dni !== undefined && (options.przed !== undefined || options.po !== undefined)) {
    throw new Error("Liczby kolejnych dni nie można łączyć z --przed ani --po.");
  }
  if (options.dni !== undefined && options.dni < 1) {
    throw new Error("Liczba dni musi być większa lub równa 1.");
  }
  if (options.przed !== undefined && options.przed < 0) {
    throw new Error("Wartość --przed nie może być ujemna.");
  }
  if (options.po !== undefined && options.po < 0) {
    throw new Error("Wartość --po nie może być ujemna.");
  }

  if (options.all) return sortedDates(schedule);

  const { year, month } = getDefaultYearMonth(schedule, today);
  const parse = (value: string) => parseDateArg(value, year, month, today);

  if (hasRange) {
    const all = sortedDates(schedule);
    const start = options.od !== undefined ? parse(options.od) : all[0]!;
    const end = options.do !== undefined ? parse(options.do) : all[all.length - 1]!;
    if (start > end) {
      throw new Error(`Data początkowa (${start}) jest późniejsza niż końcowa (${end}).`);
    }
    return range(start, diffDays(end, start) + 1);
  }

  if (!hasAnchor) return [addDays(today, -1), today, addDays(today, 1)];

  const anchor = options.dzien !== undefined ? parse(options.dzien) : today;
  if (options.dni !== undefined) return range(anchor, options.dni);

  const before = options.przed ?? 0;
  const after = options.po ?? 0;
  return range(addDays(anchor, -before), before + 1 + after);
}

/** Miesiące do podsumowania dla -s/--statystyki. */
export function resolveStatsMonths(
  options: CliOptions,
  schedule: Schedule,
  today: IsoDate,
): { year: number; month: number }[] {
  if (options.all) return listAvailableMonths(schedule);

  const { year, month } = getDefaultYearMonth(schedule, today);
  const anchor =
    options.dzien !== undefined
      ? parseDateArg(options.dzien, year, month, today)
      : options.od !== undefined
        ? parseDateArg(options.od, year, month, today)
        : null;
  return [anchor ? yearMonthOf(anchor) : { year, month }];
}
