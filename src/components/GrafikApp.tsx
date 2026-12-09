"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MONTH_NOMINATIVE, STANDARD_SHIFT_ORDER } from "@/lib/constants";
import {
  addDays,
  daysInMonth,
  makeDate,
  shiftYearMonth,
  todayIso,
  type IsoDate,
} from "@/lib/dates";
import { formatHours } from "@/lib/format";
import { analyzeMonth, listAvailableMonths, sortedDates, type Schedule } from "@/lib/schedule";
import { classifyShift } from "@/lib/shifts";
import type { SourceInfo } from "@/lib/source";
import { Calendar } from "./Calendar";
import { JumpScare } from "./JumpScare";
import { Logo } from "./Logo";
import { Sidebar } from "./Sidebar";
import { SourceDialog } from "./SourceDialog";
import { useClickSound } from "./useClickSound";

interface GrafikAppProps {
  initialSchedule: Schedule;
  initialSource: SourceInfo;
  initialError: string | null;
  today: IsoDate;
  canChangeSource: boolean;
}

interface ApiPayload {
  schedule: Schedule;
  source: SourceInfo;
  error?: string;
}

function pickInitialDate(schedule: Schedule, today: IsoDate): IsoDate {
  if (schedule[today]) return today;
  return sortedDates(schedule)[0] ?? today;
}

export function GrafikApp({ initialSchedule, initialSource, initialError, today: serverToday, canChangeSource }: GrafikAppProps) {
  const [schedule, setSchedule] = useState(initialSchedule);
  const [source, setSource] = useState(initialSource);
  const [error, setError] = useState(initialError);
  const [today, setToday] = useState(serverToday);
  const [selected, setSelected] = useState(() => pickInitialDate(initialSchedule, serverToday));
  const [view, setView] = useState(() => {
    const date = pickInitialDate(initialSchedule, serverToday);
    return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
  });
  const [filter, setFilter] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [scareDate, setScareDate] = useState<IsoDate | null>(null);
  const closeScare = useCallback(() => setScareDate(null), []);
  useClickSound(schedule, selected, setScareDate);

  // Serwer może działać w innej strefie czasowej — „dziś” ustalamy też po stronie przeglądarki.
  useEffect(() => setToday(todayIso()), []);

  const analytics = useMemo(() => analyzeMonth(schedule, view.year, view.month), [schedule, view]);
  const months = useMemo(() => listAvailableMonths(schedule), [schedule]);

  // Filtr znika, gdy wybranej zmiany nie ma w oglądanym miesiącu.
  const activeFilter = filter !== null && analytics.shifts.some((s) => s.shift === filter) ? filter : null;

  const selectDate = useCallback((date: IsoDate) => {
    setSelected(date);
    setView({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });
  }, []);

  const stepDay = useCallback((delta: number) => selectDate(addDays(selected, delta)), [selected, selectDate]);

  const goToMonth = useCallback(
    (year: number, month: number) => {
      const day = Math.min(Number(selected.slice(8, 10)), daysInMonth(year, month));
      setView({ year, month });
      setSelected(makeDate(year, month, day));
    },
    [selected],
  );

  const shiftMonth = useCallback(
    (delta: number) => {
      const next = shiftYearMonth(view.year, view.month, delta);
      goToMonth(next.year, next.month);
    },
    [view, goToMonth],
  );

  const goToday = useCallback(() => {
    const now = todayIso();
    setToday(now);
    selectDate(now);
  }, [selectDate]);

  const applyPayload = useCallback(
    (payload: ApiPayload) => {
      setSchedule(payload.schedule);
      setSource(payload.source);
      setError(null);
      setToday(todayIso());

      const available = listAvailableMonths(payload.schedule);
      const last = available.at(-1);
      if (last && !available.some((m) => m.year === view.year && m.month === view.month)) {
        const day = Math.min(Number(selected.slice(8, 10)), daysInMonth(last.year, last.month));
        setView(last);
        setSelected(makeDate(last.year, last.month, day));
      }
    },
    [view, selected],
  );

  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/schedule", { cache: "no-store" });
      const payload = (await response.json()) as ApiPayload;
      if (!response.ok) throw new Error(payload.error ?? "Nie udało się wczytać grafiku.");
      applyPayload(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [applyPayload]);

  /** Zwraca komunikat błędu albo null, gdy źródło zostało zmienione. */
  const changeSource = useCallback(
    async (path: string): Promise<string | null> => {
      try {
        const response = await fetch("/api/schedule", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path }),
        });
        const payload = (await response.json()) as ApiPayload;
        if (!response.ok) return payload.error ?? "Nie udało się wczytać danych.";
        applyPayload(payload);
        setDialogOpen(false);
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : String(e);
      }
    },
    [applyPayload],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      if (dialogOpen) {
        if (event.key === "Escape") setDialogOpen(false);
        return;
      }

      switch (event.key) {
        case "ArrowLeft":
          stepDay(-1);
          break;
        case "ArrowRight":
          stepDay(1);
          break;
        case "ArrowUp":
          stepDay(-7);
          break;
        case "ArrowDown":
          stepDay(7);
          break;
        case "PageUp":
          shiftMonth(-1);
          break;
        case "PageDown":
          shiftMonth(1);
          break;
        case "Home":
        case "t":
        case "T":
          goToday();
          break;
        case "r":
        case "R":
          void reload();
          break;
        case "Escape":
          if (activeFilter !== null) setFilter(null);
          return;
        default:
          return;
      }
      event.preventDefault();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen, stepDay, shiftMonth, goToday, reload, activeFilter]);

  const chipShifts = [
    ...STANDARD_SHIFT_ORDER.filter((s) => analytics.shifts.some((row) => row.shift === s)),
    ...analytics.shifts
      .map((row) => row.shift)
      .filter((s) => !STANDARD_SHIFT_ORDER.includes(s))
      .sort(),
  ];

  return (
    <div className="app">
      <header className="header-bar">
        <Logo />
        <span className="header-divider" aria-hidden="true" />
        <button
          type="button"
          className="btn btn-icon"
          title="Poprzedni miesiąc (PageUp)"
          aria-label="Poprzedni miesiąc"
          onClick={() => shiftMonth(-1)}
        >
          ‹
        </button>
        <h1 className="month-title" data-testid="month-title">
          {MONTH_NOMINATIVE[view.month]} {view.year}
        </h1>
        <button
          type="button"
          className="btn btn-icon"
          title="Następny miesiąc (PageDown)"
          aria-label="Następny miesiąc"
          onClick={() => shiftMonth(1)}
        >
          ›
        </button>
        <select
          className="month-combo"
          aria-label="Wybierz miesiąc"
          disabled={months.length === 0}
          value={months.findIndex((m) => m.year === view.year && m.month === view.month)}
          onChange={(e) => {
            const m = months[Number(e.target.value)];
            if (m) goToMonth(m.year, m.month);
          }}
        >
          {!months.some((m) => m.year === view.year && m.month === view.month) && (
            <option value={-1} hidden />
          )}
          {months.map((m, i) => (
            <option key={`${m.year}-${m.month}`} value={i}>
              {MONTH_NOMINATIVE[m.month]} {m.year}
            </option>
          ))}
        </select>
        <button type="button" className="btn" title="Przejdź do dzisiaj (Home / T)" onClick={goToday}>
          Dziś
        </button>
        <span className="spacer" />
        <button type="button" className="btn" title="Przeładuj dane (R)" onClick={() => void reload()}>
          Odśwież
        </button>
        <Link className="btn" href="/panel" title="Dodaj grafik z pliku CSV lub ze zdjęcia">
          Panel
        </Link>
        {canChangeSource && (
          <button type="button" className="btn" onClick={() => setDialogOpen(true)}>
            Źródło danych…
          </button>
        )}
      </header>

      <div className="filter-bar" role="toolbar" aria-label="Filtr zmian">
        <button
          type="button"
          className="chip"
          aria-pressed={activeFilter === null}
          onClick={() => setFilter(null)}
        >
          Wszystkie
        </button>
        {chipShifts.map((shift) => {
          const row = analytics.shifts.find((r) => r.shift === shift)!;
          const info = classifyShift(shift);
          const label =
            row.hours > 0
              ? `${info.shortLabel} • ${row.days}d (${formatHours(row.hours)}h)`
              : `${info.shortLabel} • ${row.days}d`;
          return (
            <button
              type="button"
              key={shift}
              className="chip"
              data-shift={info.cssClass}
              aria-pressed={activeFilter === shift}
              onClick={() => setFilter(activeFilter === shift ? null : shift)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <strong>Błąd wczytywania grafiku:</strong> {error}
        </div>
      )}

      <main className="content">
        <Calendar
          year={view.year}
          month={view.month}
          schedule={schedule}
          today={today}
          selected={selected}
          filter={activeFilter}
          onSelect={selectDate}
        />
        <Sidebar
          schedule={schedule}
          selected={selected}
          today={today}
          analytics={analytics}
          source={source}
          onSelect={selectDate}
          onStep={stepDay}
        />
      </main>

      {scareDate && <JumpScare date={scareDate} onClose={closeScare} />}

      {dialogOpen && (
        <SourceDialog currentPath={source.path} onSubmit={changeSource} onClose={() => setDialogOpen(false)} />
      )}
    </div>
  );
}
