import os
import unittest
from datetime import date

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from PySide6.QtWidgets import QApplication

from bispol.gui import GrafikWindow
from bispol.models import DEFAULT_DATA_PATH, load_schedule


class TestGui(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.app = QApplication.instance() or QApplication([])

    def test_window_rendering_selection_filtering_and_reload(self) -> None:
        schedule = load_schedule(DEFAULT_DATA_PATH)
        win = GrafikWindow(
            schedule=schedule,
            data_path=DEFAULT_DATA_PATH,
            loader=load_schedule,
            initial_date=date(2026, 12, 15),
        )
        win.show()
        self.app.processEvents()

        self.assertEqual(win.selected_date, date(2026, 12, 15))
        self.assertEqual((win.view_year, win.view_month), (2026, 12))
        self.assertEqual(win.month_title_label.text(), "Grudzień 2026")
        self.assertEqual(len(win.day_tiles), 31)
        self.assertIn("144", win.analytics_hours_label.text())
        self.assertIn("40", win.analytics_hours_label.text())
        self.assertIn("18", win.analytics_days_label.text())

        win.select_date(date(2026, 12, 9))
        self.app.processEvents()
        self.assertEqual(win.selected_date, date(2026, 12, 9))
        self.assertIn("9 grudnia 2026", win.selected_date_label.text())
        self.assertEqual(win.selected_shift_badge.text(), "1. zmiana")
        self.assertIn("06:00–14:00", win.selected_hours_label.text())

        win.set_filter("pierwsza zmiana")
        self.app.processEvents()
        self.assertTrue(win.filter_chips["pierwsza zmiana"].isChecked())
        self.assertFalse(win.filter_chips[None].isChecked())
        self.assertEqual(win.day_tiles[date(2026, 12, 9)].property("dimmed"), "false")
        self.assertEqual(win.day_tiles[date(2026, 12, 15)].property("dimmed"), "true")

        win.set_filter(None)
        self.app.processEvents()
        self.assertTrue(win.filter_chips[None].isChecked())
        self.assertEqual(win.day_tiles[date(2026, 12, 15)].property("dimmed"), "false")

        win._shift_month(1)
        self.app.processEvents()
        self.assertEqual((win.view_year, win.view_month), (2027, 1))
        win._shift_month(-1)
        self.app.processEvents()
        self.assertEqual((win.view_year, win.view_month), (2026, 12))

        win.reload_schedule()
        self.app.processEvents()
        self.assertEqual(len(win.day_tiles), 31)

        win.close()


if __name__ == "__main__":
    unittest.main()
