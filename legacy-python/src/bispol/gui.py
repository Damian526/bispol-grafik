import calendar
from collections.abc import Callable
from datetime import date, timedelta
from pathlib import Path

from PySide6.QtCore import QEvent, Qt, Signal
from PySide6.QtGui import QColor, QKeyEvent, QMouseEvent, QPalette
from PySide6.QtWidgets import (
    QApplication,
    QComboBox,
    QFileDialog,
    QFrame,
    QGridLayout,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QScrollArea,
    QSizePolicy,
    QVBoxLayout,
    QWidget,
)

from bispol.models import (
    MONTH_ABBR,
    MONTH_GENITIVE,
    MONTH_NOMINATIVE,
    STANDARD_SHIFT_ORDER,
    WEEKDAY_ABBR,
    WEEKDAY_FULL,
    WEEKDAY_HEADERS,
    DayEntry,
    MonthAnalytics,
    Schedule,
    analyze_month,
    classify_shift,
    format_relative_day,
    get_next_shift_change,
    get_shift_streak,
    list_available_months,
)

APP_QSS = """
QMainWindow, QWidget#CentralWidget {
    background-color: #111318;
    color: #eef2f8;
    font-family: "Segoe UI", "Inter", "Noto Sans", sans-serif;
    font-size: 13px;
}

QFrame#HeaderBar {
    background-color: #181b22;
    border-bottom: 1px solid #2b3140;
}

QFrame#FilterBar {
    background-color: #14171e;
    border-bottom: 1px solid #2b3140;
}

QFrame#SidebarCard {
    background-color: #181b22;
    border: 1px solid #2b3140;
    border-radius: 12px;
}

QLabel#MonthTitle {
    font-size: 18px;
    font-weight: 700;
    color: #f8fafc;
    padding: 0 6px;
}

QLabel#SectionTitle {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.1px;
    color: #8b95a7;
}

QLabel#SelectedDateLabel {
    font-size: 16px;
    font-weight: 700;
    color: #f8fafc;
}

QLabel#RelativeBadge {
    background-color: #1f2430;
    border: 1px solid #2b3140;
    border-radius: 6px;
    color: #93c5fd;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
}

QLabel#SelectedHoursLabel {
    background-color: #1f2430;
    border: 1px solid #2b3140;
    border-radius: 7px;
    color: #e2e8f0;
    font-size: 12px;
    font-weight: 600;
    padding: 4px 8px;
}

QLabel#MetaText {
    color: #9aa4b5;
    font-size: 12px;
}

QLabel#AnalyticsMetric {
    color: #e2e8f0;
    font-size: 12px;
    font-weight: 600;
}

QLabel#AnalyticsSubtle {
    color: #8b95a7;
    font-size: 11px;
}

QLabel#SourceLabel {
    color: #7c879b;
    font-size: 11px;
    padding-top: 4px;
    border-top: 1px solid #252b38;
}

QPushButton#NavBtn, QPushButton#ActionBtn {
    background-color: #1f2430;
    border: 1px solid #2b3140;
    border-radius: 8px;
    color: #e2e8f0;
    font-weight: 600;
    padding: 6px 12px;
}

QPushButton#NavBtn:hover, QPushButton#ActionBtn:hover {
    background-color: #272d3c;
    border-color: #3b4459;
}

QPushButton#NavBtn:pressed, QPushButton#ActionBtn:pressed {
    background-color: #171b24;
}

QPushButton#IconNavBtn {
    background-color: #1f2430;
    border: 1px solid #2b3140;
    border-radius: 8px;
    color: #e2e8f0;
    font-size: 15px;
    font-weight: 700;
    min-width: 32px;
    max-width: 32px;
    min-height: 30px;
}

QPushButton#IconNavBtn:hover {
    background-color: #272d3c;
    border-color: #3b4459;
}

QComboBox#MonthCombo {
    background-color: #1f2430;
    border: 1px solid #2b3140;
    border-radius: 8px;
    color: #e2e8f0;
    font-weight: 600;
    padding: 5px 10px;
    min-width: 145px;
}

QComboBox#MonthCombo:hover {
    border-color: #3b4459;
}

QComboBox#MonthCombo::drop-down {
    border: none;
    width: 20px;
}

QComboBox#MonthCombo QAbstractItemView {
    background-color: #181b22;
    border: 1px solid #2b3140;
    color: #eef2f8;
    selection-background-color: #2563eb;
    selection-color: #ffffff;
    outline: none;
}

QPushButton#FilterChip {
    background-color: #181b22;
    border: 1px solid #2b3140;
    border-radius: 15px;
    color: #9aa4b5;
    font-size: 12px;
    font-weight: 600;
    padding: 5px 12px;
}

QPushButton#FilterChip:hover {
    background-color: #1f2430;
    color: #e2e8f0;
    border-color: #3b4459;
}

QPushButton#FilterChip:checked {
    background-color: #2563eb;
    border-color: #3b82f6;
    color: #ffffff;
}

QPushButton#FilterChip[shiftClass="shift-1"]:checked {
    background-color: rgba(245, 158, 11, 0.22);
    border-color: #f59e0b;
    color: #fcd34d;
}

QPushButton#FilterChip[shiftClass="shift-2"]:checked {
    background-color: rgba(56, 189, 248, 0.22);
    border-color: #38bdf8;
    color: #7dd3fc;
}

QPushButton#FilterChip[shiftClass="shift-3"]:checked {
    background-color: rgba(167, 139, 250, 0.22);
    border-color: #a78bfa;
    color: #c4b5fd;
}

QPushButton#FilterChip[shiftClass="shift-free"]:checked {
    background-color: rgba(52, 211, 153, 0.20);
    border-color: #34d399;
    color: #6ee7b7;
}

QPushButton#FilterChip[shiftClass="shift-other"]:checked {
    background-color: rgba(148, 163, 184, 0.22);
    border-color: #94a3b8;
    color: #e2e8f0;
}

QLabel#WeekdayHeader {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.8px;
    color: #8b95a7;
    padding: 4px 0;
}

QLabel#WeekdayHeader[weekend="true"] {
    color: #60a5fa;
}

QFrame#EmptyTile {
    background-color: #14171e;
    border: 1px dashed #202532;
    border-radius: 10px;
}

QFrame#DayTile {
    background-color: #181b22;
    border: 1px solid #2b3140;
    border-radius: 10px;
}

QFrame#DayTile:hover {
    background-color: #1f2430;
    border-color: #3d465c;
}

QFrame#DayTile[selected="true"] {
    background-color: #1c2333;
    border: 2px solid #3b82f6;
}

QFrame#DayTile[dimmed="true"] {
    background-color: #13161c;
    border-color: #20242f;
}

QLabel#DayNumber {
    font-size: 14px;
    font-weight: 700;
    color: #f1f5f9;
}

QLabel#DayNumber[weekend="true"] {
    color: #93c5fd;
}

QLabel#DayNumber[dimmed="true"] {
    color: #475569;
}

QLabel#TodayBadge {
    background-color: #2563eb;
    border-radius: 5px;
    color: #ffffff;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.5px;
    padding: 2px 6px;
}

QLabel#DayHoursLabel {
    font-size: 11px;
    color: #94a3b8;
    font-weight: 500;
}

QLabel#DayHoursLabel[dimmed="true"] {
    color: #3f4859;
}

QLabel#ShiftPill, QLabel#ShiftPillLarge, QLabel#NearbyShiftPill {
    border-radius: 7px;
    font-weight: 700;
    padding: 3px 8px;
}

QLabel#ShiftPill {
    font-size: 11px;
    padding: 3px 6px;
}

QLabel#ShiftPillLarge {
    font-size: 13px;
    padding: 5px 10px;
    border-radius: 8px;
}

QLabel#NearbyShiftPill {
    font-size: 11px;
    padding: 2px 8px;
    min-width: 74px;
}

QLabel[shiftClass="shift-1"] {
    background-color: rgba(245, 158, 11, 0.16);
    border: 1px solid rgba(245, 158, 11, 0.42);
    color: #fbbf24;
}

QLabel[shiftClass="shift-2"] {
    background-color: rgba(56, 189, 248, 0.16);
    border: 1px solid rgba(56, 189, 248, 0.42);
    color: #38bdf8;
}

QLabel[shiftClass="shift-3"] {
    background-color: rgba(167, 139, 250, 0.16);
    border: 1px solid rgba(167, 139, 250, 0.42);
    color: #a78bfa;
}

QLabel[shiftClass="shift-free"] {
    background-color: rgba(52, 211, 153, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.36);
    color: #34d399;
}

QLabel[shiftClass="shift-other"] {
    background-color: rgba(148, 163, 184, 0.16);
    border: 1px solid rgba(148, 163, 184, 0.36);
    color: #cbd5e1;
}

QLabel[shiftClass="shift-none"] {
    background-color: #191c24;
    border: 1px solid #262b38;
    color: #64748b;
}

QLabel[dimmed="true"][shiftClass="shift-1"],
QLabel[dimmed="true"][shiftClass="shift-2"],
QLabel[dimmed="true"][shiftClass="shift-3"],
QLabel[dimmed="true"][shiftClass="shift-free"],
QLabel[dimmed="true"][shiftClass="shift-other"],
QLabel[dimmed="true"][shiftClass="shift-none"] {
    background-color: #161922;
    border: 1px solid #222734;
    color: #475569;
}

QFrame#NearbyRow {
    background-color: transparent;
    border: 1px solid transparent;
    border-radius: 7px;
}

QFrame#NearbyRow:hover {
    background-color: #1f2430;
    border-color: #2b3140;
}

QFrame#NearbyRow[selected="true"] {
    background-color: rgba(59, 130, 246, 0.14);
    border-color: rgba(59, 130, 246, 0.45);
}

QLabel#NearbyDate {
    font-size: 12px;
    font-weight: 600;
    color: #e2e8f0;
}

QLabel#NearbyWeekday {
    font-size: 11px;
    color: #7c879b;
}

QLabel#NearbyHours {
    font-size: 11px;
    color: #94a3b8;
}

QScrollArea#SidebarScroll {
    background-color: transparent;
    border: none;
}

QScrollBar:vertical {
    background: #14171e;
    width: 8px;
    border-radius: 4px;
}

QScrollBar::handle:vertical {
    background: #2b3140;
    border-radius: 4px;
    min-height: 24px;
}

QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {
    height: 0px;
}
"""


def _format_hours(hours: float) -> str:
    if hours.is_integer():
        return str(int(hours))
    return f"{hours:.1f}"


def _clear_layout(layout) -> None:
    while layout.count():
        item = layout.takeAt(0)
        widget = item.widget()
        if widget is not None:
            widget.deleteLater()


def _repolish(widget: QWidget) -> None:
    widget.style().unpolish(widget)
    widget.style().polish(widget)


class DayTile(QFrame):
    """Clickable calendar day card showing day number, today badge, shift pill, and hours."""

    clicked = Signal(object)

    def __init__(
        self,
        cell_date: date,
        entry: DayEntry | None,
        is_today: bool,
        is_selected: bool,
        is_dimmed: bool,
    ) -> None:
        super().__init__()
        self.cell_date = cell_date
        self.setObjectName("DayTile")
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setMinimumHeight(82)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)
        self.setProperty("selected", "true" if is_selected else "false")
        self.setProperty("dimmed", "true" if is_dimmed else "false")

        is_weekend = cell_date.weekday() >= 5
        info = entry.info if entry is not None else classify_shift(None)

        layout = QVBoxLayout(self)
        layout.setContentsMargins(8, 7, 8, 7)
        layout.setSpacing(4)

        top_row = QHBoxLayout()
        top_row.setContentsMargins(0, 0, 0, 0)
        top_row.setSpacing(4)

        num_lbl = QLabel(str(cell_date.day))
        num_lbl.setObjectName("DayNumber")
        num_lbl.setProperty("weekend", "true" if is_weekend else "false")
        num_lbl.setProperty("dimmed", "true" if is_dimmed else "false")
        top_row.addWidget(num_lbl)
        top_row.addStretch(1)

        if is_today:
            today_lbl = QLabel("DZIŚ")
            today_lbl.setObjectName("TodayBadge")
            top_row.addWidget(today_lbl)

        layout.addLayout(top_row)
        layout.addStretch(1)

        pill_lbl = QLabel(info.short_label if entry is not None else "—")
        pill_lbl.setObjectName("ShiftPill")
        pill_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
        pill_lbl.setProperty("shiftClass", info.css_class)
        pill_lbl.setProperty("dimmed", "true" if is_dimmed else "false")
        layout.addWidget(pill_lbl)

        hours_lbl = QLabel(info.hours_range if entry is not None else "—")
        hours_lbl.setObjectName("DayHoursLabel")
        hours_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
        hours_lbl.setProperty("dimmed", "true" if is_dimmed else "false")
        layout.addWidget(hours_lbl)

    def mousePressEvent(self, event: QMouseEvent) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self.clicked.emit(self.cell_date)
        super().mousePressEvent(event)


class NearbyRow(QFrame):
    """Clickable row in the W POBLIŻU sidebar card."""

    clicked = Signal(object)

    def __init__(
        self,
        row_date: date,
        entry: DayEntry | None,
        is_selected: bool,
    ) -> None:
        super().__init__()
        self.row_date = row_date
        self.setObjectName("NearbyRow")
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setProperty("selected", "true" if is_selected else "false")

        info = entry.info if entry is not None else classify_shift(None)

        layout = QHBoxLayout(self)
        layout.setContentsMargins(8, 3, 8, 3)
        layout.setSpacing(6)

        date_lbl = QLabel(f"{row_date.day} {MONTH_ABBR[row_date.month]}")
        date_lbl.setObjectName("NearbyDate")
        date_lbl.setFixedWidth(48)
        layout.addWidget(date_lbl)

        wd_lbl = QLabel(WEEKDAY_ABBR[row_date.weekday()])
        wd_lbl.setObjectName("NearbyWeekday")
        wd_lbl.setFixedWidth(38)
        layout.addWidget(wd_lbl)

        hours_lbl = QLabel(info.hours_range if entry is not None else "—")
        hours_lbl.setObjectName("NearbyHours")
        layout.addWidget(hours_lbl, 1)

        pill_lbl = QLabel(info.short_label if entry is not None else "—")
        pill_lbl.setObjectName("NearbyShiftPill")
        pill_lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
        pill_lbl.setProperty("shiftClass", info.css_class)
        layout.addWidget(pill_lbl)

    def mousePressEvent(self, event: QMouseEvent) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self.clicked.emit(self.row_date)
        super().mousePressEvent(event)


class GrafikWindow(QMainWindow):
    """Main dark-mode PySide6 window for viewing and analyzing work shifts."""

    def __init__(
        self,
        schedule: Schedule,
        data_path: Path,
        loader: Callable[[Path], Schedule],
        initial_date: date,
    ) -> None:
        super().__init__()
        self.setWindowTitle("Grafik zmian — Bispol")
        self.resize(1140, 760)
        self.setFocusPolicy(Qt.FocusPolicy.StrongFocus)

        self.schedule = schedule
        self.data_path = data_path
        self.loader = loader
        self.today = date.today()
        self.selected_date = initial_date
        self.view_year = initial_date.year
        self.view_month = initial_date.month
        self.active_filter: str | None = None

        self.day_tiles: dict[date, DayTile] = {}
        self.filter_chips: dict[str | None, QPushButton] = {}

        self._build_ui()
        self._refresh_all()

    def _build_ui(self) -> None:
        central = QWidget()
        central.setObjectName("CentralWidget")
        self.setCentralWidget(central)

        root = QVBoxLayout(central)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)

        root.addWidget(self._build_header_bar())
        root.addWidget(self._build_filter_bar())

        content = QWidget()
        content_layout = QHBoxLayout(content)
        content_layout.setContentsMargins(14, 10, 14, 12)
        content_layout.setSpacing(14)

        content_layout.addWidget(self._build_calendar_pane(), 1)
        content_layout.addWidget(self._build_sidebar_pane())

        root.addWidget(content, 1)

    def _build_header_bar(self) -> QFrame:
        bar = QFrame()
        bar.setObjectName("HeaderBar")
        layout = QHBoxLayout(bar)
        layout.setContentsMargins(16, 10, 16, 10)
        layout.setSpacing(8)

        self.prev_month_btn = QPushButton("‹")
        self.prev_month_btn.setObjectName("IconNavBtn")
        self.prev_month_btn.setToolTip("Poprzedni miesiąc (PageUp)")
        self.prev_month_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.prev_month_btn.clicked.connect(lambda: self._shift_month(-1))
        layout.addWidget(self.prev_month_btn)

        self.month_title_label = QLabel()
        self.month_title_label.setObjectName("MonthTitle")
        self.month_title_label.setMinimumWidth(165)
        self.month_title_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(self.month_title_label)

        self.next_month_btn = QPushButton("›")
        self.next_month_btn.setObjectName("IconNavBtn")
        self.next_month_btn.setToolTip("Następny miesiąc (PageDown)")
        self.next_month_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.next_month_btn.clicked.connect(lambda: self._shift_month(1))
        layout.addWidget(self.next_month_btn)

        self.month_combo = QComboBox()
        self.month_combo.setObjectName("MonthCombo")
        self.month_combo.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.month_combo.currentIndexChanged.connect(self._on_month_combo_changed)
        layout.addWidget(self.month_combo)

        self.today_btn = QPushButton("Dziś")
        self.today_btn.setObjectName("NavBtn")
        self.today_btn.setToolTip("Przejdź do dzisiaj (Home / T)")
        self.today_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.today_btn.clicked.connect(self.go_today)
        layout.addWidget(self.today_btn)

        layout.addStretch(1)

        self.refresh_btn = QPushButton("Odśwież")
        self.refresh_btn.setObjectName("ActionBtn")
        self.refresh_btn.setToolTip("Przeładuj dane (R)")
        self.refresh_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.refresh_btn.clicked.connect(self.reload_schedule)
        layout.addWidget(self.refresh_btn)

        self.open_file_btn = QPushButton("Otwórz plik…")
        self.open_file_btn.setObjectName("ActionBtn")
        self.open_file_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.open_file_btn.clicked.connect(self._open_file_dialog)
        layout.addWidget(self.open_file_btn)

        self.open_folder_btn = QPushButton("Otwórz folder…")
        self.open_folder_btn.setObjectName("ActionBtn")
        self.open_folder_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.open_folder_btn.clicked.connect(self._open_folder_dialog)
        layout.addWidget(self.open_folder_btn)

        return bar

    def _build_filter_bar(self) -> QFrame:
        bar = QFrame()
        bar.setObjectName("FilterBar")
        self.filter_layout = QHBoxLayout(bar)
        self.filter_layout.setContentsMargins(16, 8, 16, 8)
        self.filter_layout.setSpacing(8)
        return bar

    def _build_calendar_pane(self) -> QWidget:
        pane = QWidget()
        layout = QVBoxLayout(pane)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(8)

        headers_row = QHBoxLayout()
        headers_row.setContentsMargins(0, 0, 0, 0)
        headers_row.setSpacing(8)
        for idx, name in enumerate(WEEKDAY_HEADERS):
            lbl = QLabel(name)
            lbl.setObjectName("WeekdayHeader")
            lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
            lbl.setProperty("weekend", "true" if idx >= 5 else "false")
            headers_row.addWidget(lbl, 1)
        layout.addLayout(headers_row)

        self.calendar_grid = QGridLayout()
        self.calendar_grid.setContentsMargins(0, 0, 0, 0)
        self.calendar_grid.setSpacing(8)
        layout.addLayout(self.calendar_grid, 1)

        return pane

    def _build_sidebar_pane(self) -> QWidget:
        scroll = QScrollArea()
        scroll.setObjectName("SidebarScroll")
        scroll.setWidgetResizable(True)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        scroll.setFixedWidth(360)

        container = QWidget()
        container.setStyleSheet("background-color: transparent;")
        layout = QVBoxLayout(container)
        layout.setContentsMargins(0, 0, 4, 0)
        layout.setSpacing(8)

        layout.addWidget(self._build_selected_card())
        layout.addWidget(self._build_nearby_card())
        layout.addWidget(self._build_analytics_card())
        layout.addStretch(1)

        scroll.setWidget(container)
        return scroll

    def _build_selected_card(self) -> QFrame:
        card = QFrame()
        card.setObjectName("SidebarCard")
        layout = QVBoxLayout(card)
        layout.setContentsMargins(12, 9, 12, 9)
        layout.setSpacing(5)

        header_row = QHBoxLayout()
        title = QLabel("WYBRANY DZIEŃ")
        title.setObjectName("SectionTitle")
        header_row.addWidget(title)
        header_row.addStretch(1)

        self.relative_badge = QLabel()
        self.relative_badge.setObjectName("RelativeBadge")
        header_row.addWidget(self.relative_badge)
        layout.addLayout(header_row)

        self.selected_date_label = QLabel()
        self.selected_date_label.setObjectName("SelectedDateLabel")
        self.selected_date_label.setWordWrap(True)
        layout.addWidget(self.selected_date_label)

        self.selected_shift_badge = QLabel()
        self.selected_shift_badge.setObjectName("ShiftPillLarge")
        self.selected_shift_badge.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(self.selected_shift_badge)

        self.selected_hours_label = QLabel()
        self.selected_hours_label.setObjectName("SelectedHoursLabel")
        self.selected_hours_label.setWordWrap(True)
        layout.addWidget(self.selected_hours_label)

        self.streak_label = QLabel()
        self.streak_label.setObjectName("MetaText")
        layout.addWidget(self.streak_label)

        self.next_change_label = QLabel()
        self.next_change_label.setObjectName("MetaText")
        self.next_change_label.setWordWrap(True)
        layout.addWidget(self.next_change_label)

        nav_row = QHBoxLayout()
        nav_row.setSpacing(8)
        self.prev_day_btn = QPushButton("← Poprzedni")
        self.prev_day_btn.setObjectName("NavBtn")
        self.prev_day_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.prev_day_btn.clicked.connect(lambda: self.step_day(-1))
        nav_row.addWidget(self.prev_day_btn, 1)

        self.next_day_btn = QPushButton("Następny →")
        self.next_day_btn.setObjectName("NavBtn")
        self.next_day_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.next_day_btn.clicked.connect(lambda: self.step_day(1))
        nav_row.addWidget(self.next_day_btn, 1)
        layout.addLayout(nav_row)

        return card

    def _build_nearby_card(self) -> QFrame:
        card = QFrame()
        card.setObjectName("SidebarCard")
        layout = QVBoxLayout(card)
        layout.setContentsMargins(12, 9, 12, 9)
        layout.setSpacing(4)

        title = QLabel("W POBLIŻU")
        title.setObjectName("SectionTitle")
        layout.addWidget(title)

        self.nearby_layout = QVBoxLayout()
        self.nearby_layout.setContentsMargins(0, 0, 0, 0)
        self.nearby_layout.setSpacing(2)
        layout.addLayout(self.nearby_layout)

        return card

    def _build_analytics_card(self) -> QFrame:
        card = QFrame()
        card.setObjectName("SidebarCard")
        layout = QVBoxLayout(card)
        layout.setContentsMargins(12, 9, 12, 9)
        layout.setSpacing(4)

        title = QLabel("ANALIZA MIESIĄCA")
        title.setObjectName("SectionTitle")
        layout.addWidget(title)

        self.analytics_hours_label = QLabel()
        self.analytics_hours_label.setObjectName("AnalyticsMetric")
        self.analytics_hours_label.setWordWrap(True)
        layout.addWidget(self.analytics_hours_label)

        self.analytics_days_label = QLabel()
        self.analytics_days_label.setObjectName("AnalyticsMetric")
        layout.addWidget(self.analytics_days_label)

        self.analytics_weekends_label = QLabel()
        self.analytics_weekends_label.setObjectName("MetaText")
        layout.addWidget(self.analytics_weekends_label)

        self.analytics_streaks_label = QLabel()
        self.analytics_streaks_label.setObjectName("AnalyticsSubtle")
        self.analytics_streaks_label.setWordWrap(True)
        layout.addWidget(self.analytics_streaks_label)

        self.source_label = QLabel()
        self.source_label.setObjectName("SourceLabel")
        self.source_label.setWordWrap(True)
        layout.addWidget(self.source_label)

        return card

    def _refresh_all(self) -> None:
        analytics = analyze_month(self.schedule, self.view_year, self.view_month)
        self._update_header(analytics)
        self._rebuild_filter_chips(analytics)
        self._rebuild_calendar()
        self._update_selected_card()
        self._rebuild_nearby_card()
        self._update_analytics_card(analytics)

    def _update_header(self, _analytics: MonthAnalytics) -> None:
        self.month_title_label.setText(
            f"{MONTH_NOMINATIVE[self.view_month]} {self.view_year}"
        )

        months = list_available_months(self.schedule)
        self.month_combo.blockSignals(True)
        self.month_combo.clear()
        current_idx = -1
        for idx, (y, m) in enumerate(months):
            self.month_combo.addItem(f"{MONTH_NOMINATIVE[m]} {y}", (y, m))
            if (y, m) == (self.view_year, self.view_month):
                current_idx = idx
        if current_idx >= 0:
            self.month_combo.setCurrentIndex(current_idx)
        else:
            self.month_combo.setCurrentIndex(-1)
        self.month_combo.setEnabled(bool(months))
        self.month_combo.blockSignals(False)

    def _rebuild_filter_chips(self, analytics: MonthAnalytics) -> None:
        _clear_layout(self.filter_layout)
        self.filter_chips.clear()

        all_btn = QPushButton("Wszystkie")
        all_btn.setObjectName("FilterChip")
        all_btn.setCheckable(True)
        all_btn.setChecked(self.active_filter is None)
        all_btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        all_btn.clicked.connect(lambda: self.set_filter(None))
        self.filter_layout.addWidget(all_btn)
        self.filter_chips[None] = all_btn

        ordered_shifts: list[str] = [
            s for s in STANDARD_SHIFT_ORDER if analytics.shift_counts.get(s, 0) > 0
        ]
        extra_shifts = sorted(
            s
            for s, count in analytics.shift_counts.items()
            if count > 0 and s not in STANDARD_SHIFT_ORDER
        )
        ordered_shifts.extend(extra_shifts)

        if self.active_filter is not None and self.active_filter not in ordered_shifts:
            self.active_filter = None
            all_btn.setChecked(True)

        for shift_key in ordered_shifts:
            count = analytics.shift_counts[shift_key]
            hours = analytics.shift_hours.get(shift_key, 0.0)
            info = classify_shift(shift_key)
            if hours > 0:
                text = f"{info.short_label} • {count}d ({_format_hours(hours)}h)"
            else:
                text = f"{info.short_label} • {count}d"

            btn = QPushButton(text)
            btn.setObjectName("FilterChip")
            btn.setProperty("shiftClass", info.css_class)
            btn.setCheckable(True)
            btn.setChecked(self.active_filter == shift_key)
            btn.setFocusPolicy(Qt.FocusPolicy.NoFocus)
            btn.clicked.connect(
                lambda _checked, key=shift_key: self._toggle_filter(key)
            )
            _repolish(btn)
            self.filter_layout.addWidget(btn)
            self.filter_chips[shift_key] = btn

        self.filter_layout.addStretch(1)

    def _rebuild_calendar(self) -> None:
        _clear_layout(self.calendar_grid)
        self.day_tiles.clear()

        first_weekday, days_in_month = calendar.monthrange(
            self.view_year, self.view_month
        )
        total_cells = first_weekday + days_in_month
        num_rows = (total_cells + 6) // 7

        for row in range(num_rows):
            self.calendar_grid.setRowStretch(row, 1)
            for col in range(7):
                self.calendar_grid.setColumnStretch(col, 1)
                cell_index = row * 7 + col
                day_num = cell_index - first_weekday + 1
                if 1 <= day_num <= days_in_month:
                    cell_date = date(self.view_year, self.view_month, day_num)
                    entry = self.schedule.get(cell_date)
                    is_dimmed = self.active_filter is not None and (
                        entry is None or entry.shift != self.active_filter
                    )
                    tile = DayTile(
                        cell_date=cell_date,
                        entry=entry,
                        is_today=(cell_date == self.today),
                        is_selected=(cell_date == self.selected_date),
                        is_dimmed=is_dimmed,
                    )
                    tile.clicked.connect(self.select_date)
                    self.calendar_grid.addWidget(tile, row, col)
                    self.day_tiles[cell_date] = tile
                else:
                    empty = QFrame()
                    empty.setObjectName("EmptyTile")
                    self.calendar_grid.addWidget(empty, row, col)

    def _update_selected_card(self) -> None:
        d = self.selected_date
        weekday_name = WEEKDAY_FULL[d.weekday()]
        month_gen = MONTH_GENITIVE[d.month]
        self.selected_date_label.setText(
            f"{weekday_name}, {d.day} {month_gen} {d.year}"
        )
        self.relative_badge.setText(format_relative_day(d, self.today))

        entry = self.schedule.get(d)
        info = entry.info if entry is not None else classify_shift(None)

        self.selected_shift_badge.setText(info.short_label)
        self.selected_shift_badge.setProperty("shiftClass", info.css_class)
        _repolish(self.selected_shift_badge)

        if entry is None:
            self.selected_hours_label.setText("Brak danych w grafiku")
        elif info.is_working:
            self.selected_hours_label.setText(
                f"Godziny: {info.hours_range} ({_format_hours(info.hours)} godz.)"
            )
        else:
            self.selected_hours_label.setText("Dzień wolny (0 godz.)")

        streak = get_shift_streak(self.schedule, d)
        if streak is not None:
            pos, total, _, _ = streak
            self.streak_label.setText(f"Seria: dzień {pos} z {total}")
        else:
            self.streak_label.setText("Seria: —")

        next_change = get_next_shift_change(self.schedule, d)
        if next_change is not None:
            next_date, next_entry = next_change
            self.next_change_label.setText(
                f"Następnie: {next_entry.info.short_label} od "
                f"{next_date.day} {MONTH_ABBR[next_date.month]}"
            )
        else:
            self.next_change_label.setText("Następnie: brak zmian w grafiku")

    def _rebuild_nearby_card(self) -> None:
        _clear_layout(self.nearby_layout)
        for offset in range(-2, 5):
            row_date = self.selected_date + timedelta(days=offset)
            entry = self.schedule.get(row_date)
            row = NearbyRow(
                row_date=row_date,
                entry=entry,
                is_selected=(offset == 0),
            )
            row.clicked.connect(self.select_date)
            self.nearby_layout.addWidget(row)

    def _update_analytics_card(self, analytics: MonthAnalytics) -> None:
        total_h = _format_hours(analytics.total_hours)
        night_h = _format_hours(analytics.night_hours)
        self.analytics_hours_label.setText(
            f"Czas pracy: {total_h} godz. (w tym {night_h}h nocnych)"
        )
        self.analytics_days_label.setText(
            f"Dni: {analytics.working_days} rob. / {analytics.free_days} wol."
        )
        self.analytics_weekends_label.setText(
            f"Sob./niedz. pracujące: {analytics.working_weekends}"
        )
        self.analytics_streaks_label.setText(
            f"Najdłuższa seria: {analytics.longest_work_streak}d pracy / "
            f"{analytics.longest_free_streak}d wol."
        )

        if self.data_path.is_dir():
            count = len(list(self.data_path.glob("*.csv")))
            self.source_label.setText(f"Folder: {self.data_path.name}/ ({count} plik.)")
        else:
            self.source_label.setText(f"Plik: {self.data_path.name}")

    def _toggle_filter(self, shift_key: str) -> None:
        if self.active_filter == shift_key:
            self.set_filter(None)
        else:
            self.set_filter(shift_key)

    def set_filter(self, shift_key: str | None) -> None:
        self.active_filter = shift_key
        for key, btn in self.filter_chips.items():
            btn.setChecked(key == self.active_filter)
        self._rebuild_calendar()

    def select_date(self, target_date: date) -> None:
        self.selected_date = target_date
        month_changed = (
            target_date.year != self.view_year or target_date.month != self.view_month
        )
        if month_changed:
            self.view_year = target_date.year
            self.view_month = target_date.month
            self._refresh_all()
        else:
            for cell_date, tile in self.day_tiles.items():
                tile.setProperty(
                    "selected", "true" if cell_date == self.selected_date else "false"
                )
                _repolish(tile)
            self._update_selected_card()
            self._rebuild_nearby_card()

    def step_day(self, delta_days: int) -> None:
        self.select_date(self.selected_date + timedelta(days=delta_days))

    def _shift_month(self, delta_months: int) -> None:
        month_index = (self.view_year * 12 + (self.view_month - 1)) + delta_months
        new_year, zero_month = divmod(month_index, 12)
        new_month = zero_month + 1
        _, max_day = calendar.monthrange(new_year, new_month)
        new_day = min(self.selected_date.day, max_day)
        self.view_year = new_year
        self.view_month = new_month
        self.selected_date = date(new_year, new_month, new_day)
        self._refresh_all()

    def _on_month_combo_changed(self, index: int) -> None:
        if index < 0:
            return
        data = self.month_combo.itemData(index)
        if not data:
            return
        new_year, new_month = data
        if (new_year, new_month) == (self.view_year, self.view_month):
            return
        _, max_day = calendar.monthrange(new_year, new_month)
        new_day = min(self.selected_date.day, max_day)
        self.view_year = new_year
        self.view_month = new_month
        self.selected_date = date(new_year, new_month, new_day)
        self._refresh_all()

    def go_today(self) -> None:
        self.today = date.today()
        self.select_date(self.today)

    def reload_schedule(self) -> None:
        self._load_from_path(self.data_path)

    def _load_from_path(self, path: Path) -> None:
        try:
            loaded = self.loader(path)
        except Exception as exc:
            QMessageBox.warning(
                self,
                "Błąd wczytywania grafiku",
                f"Nie udało się wczytać danych z:\n{path}\n\nSzczegóły: {exc}",
            )
            return

        self.schedule = loaded
        self.data_path = path

        months = list_available_months(self.schedule)
        if months and (self.view_year, self.view_month) not in months:
            new_year, new_month = months[-1]
            _, max_day = calendar.monthrange(new_year, new_month)
            self.view_year = new_year
            self.view_month = new_month
            self.selected_date = date(
                new_year, new_month, min(self.selected_date.day, max_day)
            )

        self._refresh_all()

    def _open_file_dialog(self) -> None:
        start_dir = str(
            self.data_path if self.data_path.is_dir() else self.data_path.parent
        )
        file_path, _ = QFileDialog.getOpenFileName(
            self,
            "Wybierz plik CSV z grafikiem",
            start_dir,
            "Pliki CSV (*.csv);;Wszystkie pliki (*)",
        )
        if file_path:
            self._load_from_path(Path(file_path))

    def _open_folder_dialog(self) -> None:
        start_dir = str(
            self.data_path if self.data_path.is_dir() else self.data_path.parent
        )
        dir_path = QFileDialog.getExistingDirectory(
            self,
            "Wybierz folder z plikami CSV",
            start_dir,
        )
        if dir_path:
            self._load_from_path(Path(dir_path))

    def keyPressEvent(self, event: QKeyEvent) -> None:
        key = event.key()
        if key == Qt.Key.Key_Left:
            self.step_day(-1)
        elif key == Qt.Key.Key_Right:
            self.step_day(1)
        elif key == Qt.Key.Key_Up:
            self.step_day(-7)
        elif key == Qt.Key.Key_Down:
            self.step_day(7)
        elif key == Qt.Key.Key_PageUp:
            self._shift_month(-1)
        elif key == Qt.Key.Key_PageDown:
            self._shift_month(1)
        elif key in (Qt.Key.Key_Home, Qt.Key.Key_T):
            self.go_today()
        elif key == Qt.Key.Key_R:
            self.reload_schedule()
        elif key == Qt.Key.Key_Escape:
            if self.active_filter is not None:
                self.set_filter(None)
        else:
            super().keyPressEvent(event)

    def changeEvent(self, event: QEvent) -> None:
        super().changeEvent(event)


def apply_dark_theme(app: QApplication) -> None:
    """Apply cross-platform 2026 dark Fusion theme and QSS to QApplication."""
    app.setStyle("Fusion")
    hints = app.styleHints()
    if hasattr(hints, "setColorScheme"):
        hints.setColorScheme(Qt.ColorScheme.Dark)

    palette = QPalette()
    palette.setColor(QPalette.ColorRole.Window, QColor("#111318"))
    palette.setColor(QPalette.ColorRole.WindowText, QColor("#eef2f8"))
    palette.setColor(QPalette.ColorRole.Base, QColor("#181b22"))
    palette.setColor(QPalette.ColorRole.AlternateBase, QColor("#1f2430"))
    palette.setColor(QPalette.ColorRole.Text, QColor("#eef2f8"))
    palette.setColor(QPalette.ColorRole.Button, QColor("#1f2430"))
    palette.setColor(QPalette.ColorRole.ButtonText, QColor("#eef2f8"))
    palette.setColor(QPalette.ColorRole.Highlight, QColor("#3b82f6"))
    palette.setColor(QPalette.ColorRole.HighlightedText, QColor("#ffffff"))
    app.setPalette(palette)
    app.setStyleSheet(APP_QSS)


def run_app(
    schedule: Schedule,
    data_path: Path,
    loader: Callable[[Path], Schedule],
    initial_date: date | None = None,
) -> None:
    """Launch the cross-platform PySide6 schedule viewer."""
    target_date = initial_date if initial_date is not None else date.today()
    app = QApplication.instance()
    if not isinstance(app, QApplication):
        app = QApplication([])
    apply_dark_theme(app)
    win = GrafikWindow(
        schedule=schedule,
        data_path=data_path,
        loader=loader,
        initial_date=target_date,
    )
    win.show()
    app.exec()
