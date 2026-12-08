from contextlib import redirect_stdout
from datetime import date
import io
import unittest

from bispol.cli import build_parser, format_lines, format_month_stats, main, parse_date_arg, resolve_dates
from bispol.models import DEFAULT_DATA_PATH, analyze_month, load_schedule


class TestCli(unittest.TestCase):
    def setUp(self) -> None:
        self.schedule = load_schedule(DEFAULT_DATA_PATH)
        self.today = date(2026, 12, 15)

    def test_parse_date_arg(self) -> None:
        self.assertEqual(parse_date_arg("15", 2026, 12, self.today), date(2026, 12, 15))
        self.assertEqual(parse_date_arg("2026-12-20", 2026, 12, self.today), date(2026, 12, 20))
        self.assertEqual(parse_date_arg("wczoraj", 2026, 12, self.today), date(2026, 12, 14))
        self.assertEqual(parse_date_arg("dzisiaj", 2026, 12, self.today), date(2026, 12, 15))
        self.assertEqual(parse_date_arg("jutro", 2026, 12, self.today), date(2026, 12, 16))

    def test_default_and_range_resolution(self) -> None:
        parser = build_parser()
        args = parser.parse_args([])
        dates = resolve_dates(args, self.schedule, self.today)
        self.assertEqual(dates, [date(2026, 12, 14), date(2026, 12, 15), date(2026, 12, 16)])

        args_days = parser.parse_args(["-d", "10", "3"])
        dates_days = resolve_dates(args_days, self.schedule, self.today)
        self.assertEqual(dates_days, [date(2026, 12, 10), date(2026, 12, 11), date(2026, 12, 12)])

        args_range = parser.parse_args(["--od", "2026-12-01", "--do", "2026-12-03"])
        dates_range = resolve_dates(args_range, self.schedule, self.today)
        self.assertEqual(dates_range, [date(2026, 12, 1), date(2026, 12, 2), date(2026, 12, 3)])

        args_all = parser.parse_args(["-a"])
        dates_all = resolve_dates(args_all, self.schedule, self.today)
        self.assertEqual(len(dates_all), 31)

    def test_format_lines_and_stats(self) -> None:
        lines = format_lines(
            [date(2026, 12, 14), date(2026, 12, 15), date(2026, 12, 16)],
            self.schedule,
            self.today,
            use_color=False,
        )
        text = "\n".join(lines)
        self.assertIn("[wczoraj]", text)
        self.assertIn("[dzisiaj]", text)
        self.assertIn("[jutro]", text)
        self.assertIn("22:00–06:00", text)

        analytics = analyze_month(self.schedule, 2026, 12)
        stat_lines = format_month_stats(analytics, use_color=False)
        stat_text = "\n".join(stat_lines)
        self.assertIn("144", stat_text)
        self.assertIn("40", stat_text)

    def test_main_cli_flags(self) -> None:
        buf = io.StringIO()
        with redirect_stdout(buf):
            main(["--od", "2026-12-01", "--do", "2026-12-05", "-z", "1", "--bez-kolorow"])
        out = buf.getvalue()
        self.assertIn("1 gru 2026", out)
        self.assertIn("pierwsza zmiana", out)
        self.assertNotIn("2 gru 2026", out)

        buf2 = io.StringIO()
        with redirect_stdout(buf2):
            main(["-d", "2026-12-15", "-s", "--bez-kolorow"])
        out2 = buf2.getvalue()
        self.assertIn("144", out2)

        buf3 = io.StringIO()
        with redirect_stdout(buf3):
            main(["-a", "-s", "--bez-kolorow"])
        out3 = buf3.getvalue()
        self.assertIn("Grudzień 2026", out3)

    def test_error_handling_invalid_inputs(self) -> None:
        with self.assertRaises(SystemExit) as ctx:
            main(["--plik", "/nonexistent/path/missing.csv", "--bez-kolorow"])
        self.assertNotEqual(ctx.exception.code, 0)

        with self.assertRaises(SystemExit) as ctx_range:
            main(["--od", "2026-12-10", "--do", "2026-12-05", "--bez-kolorow"])
        self.assertNotEqual(ctx_range.exception.code, 0)


if __name__ == "__main__":
    unittest.main()
