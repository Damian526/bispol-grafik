import { describe, expect, it } from "vitest";
import { addDays, daysInMonth, diffDays, makeDate, parseIso, shiftYearMonth, weekdayIndex } from "./dates";

describe("dates", () => {
  it("liczy dni w miesiącu, w tym luty w roku przestępnym", () => {
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
  });

  it("waliduje daty", () => {
    expect(makeDate(2026, 12, 5)).toBe("2026-12-05");
    expect(() => makeDate(2027, 2, 29)).toThrow(RangeError);
    expect(parseIso("2026-13-01")).toBeNull();
    expect(parseIso("2026-1-01")).toBeNull();
  });

  it("dodaje dni przez granice miesięcy i lat", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(diffDays("2026-12-15", "2026-12-12")).toBe(3);
  });

  it("zwraca dzień tygodnia od poniedziałku", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0); // poniedziałek
    expect(weekdayIndex("2026-12-13")).toBe(6); // niedziela
  });

  it("przesuwa miesiące", () => {
    expect(shiftYearMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftYearMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
    expect(shiftYearMonth(2026, 1, -13)).toEqual({ year: 2024, month: 12 });
  });
});
