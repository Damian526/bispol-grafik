from datetime import date
from pathlib import Path
import tempfile
import unittest

from bispol.models import (
    DEFAULT_DATA_PATH,
    analyze_month,
    classify_shift,
    format_relative_day,
    get_default_year_month,
    get_next_shift_change,
    get_shift_streak,
    list_available_months,
    load_schedule,
    load_schedule_file,
    normalize_shift,
    parse_hours_spec,
)


class TestShiftNormalizationAndHours(unittest.TestCase):
    def test_normalize_shift_aliases(self) -> None:
        self.assertEqual(normalize_shift("1"), "pierwsza zmiana")
        self.assertEqual(normalize_shift("I"), "pierwsza zmiana")
        self.assertEqual(normalize_shift("1. zmiana"), "pierwsza zmiana")
        self.assertEqual(normalize_shift("2"), "druga zmiana")
        self.assertEqual(normalize_shift("II"), "druga zmiana")
        self.assertEqual(normalize_shift("3"), "trzecia zmiana")
        self.assertEqual(normalize_shift("III"), "trzecia zmiana")
        self.assertEqual(normalize_shift("W"), "wolne")
        self.assertEqual(normalize_shift("0"), "wolne")
        self.assertEqual(normalize_shift("-"), "wolne")
        self.assertEqual(normalize_shift("Szkolenie"), "Szkolenie")

    def test_parse_hours_spec(self) -> None:
        self.assertEqual(parse_hours_spec("06:00-18:00"), ("06:00–18:00", 12.0, False))
        self.assertEqual(parse_hours_spec("22:00-06:00"), ("22:00–06:00", 8.0, True))
        self.assertEqual(parse_hours_spec("10h"), ("10h", 10.0, False))
        self.assertEqual(parse_hours_spec("7.5"), ("7.5h", 7.5, False))

    def test_classify_shift(self) -> None:
        s1 = classify_shift("1")
        self.assertEqual(s1.canonical, "pierwsza zmiana")
        self.assertEqual(s1.hours, 8.0)
        self.assertTrue(s1.is_working)
        self.assertFalse(s1.is_night)

        s3 = classify_shift("3")
        self.assertTrue(s3.is_night)

        s_free = classify_shift("W")
        self.assertFalse(s_free.is_working)
        self.assertEqual(s_free.hours, 0.0)

        s_none = classify_shift(None)
        self.assertEqual(s_none.canonical, "brak danych")
        self.assertEqual(s_none.css_class, "shift-none")

        s_custom = classify_shift("Szkolenie", "08:00-16:00")
        self.assertEqual(s_custom.canonical, "Szkolenie")
        self.assertEqual(s_custom.hours, 8.0)
        self.assertTrue(s_custom.is_working)


class TestCsvLoadingAndAnalytics(unittest.TestCase):
    def test_december_2026_csv(self) -> None:
        schedule = load_schedule(DEFAULT_DATA_PATH)
        self.assertIn((2026, 12), list_available_months(schedule))
        analytics = analyze_month(schedule, 2026, 12)
        self.assertEqual(analytics.days_in_month, 31)
        self.assertEqual(analytics.scheduled_days, 31)
        self.assertEqual(analytics.working_days, 18)
        self.assertEqual(analytics.free_days, 13)
        self.assertEqual(analytics.total_hours, 144.0)
        self.assertEqual(analytics.night_hours, 40.0)
        self.assertEqual(analytics.shift_counts.get("pierwsza zmiana"), 6)
        self.assertEqual(analytics.shift_counts.get("druga zmiana"), 7)
        self.assertEqual(analytics.shift_counts.get("trzecia zmiana"), 5)
        self.assertEqual(analytics.shift_counts.get("wolne"), 13)
        self.assertEqual(analytics.shift_hours.get("pierwsza zmiana"), 48.0)
        self.assertEqual(analytics.shift_hours.get("druga zmiana"), 56.0)
        self.assertEqual(analytics.shift_hours.get("trzecia zmiana"), 40.0)
        self.assertEqual(analytics.shift_hours.get("wolne"), 0.0)
        self.assertEqual(analytics.longest_work_streak, 7)
        self.assertEqual(analytics.longest_free_streak, 9)

    def test_csv_formats_and_directory_merge(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            f1 = root / "2027-01.csv"
            f1.write_text("dzien,zmiana,godziny\n1,1,06:00-18:00\n2,W,\n\n", encoding="utf-8")

            f2 = root / "custom.csv"
            f2.write_text("data,zmiana\n2027-02-01,2\n", encoding="utf-8")

            f3 = root / "legacy.csv"
            f3.write_text(
                "data,dzien,dzien_tygodnia,zmiana\n2027-02-02,2,WT,3\n",
                encoding="utf-8",
            )

            s1 = load_schedule_file(f1)
            self.assertEqual(s1[date(2027, 1, 1)].info.hours, 12.0)
            self.assertEqual(s1[date(2027, 1, 1)].info.hours_range, "06:00–18:00")
            self.assertEqual(s1[date(2027, 1, 2)].shift, "wolne")

            merged = load_schedule(root)
            self.assertEqual(len(merged), 4)
            self.assertEqual(merged[date(2027, 2, 1)].shift, "druga zmiana")
            self.assertEqual(merged[date(2027, 2, 2)].shift, "trzecia zmiana")

    def test_helpers_streaks_and_next_change(self) -> None:
        schedule = load_schedule(DEFAULT_DATA_PATH)
        self.assertEqual(format_relative_day(date(2026, 12, 15), date(2026, 12, 15)), "Dzisiaj")
        self.assertEqual(format_relative_day(date(2026, 12, 16), date(2026, 12, 15)), "Jutro")
        self.assertEqual(format_relative_day(date(2026, 12, 14), date(2026, 12, 15)), "Wczoraj")
        self.assertEqual(format_relative_day(date(2026, 12, 18), date(2026, 12, 15)), "za 3 dni")
        self.assertEqual(format_relative_day(date(2026, 12, 12), date(2026, 12, 15)), "3 dni temu")

        streak = get_shift_streak(schedule, date(2026, 12, 5))
        self.assertEqual(streak, (2, 3, date(2026, 12, 4), date(2026, 12, 6)))

        nxt = get_next_shift_change(schedule, date(2026, 12, 5))
        self.assertIsNotNone(nxt)
        assert nxt is not None
        self.assertEqual(nxt[0], date(2026, 12, 7))
        self.assertEqual(nxt[1].shift, "wolne")

        ym = get_default_year_month(schedule, date(2026, 12, 15))
        self.assertEqual(ym, (2026, 12))


if __name__ == "__main__":
    unittest.main()
