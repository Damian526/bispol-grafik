import { describe, expect, it } from "vitest";
import { parseScheduleCsv } from "./csv";
import { calendarLayout, countsToPlan, emptyPlan, monthFileName, planFromSchedule, planToCsv } from "./panel";

describe("planToCsv / planFromSchedule", () => {
  it("zapisuje plan w formacie dzien,zmiana i pomija dni bez danych", () => {
    const plan = emptyPlan(2027, 2);
    plan[0] = { code: 0 };
    plan[1] = { code: 1 };
    plan[2] = { code: 3 };
    expect(planToCsv(plan)).toBe("dzien,zmiana\n1,W\n2,1\n3,3\n");
  });

  it("zachowuje niestandardowe godziny przy odczycie i zapisie (round-trip)", () => {
    const source = "dzien,zmiana,godziny\n1,1,06:00-18:00\n2,2,\n3,W,\n4,3,10\n";
    const schedule = parseScheduleCsv(source, "2027-02.csv");
    const { plan, skipped } = planFromSchedule(schedule, 2027, 2);
    expect(skipped).toBe(0);
    const csv = planToCsv(plan);
    expect(csv).toBe("dzien,zmiana,godziny\n1,1,06:00–18:00\n2,2,\n3,W,\n4,3,10h\n");
    // wynik daje ten sam grafik po ponownym wczytaniu
    const again = parseScheduleCsv(csv, "2027-02.csv");
    for (const date of Object.keys(schedule)) expect(again[date]!.info).toEqual(schedule[date]!.info);
  });

  it("pomija niestandardowe zmiany i je zlicza", () => {
    const schedule = parseScheduleCsv("dzien,zmiana\n1,urlop\n2,1\n3,\n", "2027-02.csv");
    const { plan, skipped } = planFromSchedule(schedule, 2027, 2);
    expect(skipped).toBe(1);
    expect(plan.slice(0, 3)).toEqual([null, { code: 1 }, null]);
  });

  it("nazwa pliku miesiąca", () => {
    expect(monthFileName(2027, 2)).toBe("2027-02.csv");
  });
});

describe("calendarLayout / countsToPlan", () => {
  it("grudzień 2026 zaczyna się we wtorek: offset 1 (pon) lub 2 (niedz), 5 wierszy", () => {
    expect(calendarLayout(2026, 12, "mon")).toEqual({ offset: 1, days: 31, rows: 5, cols: 7 });
    expect(calendarLayout(2026, 12, "sun")).toEqual({ offset: 2, days: 31, rows: 5, cols: 7 });
  });

  it("sierpień 2026 (sobota, 31 dni) potrzebuje 6 wierszy; override nie zmniejsza", () => {
    expect(calendarLayout(2026, 8, "mon").rows).toBe(6);
    expect(calendarLayout(2026, 8, "mon", 5).rows).toBe(6);
    expect(calendarLayout(2026, 12, "mon", 6).rows).toBe(6);
  });

  it("0 kropek = wolne, 1–3 = zmiana, >3 = puste i podejrzane", () => {
    const layout = calendarLayout(2026, 12, "mon");
    const counts = new Array(35).fill(0);
    counts[layout.offset + 0] = 1; // 1 grudnia
    counts[layout.offset + 1] = 2;
    counts[layout.offset + 2] = 3;
    counts[layout.offset + 3] = 5;
    const { plan, suspicious } = countsToPlan(counts, layout);
    expect(plan).toHaveLength(31);
    expect(plan.slice(0, 5)).toEqual([{ code: 1 }, { code: 2 }, { code: 3 }, null, { code: 0 }]);
    expect(suspicious).toEqual([4]);
  });
});
