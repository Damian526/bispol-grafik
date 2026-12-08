import argparse
import os
import sys
from datetime import date, timedelta
from pathlib import Path

from bispol.models import (
    DEFAULT_DATA_PATH,
    MONTH_ABBR,
    MONTH_NOMINATIVE,
    WEEKDAY_ABBR,
    DayEntry,
    MonthAnalytics,
    Schedule,
    analyze_month,
    classify_shift,
    get_default_year_month,
    list_available_months,
    load_schedule,
    normalize_shift,
)

_RESET = "\033[0m"
_BOLD = "\033[1m"
_DIM = "\033[2m"
_SHIFT_ANSI = {
    "shift-1": "\033[36m",
    "shift-2": "\033[33m",
    "shift-3": "\033[35m",
    "shift-free": "\033[32m",
    "shift-other": "\033[34m",
    "shift-none": "\033[2m",
}


def _colorize(text: str, code: str, use_color: bool) -> str:
    """Wrap text in ANSI escape codes when color output is enabled."""
    if not use_color or not code:
        return text
    return f"{code}{text}{_RESET}"


def _should_use_color(no_color_flag: bool) -> bool:
    """Determine whether ANSI colors should be emitted to stdout."""
    if no_color_flag:
        return False
    if os.environ.get("NO_COLOR"):
        return False
    return sys.stdout.isatty()


def _format_hours(hours: float) -> str:
    """Format hours cleanly as '144h' or '7.5h'."""
    if hours.is_integer():
        return f"{int(hours)}h"
    return f"{hours:.1f}h"


def parse_date_arg(
    value: str, default_year: int, default_month: int, today: date
) -> date:
    """Parse a relative keyword, day-of-month integer, or YYYY-MM-DD date."""
    normalized = value.strip().lower()
    if normalized == "wczoraj":
        return today - timedelta(days=1)
    if normalized in {"dzisiaj", "dzis", "dziś"}:
        return today
    if normalized == "jutro":
        return today + timedelta(days=1)

    if normalized.isdigit():
        day = int(normalized)
        try:
            return date(default_year, default_month, day)
        except ValueError as exc:
            raise ValueError(
                f"Nieprawidłowy dzień miesiąca: {value} "
                f"dla {default_year:04d}-{default_month:02d}."
            ) from exc

    try:
        return date.fromisoformat(normalized)
    except ValueError as exc:
        raise ValueError(
            f"Nieprawidłowa data: '{value}'. "
            "Użyj dnia (np. 15), daty RRRR-MM-DD albo słowa wczoraj/dzisiaj/jutro."
        ) from exc


def build_parser() -> argparse.ArgumentParser:
    """Build and return the CLI argument parser."""
    parser = argparse.ArgumentParser(
        prog="bispol",
        description=(
            "Sprawdza grafik pracy i analizuje godziny zmian. "
            "Domyślnie wyświetla wczoraj, dzisiaj i jutro."
        ),
    )
    parser.add_argument(
        "-d",
        "--dzien",
        type=str,
        dest="dzien",
        metavar="DATA",
        help=(
            "Konkretny dzień (np. 15, 2026-12-15, wczoraj, dzisiaj, jutro) "
            "lub dzień początkowy."
        ),
    )
    parser.add_argument(
        "dni",
        type=int,
        nargs="?",
        default=None,
        help="Liczba kolejnych dni do wyświetlenia od dnia początkowego.",
    )
    parser.add_argument(
        "--przed",
        type=int,
        default=None,
        metavar="N",
        help="Liczba dni przed dniem odniesienia (domyślnie: 0 przy -d).",
    )
    parser.add_argument(
        "--po",
        type=int,
        default=None,
        metavar="N",
        help="Liczba dni po dniu odniesienia (domyślnie: 0 przy -d).",
    )
    parser.add_argument(
        "--od",
        type=str,
        default=None,
        metavar="DATA",
        help="Początek zakresu dat (dzień, RRRR-MM-DD lub wczoraj/dzisiaj/jutro).",
    )
    parser.add_argument(
        "--do",
        type=str,
        default=None,
        metavar="DATA",
        help="Koniec zakresu dat (dzień, RRRR-MM-DD lub wczoraj/dzisiaj/jutro).",
    )
    parser.add_argument(
        "-a",
        "--all",
        "--caly",
        action="store_true",
        dest="all",
        help="Wyświetla cały grafik (lub statystyki wszystkich miesięcy z -s).",
    )
    parser.add_argument(
        "-z",
        "--zmiana",
        type=str,
        default=None,
        metavar="ZMIANA",
        help="Filtruje wiersze do wybranej zmiany (np. 1, 2, 3, W, pierwsza, wolne).",
    )
    parser.add_argument(
        "-s",
        "--statystyki",
        "--stats",
        action="store_true",
        dest="statystyki",
        help="Wyświetla podsumowanie godzin pracy i zmian dla miesiąca (lub wszystkich z -a).",
    )
    parser.add_argument(
        "--plik",
        type=Path,
        default=DEFAULT_DATA_PATH,
        help=(
            "Ścieżka do pliku CSV lub folderu z plikami miesięcznymi CSV "
            f"(domyślnie: {DEFAULT_DATA_PATH})."
        ),
    )
    parser.add_argument(
        "--bez-kolorow",
        "--no-color",
        action="store_true",
        dest="no_color",
        help="Wyłącza kolory ANSI w wyjściu terminala.",
    )
    parser.add_argument(
        "--app",
        action="store_true",
        help="Uruchamia aplikację okienkową (GUI) z kalendarzem zmian.",
    )
    return parser


def resolve_dates(
    args: argparse.Namespace,
    schedule: Schedule,
    today: date,
) -> list[date]:
    """Resolve the ordered list of dates to display based on CLI arguments."""
    has_range = args.od is not None or args.do is not None
    has_anchor = (
        args.dzien is not None
        or args.dni is not None
        or args.przed is not None
        or args.po is not None
    )

    if args.all and (has_range or has_anchor):
        raise ValueError("Opcji -a/--all nie można łączyć z innymi filtrami dat.")
    if has_range and has_anchor:
        raise ValueError(
            "Opcji --od/--do nie można łączyć z -d/--dzien, liczbą dni ani --przed/--po."
        )
    if args.dni is not None and (args.przed is not None or args.po is not None):
        raise ValueError("Liczby kolejnych dni nie można łączyć z --przed ani --po.")
    if args.dni is not None and args.dni < 1:
        raise ValueError("Liczba dni musi być większa lub równa 1.")
    if args.przed is not None and args.przed < 0:
        raise ValueError("Wartość --przed nie może być ujemna.")
    if args.po is not None and args.po < 0:
        raise ValueError("Wartość --po nie może być ujemna.")

    if args.all:
        return sorted(schedule.keys())

    default_year, default_month = get_default_year_month(schedule, today)

    if has_range:
        start = (
            parse_date_arg(args.od, default_year, default_month, today)
            if args.od is not None
            else min(schedule)
        )
        end = (
            parse_date_arg(args.do, default_year, default_month, today)
            if args.do is not None
            else max(schedule)
        )
        if start > end:
            raise ValueError(
                f"Data początkowa ({start.isoformat()}) jest późniejsza niż końcowa ({end.isoformat()})."
            )
        days_count = (end - start).days + 1
        return [start + timedelta(days=i) for i in range(days_count)]

    if not has_anchor:
        return [today - timedelta(days=1), today, today + timedelta(days=1)]

    anchor = (
        parse_date_arg(args.dzien, default_year, default_month, today)
        if args.dzien is not None
        else today
    )

    if args.dni is not None:
        return [anchor + timedelta(days=i) for i in range(args.dni)]

    before = args.przed if args.przed is not None else 0
    after = args.po if args.po is not None else 0
    start = anchor - timedelta(days=before)
    total = before + 1 + after
    return [start + timedelta(days=i) for i in range(total)]


def format_lines(
    dates: list[date],
    schedule: Schedule,
    today: date,
    *,
    use_color: bool = False,
) -> list[str]:
    """Format schedule rows with aligned columns, working hours, and relative tags."""
    rows: list[tuple[date, str, str, str, str, str]] = []
    for d in dates:
        entry: DayEntry | None = schedule.get(d)
        if entry is not None:
            weekday = entry.weekday
            shift = entry.shift
            info = entry.info
        else:
            weekday = WEEKDAY_ABBR[d.weekday()]
            info = classify_shift(None)
            shift = info.canonical

        if d == today - timedelta(days=1):
            tag = "[wczoraj]"
        elif d == today:
            tag = "[dzisiaj]"
        elif d == today + timedelta(days=1):
            tag = "[jutro]"
        else:
            tag = ""

        rows.append((d, weekday, shift, info.hours_range, info.css_class, tag))

    has_tags = any(tag for _, _, _, _, _, tag in rows)
    max_shift_len = max((len(shift) for _, _, shift, _, _, _ in rows), default=0)
    max_hours_len = max((len(hours) for _, _, _, hours, _, _ in rows), default=0)

    lines: list[str] = []
    for d, weekday, shift, hours_range, css_class, tag in rows:
        month_name = MONTH_ABBR[d.month]
        date_col = f"{d.day:2d} {month_name} {d.year}"
        weekday_col = f"({weekday})".ljust(7)

        shift_padded = shift.ljust(max_shift_len)
        shift_colored = _colorize(
            shift_padded, _SHIFT_ANSI.get(css_class, ""), use_color
        )

        if has_tags and tag:
            hours_col = _colorize(hours_range.ljust(max_hours_len), _DIM, use_color)
            tag_code = _BOLD if tag == "[dzisiaj]" else _DIM
            tag_col = _colorize(tag, tag_code, use_color)
            right_col = f"{shift_colored}  {hours_col}  {tag_col}"
        else:
            hours_col = _colorize(hours_range, _DIM, use_color)
            right_col = f"{shift_colored}  {hours_col}"

        lines.append(f"{date_col} {weekday_col} : {right_col}")
    return lines


def format_month_stats(
    analytics: MonthAnalytics,
    *,
    use_color: bool = False,
) -> list[str]:
    """Format monthly working-hours and shift breakdown into aligned lines."""
    month_name = MONTH_NOMINATIVE[analytics.month]
    header = (
        f"=== {month_name} {analytics.year} "
        f"({analytics.days_in_month} dni w miesiącu, "
        f"{analytics.scheduled_days} w grafiku) ==="
    )
    lines: list[str] = [_colorize(header, _BOLD, use_color)]

    summary_rows = [
        ("Dni robocze", str(analytics.working_days)),
        ("Dni wolne", str(analytics.free_days)),
        (
            "Godziny pracy",
            f"{_format_hours(analytics.total_hours)} "
            f"(w tym nocne: {_format_hours(analytics.night_hours)})",
        ),
        ("Pracujące sob/nd", str(analytics.working_weekends)),
        (
            "Najdłuższy ciąg",
            f"praca {analytics.longest_work_streak} dni | "
            f"wolne {analytics.longest_free_streak} dni",
        ),
    ]
    for label, value in summary_rows:
        lines.append(f"  {label:<17}: {value}")

    if analytics.shift_counts:
        lines.append("  Rozkład zmian:")
        max_name_len = max(len(name) for name in analytics.shift_counts)
        for shift_name, count in analytics.shift_counts.items():
            hours = analytics.shift_hours.get(shift_name, 0.0)
            css_class = classify_shift(shift_name).css_class
            colored_name = _colorize(
                shift_name.ljust(max_name_len),
                _SHIFT_ANSI.get(css_class, ""),
                use_color,
            )
            hours_str = _format_hours(hours)
            lines.append(f"    {colored_name} : {count:2d} dni  ({hours_str:>4})")

    return lines


def _resolve_stats_months(
    args: argparse.Namespace,
    schedule: Schedule,
    today: date,
) -> list[tuple[int, int]]:
    """Determine which (year, month) pairs to summarize for -s/--statystyki."""
    if args.all:
        return list_available_months(schedule)

    default_year, default_month = get_default_year_month(schedule, today)
    if args.dzien is not None:
        anchor = parse_date_arg(args.dzien, default_year, default_month, today)
        return [(anchor.year, anchor.month)]
    if args.od is not None:
        start = parse_date_arg(args.od, default_year, default_month, today)
        return [(start.year, start.month)]
    return [(default_year, default_month)]


def main(argv: list[str] | None = None) -> None:
    """CLI entrypoint for bispol."""
    parser = build_parser()
    args = parser.parse_args(argv)

    if not args.plik.exists():
        raise SystemExit(f"Nie znaleziono pliku: {args.plik}")

    schedule = load_schedule(args.plik)
    if not schedule:
        raise SystemExit(f"Plik {args.plik} jest pusty.")

    today = date.today()
    if args.app:
        if args.dzien is not None:
            default_year, default_month = get_default_year_month(schedule, today)
            try:
                initial_date = parse_date_arg(
                    args.dzien, default_year, default_month, today
                )
            except ValueError as exc:
                raise SystemExit(str(exc))
        else:
            initial_date = today if today in schedule else min(schedule)

        from bispol.gui import run_app

        run_app(
            schedule=schedule,
            data_path=args.plik,
            loader=load_schedule,
            initial_date=initial_date,
        )
        return

    use_color = _should_use_color(args.no_color)

    if args.statystyki:
        try:
            months = _resolve_stats_months(args, schedule, today)
        except ValueError as exc:
            raise SystemExit(str(exc))

        for idx, (year, month) in enumerate(months):
            if idx > 0:
                print()
            analytics = analyze_month(schedule, year, month)
            for line in format_month_stats(analytics, use_color=use_color):
                print(line)
        return

    try:
        dates = resolve_dates(args, schedule, today)
    except ValueError as exc:
        raise SystemExit(str(exc))

    if not any(d in schedule for d in dates):
        req_start = dates[0].isoformat()
        req_end = dates[-1].isoformat()
        avail_start = min(schedule).isoformat()
        avail_end = max(schedule).isoformat()
        raise SystemExit(
            f"Brak wpisów dla zakresu {req_start} – {req_end} w pliku {args.plik} "
            f"(dostępny zakres: {avail_start} – {avail_end}). "
            "Użyj -d <dzień> lub -a/--all."
        )

    if args.zmiana is not None:
        target_shift = normalize_shift(args.zmiana)
        dates = [
            d
            for d in dates
            if d in schedule and schedule[d].shift.lower() == target_shift.lower()
        ]
        if not dates:
            print(f"Brak wpisów dla zmiany '{target_shift}' w wybranym zakresie.")
            return

    for line in format_lines(dates, schedule, today, use_color=use_color):
        print(line)


def main_gui() -> None:
    """GUI entrypoint for [project.gui-scripts]."""
    main(["--app"])
