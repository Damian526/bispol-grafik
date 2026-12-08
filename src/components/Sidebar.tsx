"use client";

import { MONTH_ABBR, MONTH_GENITIVE, WEEKDAY_ABBR, WEEKDAY_FULL } from "@/lib/constants";
import { addDays, dayOf, weekdayIndex, type IsoDate } from "@/lib/dates";
import { formatHours } from "@/lib/format";
import {
  formatRelativeDay,
  getNextShiftChange,
  getShiftStreak,
  type MonthAnalytics,
  type Schedule,
} from "@/lib/schedule";
import { classifyShift } from "@/lib/shifts";
import type { SourceInfo } from "@/lib/source";

const NO_ENTRY = classifyShift(null);
const monthOf = (date: IsoDate) => Number(date.slice(5, 7));

interface SidebarProps {
  schedule: Schedule;
  selected: IsoDate;
  today: IsoDate;
  analytics: MonthAnalytics;
  source: SourceInfo;
  onSelect: (date: IsoDate) => void;
  onStep: (days: number) => void;
}

export function Sidebar({ schedule, selected, today, analytics, source, onSelect, onStep }: SidebarProps) {
  return (
    <aside className="sidebar">
      <SelectedCard schedule={schedule} selected={selected} today={today} onStep={onStep} />
      <NearbyCard schedule={schedule} selected={selected} onSelect={onSelect} />
      <AnalyticsCard analytics={analytics} source={source} />
    </aside>
  );
}

function SelectedCard({
  schedule,
  selected,
  today,
  onStep,
}: Pick<SidebarProps, "schedule" | "selected" | "today" | "onStep">) {
  const entry = schedule[selected];
  const info = entry?.info ?? NO_ENTRY;
  const streak = getShiftStreak(schedule, selected);
  const next = getNextShiftChange(schedule, selected);

  let hoursText: string;
  if (!entry) hoursText = "Brak danych w grafiku";
  else if (info.isWorking) hoursText = `Godziny: ${info.hoursRange} (${formatHours(info.hours)} godz.)`;
  else hoursText = "Dzień wolny (0 godz.)";

  return (
    <section className="card" aria-label="Wybrany dzień">
      <div className="card-head">
        <h2 className="section-title">WYBRANY DZIEŃ</h2>
        <span className="relative-badge">{formatRelativeDay(selected, today)}</span>
      </div>
      <div className="selected-date">
        {WEEKDAY_FULL[weekdayIndex(selected)]}, {dayOf(selected)} {MONTH_GENITIVE[monthOf(selected)]}{" "}
        {selected.slice(0, 4)}
      </div>
      <div className="pill pill-large" data-shift={info.cssClass}>
        {info.shortLabel}
      </div>
      <div className="hours-box">{hoursText}</div>
      <div className="meta">{streak ? `Seria: dzień ${streak.index} z ${streak.total}` : "Seria: —"}</div>
      <div className="meta">
        {next
          ? `Następnie: ${next.entry.info.shortLabel} od ${dayOf(next.date)} ${MONTH_ABBR[monthOf(next.date)]}`
          : "Następnie: brak zmian w grafiku"}
      </div>
      <div className="nav-row">
        <button type="button" className="btn" onClick={() => onStep(-1)}>
          ← Poprzedni
        </button>
        <button type="button" className="btn" onClick={() => onStep(1)}>
          Następny →
        </button>
      </div>
    </section>
  );
}

function NearbyCard({
  schedule,
  selected,
  onSelect,
}: Pick<SidebarProps, "schedule" | "selected" | "onSelect">) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(selected, i - 2));
  return (
    <section className="card" aria-label="W pobliżu">
      <h2 className="section-title">W POBLIŻU</h2>
      <div className="nearby-list">
        {dates.map((date) => {
          const entry = schedule[date];
          const info = entry?.info ?? NO_ENTRY;
          return (
            <button
              type="button"
              key={date}
              className="nearby-row"
              data-date={date}
              data-selected={date === selected}
              onClick={() => onSelect(date)}
            >
              <span className="nearby-date">
                {dayOf(date)} {MONTH_ABBR[monthOf(date)]}
              </span>
              <span className="nearby-weekday">{WEEKDAY_ABBR[weekdayIndex(date)]}</span>
              <span className="nearby-hours">{entry ? info.hoursRange : "—"}</span>
              <span className="pill pill-nearby" data-shift={info.cssClass}>
                {entry ? info.shortLabel : "—"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AnalyticsCard({ analytics, source }: { analytics: MonthAnalytics; source: SourceInfo }) {
  return (
    <section className="card" aria-label="Analiza miesiąca">
      <h2 className="section-title">ANALIZA MIESIĄCA</h2>
      <div className="metric" data-testid="analytics-hours">
        Czas pracy: {formatHours(analytics.totalHours)} godz. (w tym {formatHours(analytics.nightHours)}h
        nocnych)
      </div>
      <div className="metric" data-testid="analytics-days">
        Dni: {analytics.workingDays} rob. / {analytics.freeDays} wol.
      </div>
      <div className="meta">Sob./niedz. pracujące: {analytics.workingWeekends}</div>
      <div className="subtle">
        Najdłuższa seria: {analytics.longestWorkStreak}d pracy / {analytics.longestFreeStreak}d wol.
      </div>
      <div className="source-label">
        {source.isDirectory ? `Folder: ${source.name}/ (${source.fileCount} plik.)` : `Plik: ${source.name}`}
      </div>
    </section>
  );
}
