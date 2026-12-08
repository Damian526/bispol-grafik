"use client";

import { WEEKDAY_HEADERS, WEEKDAY_ABBR, MONTH_ABBR } from "@/lib/constants";
import { dayOf, daysInMonth, makeDate, weekdayIndex, type IsoDate } from "@/lib/dates";
import type { DayEntry, Schedule } from "@/lib/schedule";
import { classifyShift } from "@/lib/shifts";

const NO_ENTRY = classifyShift(null);

interface CalendarProps {
  year: number;
  month: number;
  schedule: Schedule;
  today: IsoDate;
  selected: IsoDate;
  filter: string | null;
  onSelect: (date: IsoDate) => void;
}

export function Calendar({ year, month, schedule, today, selected, filter, onSelect }: CalendarProps) {
  const total = daysInMonth(year, month);
  const offset = weekdayIndex(makeDate(year, month, 1));
  const rows = Math.ceil((offset + total) / 7);
  const cells: (IsoDate | null)[] = Array.from({ length: rows * 7 }, (_, i) => {
    const day = i - offset + 1;
    return day >= 1 && day <= total ? makeDate(year, month, day) : null;
  });

  return (
    <div className="calendar">
      <div className="weekday-row">
        {WEEKDAY_HEADERS.map((name, idx) => (
          <div key={name} className="weekday-header" data-weekend={idx >= 5}>
            {name}
          </div>
        ))}
      </div>
      <div className="calendar-grid" style={{ gridTemplateRows: `repeat(${rows}, 1fr)` }}>
        {cells.map((date, i) =>
          date === null ? (
            <div key={`empty-${i}`} className="empty-tile" />
          ) : (
            <DayTile
              key={date}
              date={date}
              entry={schedule[date]}
              isToday={date === today}
              isSelected={date === selected}
              isDimmed={filter !== null && schedule[date]?.shift !== filter}
              onSelect={onSelect}
            />
          ),
        )}
      </div>
    </div>
  );
}

interface DayTileProps {
  date: IsoDate;
  entry: DayEntry | undefined;
  isToday: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  onSelect: (date: IsoDate) => void;
}

function DayTile({ date, entry, isToday, isSelected, isDimmed, onSelect }: DayTileProps) {
  const info = entry?.info ?? NO_ENTRY;
  const weekend = weekdayIndex(date) >= 5;
  return (
    <button
      type="button"
      className="day-tile"
      data-date={date}
      data-selected={isSelected}
      data-dimmed={isDimmed}
      aria-pressed={isSelected}
      aria-label={`${dayOf(date)} ${MONTH_ABBR[Number(date.slice(5, 7))]} (${WEEKDAY_ABBR[weekdayIndex(date)]}): ${info.shortLabel}`}
      onClick={() => onSelect(date)}
    >
      <span className="tile-top">
        <span className="day-number" data-weekend={weekend} data-dimmed={isDimmed}>
          {dayOf(date)}
        </span>
        {isToday && <span className="today-badge">DZIŚ</span>}
      </span>
      <span className="pill pill-small" data-shift={info.cssClass} data-dimmed={isDimmed}>
        {entry ? info.shortLabel : "—"}
      </span>
      <span className="day-hours" data-dimmed={isDimmed}>
        {entry ? info.hoursRange : "—"}
      </span>
    </button>
  );
}
