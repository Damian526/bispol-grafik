import { existsSync } from "node:fs";
import { todayIso, type IsoDate } from "../lib/dates";
import { analyzeMonth, sortedDates } from "../lib/schedule";
import { normalizeShift } from "../lib/shifts";
import { defaultDataPath, loadSchedule } from "../lib/source";
import {
  CliError,
  HELP_TEXT,
  parseCliArgs,
  resolveDates,
  resolveStatsMonths,
} from "./args";
import { formatLines, formatMonthStats } from "./format";

export interface CliIo {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
  /** Czy stdout to terminal (kolory ANSI włączone tylko wtedy). */
  isTTY: boolean;
  env: Record<string, string | undefined>;
  today: IsoDate;
  defaultPath: string;
}

export function defaultIo(): CliIo {
  return {
    stdout: (line) => console.log(line),
    stderr: (line) => console.error(line),
    isTTY: Boolean(process.stdout.isTTY),
    env: process.env,
    today: todayIso(),
    defaultPath: defaultDataPath(),
  };
}

/** Uruchamia CLI i zwraca kod wyjścia (0 = sukces). */
export function runCli(argv: string[], io: CliIo = defaultIo()): number {
  try {
    execute(argv, io);
    return 0;
  } catch (error) {
    if (error instanceof CliError) {
      io.stderr(error.message);
      return error.exitCode;
    }
    io.stderr(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function execute(argv: string[], io: CliIo): void {
  const options = parseCliArgs(argv, io.defaultPath);
  if (options.help) {
    io.stdout(HELP_TEXT.trimEnd());
    return;
  }

  if (!existsSync(options.plik)) throw new CliError(`Nie znaleziono pliku: ${options.plik}`);
  const schedule = loadSchedule(options.plik);
  const all = sortedDates(schedule);
  if (all.length === 0) throw new CliError(`Plik ${options.plik} jest pusty.`);

  const today = io.today;
  const useColor = !options.noColor && !io.env.NO_COLOR && io.isTTY;

  try {
    if (options.statystyki) {
      resolveStatsMonths(options, schedule, today).forEach(({ year, month }, index) => {
        if (index > 0) io.stdout("");
        for (const line of formatMonthStats(analyzeMonth(schedule, year, month), useColor)) io.stdout(line);
      });
      return;
    }

    let dates = resolveDates(options, schedule, today);

    if (!dates.some((d) => schedule[d])) {
      throw new Error(
        `Brak wpisów dla zakresu ${dates[0]} – ${dates[dates.length - 1]} w pliku ${options.plik} ` +
          `(dostępny zakres: ${all[0]} – ${all[all.length - 1]}). Użyj -d <dzień> lub -a/--all.`,
      );
    }

    if (options.zmiana !== undefined) {
      const target = normalizeShift(options.zmiana);
      dates = dates.filter((d) => schedule[d]?.shift.toLowerCase() === target.toLowerCase());
      if (dates.length === 0) {
        io.stdout(`Brak wpisów dla zmiany '${target}' w wybranym zakresie.`);
        return;
      }
    }

    for (const line of formatLines(dates, schedule, today, useColor)) io.stdout(line);
  } catch (error) {
    // Błędy walidacji dat i zakresów to błędy użytkownika, nie awarie programu.
    if (error instanceof CliError) throw error;
    throw new CliError(error instanceof Error ? error.message : String(error));
  }
}
