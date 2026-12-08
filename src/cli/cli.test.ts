import { describe, expect, it } from "vitest";
import { defaultDataPath, loadSchedule } from "../lib/source";
import { analyzeMonth } from "../lib/schedule";
import { parseCliArgs, parseDateArg, resolveDates } from "./args";
import { formatLines, formatMonthStats } from "./format";
import { runCli, type CliIo } from "./run";

const TODAY = "2026-12-15";
const schedule = loadSchedule(defaultDataPath());
const opts = (...argv: string[]) => parseCliArgs(argv, defaultDataPath());

function run(...argv: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    stdout: (l) => out.push(l),
    stderr: (l) => err.push(l),
    isTTY: false,
    env: {},
    today: TODAY,
    defaultPath: defaultDataPath(),
  };
  const code = runCli(argv, io);
  return { code, out: out.join("\n"), err: err.join("\n") };
}

describe("argumenty CLI", () => {
  it("parsuje daty względne, dni miesiąca i RRRR-MM-DD", () => {
    expect(parseDateArg("15", 2026, 12, TODAY)).toBe("2026-12-15");
    expect(parseDateArg("2026-12-20", 2026, 12, TODAY)).toBe("2026-12-20");
    expect(parseDateArg("wczoraj", 2026, 12, TODAY)).toBe("2026-12-14");
    expect(parseDateArg("dzisiaj", 2026, 12, TODAY)).toBe("2026-12-15");
    expect(parseDateArg("jutro", 2026, 12, TODAY)).toBe("2026-12-16");
    expect(() => parseDateArg("32", 2026, 12, TODAY)).toThrow(/Nieprawidłowy dzień/);
    expect(() => parseDateArg("abc", 2026, 12, TODAY)).toThrow(/Nieprawidłowa data/);
  });

  it("wyznacza zakresy dat", () => {
    expect(resolveDates(opts(), schedule, TODAY)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
    expect(resolveDates(opts("-d", "10", "3"), schedule, TODAY)).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(resolveDates(opts("--od", "2026-12-01", "--do", "2026-12-03"), schedule, TODAY)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(resolveDates(opts("-d", "10", "--przed", "1", "--po", "1"), schedule, TODAY)).toHaveLength(3);
    expect(resolveDates(opts("-a"), schedule, TODAY).length).toBeGreaterThanOrEqual(31);
  });

  it("odrzuca sprzeczne opcje", () => {
    expect(() => resolveDates(opts("-a", "-d", "5"), schedule, TODAY)).toThrow(/-a/);
    expect(() => resolveDates(opts("--od", "1", "-d", "5"), schedule, TODAY)).toThrow(/--od/);
    expect(() => resolveDates(opts("--przed", "-1"), schedule, TODAY)).toThrow();
  });

  it("obsługuje aliasy długich opcji", () => {
    expect(opts("--caly").all).toBe(true);
    expect(opts("--stats").statystyki).toBe(true);
    expect(opts("--no-color").noColor).toBe(true);
  });
});

describe("formatowanie", () => {
  it("formatuje wiersze ze znacznikami", () => {
    const text = formatLines(["2026-12-14", "2026-12-15", "2026-12-16"], schedule, TODAY).join("\n");
    expect(text).toContain("[wczoraj]");
    expect(text).toContain("[dzisiaj]");
    expect(text).toContain("[jutro]");
    expect(text).toContain("22:00–06:00");
  });

  it("formatuje statystyki", () => {
    const text = formatMonthStats(analyzeMonth(schedule, 2026, 12)).join("\n");
    expect(text).toContain("144h");
    expect(text).toContain("nocne: 40h");
  });

  it("koloruje tylko na życzenie", () => {
    expect(formatLines(["2026-12-15"], schedule, TODAY, true)[0]).toContain("\u001b[");
    expect(formatLines(["2026-12-15"], schedule, TODAY, false)[0]).not.toContain("\u001b[");
  });
});

describe("runCli", () => {
  it("filtruje po zmianie", () => {
    const { code, out } = run("--od", "2026-12-01", "--do", "2026-12-05", "-z", "1", "--bez-kolorow");
    expect(code).toBe(0);
    expect(out).toContain("1 gru 2026");
    expect(out).toContain("pierwsza zmiana");
    expect(out).not.toContain("2 gru 2026");
  });

  it("wypisuje statystyki miesiąca i wszystkich miesięcy", () => {
    expect(run("-d", "2026-12-15", "-s", "--bez-kolorow").out).toContain("144h");
    const all = run("-a", "-s", "--bez-kolorow").out;
    expect(all).toContain("Grudzień 2026");
    expect(all).toContain("Styczeń 2027");
  });

  it("zwraca kod błędu dla złych danych wejściowych", () => {
    const missing = run("--plik", "/nonexistent/path/missing.csv");
    expect(missing.code).not.toBe(0);
    expect(missing.err).toContain("Nie znaleziono pliku");

    const badRange = run("--od", "2026-12-10", "--do", "2026-12-05");
    expect(badRange.code).toBe(1);
    expect(badRange.err).toContain("późniejsza");

    expect(run("--nieznana").code).toBe(2);
    expect(run("-d", "2031-01-01").err).toContain("Brak wpisów");
  });

  it("pokazuje pomoc", () => {
    const { code, out } = run("--help");
    expect(code).toBe(0);
    expect(out).toContain("użycie: bispol");
  });
});
