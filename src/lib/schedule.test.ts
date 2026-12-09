import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseScheduleCsv } from "./csv";
import {
  analyzeMonth,
  formatRelativeDay,
  getDefaultYearMonth,
  getNextShiftChange,
  getShiftStreak,
  listAvailableMonths,
} from "./schedule";
import { classifyShift, normalizeShift, parseHoursSpec } from "./shifts";
import { soundForDay } from "./sounds";
import { defaultDataPath, loadSchedule } from "./source";

describe("normalizacja zmian i godzin", () => {
  it("normalizuje aliasy zmian", () => {
    expect(normalizeShift("1")).toBe("pierwsza zmiana");
    expect(normalizeShift("I")).toBe("pierwsza zmiana");
    expect(normalizeShift("1. zmiana")).toBe("pierwsza zmiana");
    expect(normalizeShift("2")).toBe("druga zmiana");
    expect(normalizeShift("II")).toBe("druga zmiana");
    expect(normalizeShift("3")).toBe("trzecia zmiana");
    expect(normalizeShift("III")).toBe("trzecia zmiana");
    expect(normalizeShift("W")).toBe("wolne");
    expect(normalizeShift("0")).toBe("wolne");
    expect(normalizeShift("-")).toBe("wolne");
    expect(normalizeShift("Szkolenie")).toBe("Szkolenie");
    expect(normalizeShift("constructor")).toBe("constructor");
  });

  it("parsuje specyfikację godzin", () => {
    expect(parseHoursSpec("06:00-18:00")).toEqual({ hoursRange: "06:00–18:00", hours: 12, isNight: false });
    expect(parseHoursSpec("22:00-06:00")).toEqual({ hoursRange: "22:00–06:00", hours: 8, isNight: true });
    expect(parseHoursSpec("10h")).toEqual({ hoursRange: "10h", hours: 10, isNight: false });
    expect(parseHoursSpec("7.5")).toEqual({ hoursRange: "7.5h", hours: 7.5, isNight: false });
    expect(parseHoursSpec("7,5h").hours).toBe(7.5);
    expect(() => parseHoursSpec("25:00-26:00")).toThrow();
    expect(() => parseHoursSpec("abc")).toThrow();
  });

  it("klasyfikuje zmiany", () => {
    const s1 = classifyShift("1");
    expect(s1).toMatchObject({ canonical: "pierwsza zmiana", hours: 8, isWorking: true, isNight: false });
    expect(s1.hoursRange).toBe("06:00–14:00");
    expect(classifyShift("3").isNight).toBe(true);
    expect(classifyShift("W")).toMatchObject({ isWorking: false, hours: 0 });
    expect(classifyShift(null)).toMatchObject({ canonical: "brak danych", cssClass: "shift-none" });
    expect(classifyShift("Szkolenie", "08:00-16:00")).toMatchObject({
      canonical: "Szkolenie",
      hours: 8,
      isWorking: true,
    });
    // liczba godzin bez zakresu zachowuje flagę nocnej zmiany
    expect(classifyShift("3", "10h").isNight).toBe(true);
  });
});

describe("wczytywanie CSV i analityka", () => {
  const schedule = loadSchedule(defaultDataPath());

  it("liczy statystyki grudnia 2026", () => {
    expect(listAvailableMonths(schedule)).toContainEqual({ year: 2026, month: 12 });
    const a = analyzeMonth(schedule, 2026, 12);
    expect(a).toMatchObject({
      daysInMonth: 31,
      scheduledDays: 31,
      workingDays: 18,
      freeDays: 13,
      totalHours: 144,
      nightHours: 40,
      longestWorkStreak: 7,
      longestFreeStreak: 9,
    });
    expect(a.shifts).toEqual([
      { shift: "pierwsza zmiana", days: 6, hours: 48 },
      { shift: "druga zmiana", days: 7, hours: 56 },
      { shift: "trzecia zmiana", days: 5, hours: 40 },
      { shift: "wolne", days: 13, hours: 0 },
    ]);
  });

  it("obsługuje różne formaty CSV i scala katalog", () => {
    const dir = mkdtempSync(join(tmpdir(), "bispol-"));
    try {
      writeFileSync(join(dir, "2027-01.csv"), "dzien,zmiana,godziny\n1,1,06:00-18:00\n2,W,\n\n");
      writeFileSync(join(dir, "custom.csv"), "data,zmiana\n2027-02-01,2\n");
      writeFileSync(join(dir, "legacy.csv"), "﻿data,dzien,dzien_tygodnia,zmiana\r\n2027-02-02,2,WT,3\r\n");

      const s1 = parseScheduleCsv("dzien,zmiana,godziny\n1,1,06:00-18:00\n2,W,\n", "2027-01.csv");
      expect(s1["2027-01-01"]!.info.hours).toBe(12);
      expect(s1["2027-01-01"]!.info.hoursRange).toBe("06:00–18:00");
      expect(s1["2027-01-02"]!.shift).toBe("wolne");

      const merged = loadSchedule(dir);
      expect(Object.keys(merged)).toHaveLength(4);
      expect(merged["2027-02-01"]!.shift).toBe("druga zmiana");
      expect(merged["2027-02-02"]!.shift).toBe("trzecia zmiana");
      expect(merged["2027-02-02"]!.weekday).toBe("WT");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("zgłasza czytelne błędy CSV", () => {
    expect(() => parseScheduleCsv("dzien,x\n1,2\n", "2027-01.csv")).toThrow(/zmiana/);
    expect(() => parseScheduleCsv("zmiana\n1\n", "2027-01.csv")).toThrow(/data.*dzien/);
    expect(() => parseScheduleCsv("dzien,zmiana\n1,1\n", "grafik.csv")).toThrow(/nazwy pliku/);
    expect(() => parseScheduleCsv("dzien,zmiana\n31,1\n", "2027-02.csv")).toThrow(/Nieprawidłowa data/);
    expect(() => parseScheduleCsv("data,zmiana\n2027-2-1,1\n", "x.csv")).toThrow(/RRRR-MM-DD/);
  });

  it("liczy serie, kolejną zmianę i daty względne", () => {
    expect(formatRelativeDay("2026-12-15", "2026-12-15")).toBe("Dzisiaj");
    expect(formatRelativeDay("2026-12-16", "2026-12-15")).toBe("Jutro");
    expect(formatRelativeDay("2026-12-14", "2026-12-15")).toBe("Wczoraj");
    expect(formatRelativeDay("2026-12-18", "2026-12-15")).toBe("za 3 dni");
    expect(formatRelativeDay("2026-12-12", "2026-12-15")).toBe("3 dni temu");

    expect(getShiftStreak(schedule, "2026-12-05")).toEqual({
      index: 2,
      total: 3,
      start: "2026-12-04",
      end: "2026-12-06",
    });
    expect(getShiftStreak(schedule, "2030-01-01")).toBeNull();

    const next = getNextShiftChange(schedule, "2026-12-05");
    expect(next?.date).toBe("2026-12-07");
    expect(next?.entry.shift).toBe("wolne");

    expect(getDefaultYearMonth(schedule, "2026-12-15")).toEqual({ year: 2026, month: 12 });
    expect(getDefaultYearMonth(schedule, "2030-05-01")).toEqual({ year: 2027, month: 1 });
  });
});

describe("dźwięki kliknięć", () => {
  const schedule = loadSchedule(defaultDataPath());
  const sound = (date: string) => soundForDay(date, schedule[date]);

  it("SEREK (3. zmiana w weekend), JUMPSCARE (3. zmiana w tygodniu), ZBYNIOOO (wolne)", () => {
    expect(sound("2026-12-05")).toBe("serek"); // sobota, 3. zmiana
    expect(sound("2026-12-06")).toBe("serek"); // niedziela, 3. zmiana
    expect(sound("2026-12-14")).toBe("jumpscare"); // poniedziałek, 3. zmiana
    expect(sound("2026-12-04")).toBe("jumpscare"); // piątek, 3. zmiana
    expect(sound("2026-12-07")).toBe("zbyniooo"); // wolne
    expect(sound("2026-12-26")).toBe("zbyniooo"); // wolne w sobotę
    expect(sound("2026-12-09")).toBeNull(); // 1. zmiana
    expect(sound("2030-01-01")).toBeNull(); // brak danych
  });
});
