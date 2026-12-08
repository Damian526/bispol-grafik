"""Modele danych, parser CSV oraz analityka grafiku zmian."""

import calendar
import csv
import re
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
_ROOT_CSV_DIR = PROJECT_ROOT / "csv"
DEFAULT_DATA_PATH = _ROOT_CSV_DIR if _ROOT_CSV_DIR.exists() else Path.cwd() / "csv"

MONTH_NOMINATIVE: dict[int, str] = {
    1: "Styczeń",
    2: "Luty",
    3: "Marzec",
    4: "Kwiecień",
    5: "Maj",
    6: "Czerwiec",
    7: "Lipiec",
    8: "Sierpień",
    9: "Wrzesień",
    10: "Październik",
    11: "Listopad",
    12: "Grudzień",
}

MONTH_GENITIVE: dict[int, str] = {
    1: "stycznia",
    2: "lutego",
    3: "marca",
    4: "kwietnia",
    5: "maja",
    6: "czerwca",
    7: "lipca",
    8: "sierpnia",
    9: "września",
    10: "października",
    11: "listopada",
    12: "grudnia",
}

MONTH_ABBR: dict[int, str] = {
    1: "sty",
    2: "lut",
    3: "mar",
    4: "kwi",
    5: "maj",
    6: "cze",
    7: "lip",
    8: "sie",
    9: "wrz",
    10: "paź",
    11: "lis",
    12: "gru",
}

WEEKDAY_FULL: dict[int, str] = {
    0: "Poniedziałek",
    1: "Wtorek",
    2: "Środa",
    3: "Czwartek",
    4: "Piątek",
    5: "Sobota",
    6: "Niedziela",
}

WEEKDAY_ABBR: dict[int, str] = {
    0: "PON",
    1: "WT",
    2: "ŚR",
    3: "CZW",
    4: "PT",
    5: "SOB",
    6: "NIEDZ",
}

WEEKDAY_HEADERS: list[str] = ["PON", "WT", "ŚR", "CZW", "PT", "SOB", "NIEDZ"]

STANDARD_SHIFT_ORDER: list[str] = [
    "pierwsza zmiana",
    "druga zmiana",
    "trzecia zmiana",
    "wolne",
]

_SHIFT_ALIASES: dict[str, str] = {
    "1": "pierwsza zmiana",
    "i": "pierwsza zmiana",
    "1 zmiana": "pierwsza zmiana",
    "1. zmiana": "pierwsza zmiana",
    "pierwsza": "pierwsza zmiana",
    "pierwsza zmiana": "pierwsza zmiana",
    "2": "druga zmiana",
    "ii": "druga zmiana",
    "2 zmiana": "druga zmiana",
    "2. zmiana": "druga zmiana",
    "druga": "druga zmiana",
    "druga zmiana": "druga zmiana",
    "3": "trzecia zmiana",
    "iii": "trzecia zmiana",
    "3 zmiana": "trzecia zmiana",
    "3. zmiana": "trzecia zmiana",
    "trzecia": "trzecia zmiana",
    "trzecia zmiana": "trzecia zmiana",
    "w": "wolne",
    "0": "wolne",
    "-": "wolne",
    "wolne": "wolne",
}

_TIME_RANGE_RE = re.compile(r"^\s*(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*$")
_NUMERIC_HOURS_RE = re.compile(r"^\s*(\d+(?:[.,]\d+)?)\s*[hH]?\s*$")
_FILENAME_YM_RE = re.compile(r"(\d{4})[-_](\d{2})")


@dataclass(slots=True, frozen=True)
class ShiftInfo:
    """Metadane pojedynczej zmiany."""

    canonical: str
    short_label: str
    css_class: str
    hours_range: str
    hours: float
    is_working: bool
    is_night: bool


@dataclass(slots=True, frozen=True)
class DayEntry:
    """Wpis grafiku dla pojedynczego dnia."""

    entry_date: date
    weekday: str
    shift: str
    info: ShiftInfo


@dataclass(slots=True, frozen=True)
class MonthAnalytics:
    """Podsumowanie statystyczne wybranego miesiąca."""

    year: int
    month: int
    days_in_month: int
    scheduled_days: int
    working_days: int
    free_days: int
    total_hours: float
    night_hours: float
    working_weekends: int
    longest_work_streak: int
    longest_free_streak: int
    shift_counts: dict[str, int]
    shift_hours: dict[str, float]


type Schedule = dict[date, DayEntry]

_DEFAULT_SHIFTS: dict[str, ShiftInfo] = {
    "pierwsza zmiana": ShiftInfo(
        canonical="pierwsza zmiana",
        short_label="1. zmiana",
        css_class="shift-1",
        hours_range="07:00–15:00",
        hours=8.0,
        is_working=True,
        is_night=False,
    ),
    "druga zmiana": ShiftInfo(
        canonical="druga zmiana",
        short_label="2. zmiana",
        css_class="shift-2",
        hours_range="15:00–23:00",
        hours=8.0,
        is_working=True,
        is_night=False,
    ),
    "trzecia zmiana": ShiftInfo(
        canonical="trzecia zmiana",
        short_label="3. zmiana",
        css_class="shift-3",
        hours_range="23:00–07:00",
        hours=8.0,
        is_working=True,
        is_night=True,
    ),
    "wolne": ShiftInfo(
        canonical="wolne",
        short_label="Wolne",
        css_class="shift-free",
        hours_range="—",
        hours=0.0,
        is_working=False,
        is_night=False,
    ),
}

_NONE_SHIFT = ShiftInfo(
    canonical="brak danych",
    short_label="Brak danych",
    css_class="shift-none",
    hours_range="—",
    hours=0.0,
    is_working=False,
    is_night=False,
)


def normalize_shift(value: str) -> str:
    """Normalizuje nazwę lub skrót zmiany do postaci kanonicznej."""
    stripped = value.strip()
    collapsed = " ".join(stripped.split()).lower()
    return _SHIFT_ALIASES.get(collapsed, stripped)


def parse_hours_spec(spec: str) -> tuple[str, float, bool]:
    """Parsuje opcjonalną specyfikację godzin (zakres HH:MM–HH:MM lub liczbę godzin)."""
    if match := _TIME_RANGE_RE.match(spec):
        sh, sm, eh, em = (int(group) for group in match.groups())
        if not (0 <= sh <= 23 and 0 <= sm <= 59 and 0 <= eh <= 24 and 0 <= em <= 59):
            raise ValueError(f"Nieprawidłowa godzina w zakresie: {spec!r}")
        if eh == 24 and em != 0:
            raise ValueError(f"Nieprawidłowa godzina końcowa: {spec!r}")

        start_minutes = sh * 60 + sm
        end_minutes = eh * 60 + em
        wrapped = end_minutes <= start_minutes
        if wrapped:
            end_minutes += 24 * 60

        hours = round((end_minutes - start_minutes) / 60.0, 2)
        hours_range = f"{sh:02d}:{sm:02d}–{eh:02d}:{em:02d}"
        is_night = wrapped or sh >= 22 or sh < 6
        return hours_range, hours, is_night

    if match := _NUMERIC_HOURS_RE.match(spec):
        hours = float(match.group(1).replace(",", "."))
        label = f"{int(hours)}h" if hours.is_integer() else f"{hours:g}h"
        return label, hours, False

    raise ValueError(f"Nieprawidłowy format godzin: {spec!r}")


def classify_shift(
    shift_text: str | None,
    custom_hours: str | None = None,
) -> ShiftInfo:
    """Klasyfikuje zmianę i zwraca pełne metadane ShiftInfo."""
    if shift_text is None or not shift_text.strip():
        return _NONE_SHIFT

    canonical = normalize_shift(shift_text)
    base = _DEFAULT_SHIFTS.get(canonical)
    if base is None:
        base = ShiftInfo(
            canonical=canonical,
            short_label=canonical,
            css_class="shift-other",
            hours_range="—",
            hours=0.0,
            is_working=False,
            is_night=False,
        )

    if custom_hours is None or not custom_hours.strip():
        return base

    hours_range, hours, parsed_night = parse_hours_spec(custom_hours)
    is_working = hours > 0
    is_night = parsed_night or (
        base.is_night and is_working and ":" not in custom_hours
    )
    return ShiftInfo(
        canonical=base.canonical,
        short_label=base.short_label,
        css_class=base.css_class,
        hours_range=hours_range,
        hours=hours,
        is_working=is_working,
        is_night=is_night,
    )


def _infer_year_month_from_filename(csv_path: Path) -> tuple[int, int]:
    """Wyciąga rok i miesiąc z nazwy pliku (np. 2026-12.csv lub 2026_12.csv)."""
    match = _FILENAME_YM_RE.search(csv_path.stem)
    if not match:
        raise ValueError(
            f"Nie można odczytać roku i miesiąca z nazwy pliku: {csv_path.name}"
        )
    return int(match.group(1)), int(match.group(2))


def load_schedule_file(csv_path: Path) -> Schedule:
    """Wczytuje pojedynczy plik CSV z grafikiem zmian."""
    schedule: Schedule = {}
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None:
            return schedule

        field_map = {
            name.strip().lower(): name
            for name in reader.fieldnames
            if name and name.strip()
        }
        if "zmiana" not in field_map:
            raise ValueError(f"Brak kolumny 'zmiana' w pliku: {csv_path}")

        has_data = "data" in field_map
        has_dzien = "dzien" in field_map
        if not has_data and not has_dzien:
            raise ValueError(
                f"Plik {csv_path} musi zawierać kolumnę 'data' lub 'dzien'."
            )

        inferred_ym: tuple[int, int] | None = None
        if not has_data:
            inferred_ym = _infer_year_month_from_filename(csv_path)

        hours_col = field_map.get("godziny")
        shift_col = field_map["zmiana"]
        data_col = field_map.get("data")
        dzien_col = field_map.get("dzien")

        for raw_row in reader:
            if not any(v and v.strip() for v in raw_row.values()):
                continue

            if data_col is not None and (
                raw_date := (raw_row.get(data_col) or "").strip()
            ):
                entry_date = date.fromisoformat(raw_date)
            elif dzien_col is not None and (
                raw_day := (raw_row.get(dzien_col) or "").strip()
            ):
                if inferred_ym is None:
                    inferred_ym = _infer_year_month_from_filename(csv_path)
                year, month = inferred_ym
                entry_date = date(year, month, int(raw_day))
            else:
                continue

            raw_shift = (raw_row.get(shift_col) or "").strip()
            custom_hours = (raw_row.get(hours_col) or "").strip() if hours_col else None
            info = classify_shift(raw_shift or None, custom_hours or None)
            weekday = WEEKDAY_ABBR[entry_date.weekday()]
            schedule[entry_date] = DayEntry(
                entry_date=entry_date,
                weekday=weekday,
                shift=info.canonical,
                info=info,
            )

    return schedule


def load_schedule(path: Path) -> Schedule:
    """Wczytuje grafik z pojedynczego pliku CSV lub katalogu plików CSV."""
    if not path.exists():
        raise FileNotFoundError(f"Ścieżka nie istnieje: {path}")

    if path.is_dir():
        merged: Schedule = {}
        for csv_file in sorted(path.glob("*.csv")):
            merged.update(load_schedule_file(csv_file))
        return merged

    return load_schedule_file(path)


def list_available_months(schedule: Schedule) -> list[tuple[int, int]]:
    """Zwraca posortowaną listę dostępnych par (rok, miesiąc) w grafiku."""
    return sorted({(d.year, d.month) for d in schedule})


def get_default_year_month(schedule: Schedule, today: date) -> tuple[int, int]:
    """Wybiera domyślny (rok, miesiąc) na podstawie bieżącej daty i zawartości grafiku."""
    available = list_available_months(schedule)
    current = (today.year, today.month)
    if current in available:
        return current
    if len(available) == 1:
        return available[0]
    if available:
        return available[-1]
    return current


def format_relative_day(target: date, today: date) -> str:
    """Formatuje różnicę dni względem dzisiejszej daty po polsku."""
    delta = (target - today).days
    if delta == 0:
        return "Dzisiaj"
    if delta == 1:
        return "Jutro"
    if delta == -1:
        return "Wczoraj"
    if delta > 1:
        return f"za {delta} dni"
    return f"{abs(delta)} dni temu"


def get_shift_streak(
    schedule: Schedule,
    target: date,
) -> tuple[int, int, date, date] | None:
    """Zwraca (numer_dnia_w_ciagu, dlugosc_ciagu, poczatek, koniec) dla danej daty."""
    entry = schedule.get(target)
    if entry is None:
        return None

    shift_name = entry.shift
    step = timedelta(days=1)

    start_date = target
    while (
        prev_entry := schedule.get(start_date - step)
    ) is not None and prev_entry.shift == shift_name:
        start_date -= step

    end_date = target
    while (
        next_entry := schedule.get(end_date + step)
    ) is not None and next_entry.shift == shift_name:
        end_date += step

    index = (target - start_date).days + 1
    total = (end_date - start_date).days + 1
    return index, total, start_date, end_date


def get_next_shift_change(
    schedule: Schedule,
    target: date,
) -> tuple[date, DayEntry] | None:
    """Znajduje najbliższy kolejny dzień po `target` z inną zmianą."""
    entry = schedule.get(target)
    if entry is None:
        return None

    for candidate_date in sorted(schedule):
        if candidate_date > target and schedule[candidate_date].shift != entry.shift:
            return candidate_date, schedule[candidate_date]
    return None


def analyze_month(schedule: Schedule, year: int, month: int) -> MonthAnalytics:
    """Oblicza statystyki i serie zmian dla wskazanego miesiąca."""
    days_in_month = calendar.monthrange(year, month)[1]
    scheduled_days = 0
    working_days = 0
    free_days = 0
    total_hours = 0.0
    night_hours = 0.0
    working_weekends = 0
    longest_work_streak = 0
    longest_free_streak = 0
    current_work_streak = 0
    current_free_streak = 0
    shift_counts: dict[str, int] = {}
    shift_hours: dict[str, float] = {}

    for day in range(1, days_in_month + 1):
        current_date = date(year, month, day)
        entry = schedule.get(current_date)
        if entry is None:
            current_work_streak = 0
            current_free_streak = 0
            continue

        scheduled_days += 1
        info = entry.info
        total_hours += info.hours
        if info.is_night:
            night_hours += info.hours

        if info.is_working:
            working_days += 1
            current_work_streak += 1
            current_free_streak = 0
            longest_work_streak = max(longest_work_streak, current_work_streak)
            if current_date.weekday() in (5, 6):
                working_weekends += 1
        else:
            free_days += 1
            current_free_streak += 1
            current_work_streak = 0
            longest_free_streak = max(longest_free_streak, current_free_streak)

        shift_counts[entry.shift] = shift_counts.get(entry.shift, 0) + 1
        shift_hours[entry.shift] = shift_hours.get(entry.shift, 0.0) + info.hours

    return MonthAnalytics(
        year=year,
        month=month,
        days_in_month=days_in_month,
        scheduled_days=scheduled_days,
        working_days=working_days,
        free_days=free_days,
        total_hours=total_hours,
        night_hours=night_hours,
        working_weekends=working_weekends,
        longest_work_streak=longest_work_streak,
        longest_free_streak=longest_free_streak,
        shift_counts=shift_counts,
        shift_hours=shift_hours,
    )
