"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { MONTH_NOMINATIVE, WEEKDAY_ABBR } from "@/lib/constants";
import { inferYearMonthFromFilename, parseScheduleCsv } from "@/lib/csv";
import { makeDate, weekdayIndex, yearMonthOf } from "@/lib/dates";
import {
  calendarLayout,
  countsToPlan,
  emptyPlan,
  filledDays,
  monthFileName,
  planFromSchedule,
  planToCsv,
  SHIFT_CODES,
  shiftCodeCss,
  shiftCodeLabel,
  type MonthPlan,
  type ShiftCode,
  type WeekStart,
} from "@/lib/panel";
import { analyzeGrid, analyzeScreenshot, type CellResult, type ImageLike } from "@/lib/photo";
import { listAvailableMonths } from "@/lib/schedule";
import { Logo } from "./Logo";

type Tab = "csv" | "foto";
type Message = { kind: "ok" | "error" | "info"; text: string };

/** `screen` = zrzut ekranu z telefonu, `paper` = zdjęcie papierowego kalendarza. */
type PhotoMode = "screen" | "paper";

interface PhotoSettings {
  mode: PhotoMode;
  /** Obszar siatki kalendarza w % obrazu. */
  crop: { l: number; t: number; r: number; b: number };
  weekStart: WeekStart;
  /** 0 = automatycznie. */
  rows: number;
  /** Średnica kropki w % komórki. */
  dotSize: number;
  sensitivity: number;
}

const PAPER_CROP = { l: 3, t: 12, r: 97, b: 97 };
/** Typowy zrzut z telefonu: siatka miesiąca zajmuje pas pod nagłówkiem, niżej jest lista wydarzeń. */
const SCREEN_CROP = { l: 0, t: 15, r: 100, b: 60 };

const DEFAULT_PHOTO: PhotoSettings = {
  mode: "screen",
  crop: SCREEN_CROP,
  weekStart: "mon",
  rows: 0,
  dotSize: 8,
  sensitivity: 1,
};

const MAX_IMAGE_SIDE = 1800;
const MIN_CROP_SPAN = 10;

interface PanelProps {
  today: string;
  canSave: boolean;
  /** Serwer wymaga hasła do zapisu (PANEL_PASSWORD). */
  needsPassword?: boolean;
  /** Powód wyłączenia zapisu, pokazywany pod przyciskami. */
  disabledReason?: string;
}

function csvNameFor(name: string, year: number, month: number): string {
  try {
    inferYearMonthFromFilename(name);
    return name;
  } catch {
    return monthFileName(year, month); // plik z kolumną `dzien` bez miesiąca w nazwie → bierzemy wybrany miesiąc
  }
}

export function Panel({ today, canSave, needsPassword = false, disabledReason }: PanelProps) {
  const [tab, setTab] = useState<Tab>("csv");
  const [ym, setYm] = useState(() => yearMonthOf(today));
  const { year, month } = ym;
  const [plans, setPlans] = useState<Record<Tab, MonthPlan | null>>({ csv: null, foto: null });
  const [csvSource, setCsvSource] = useState<{ name: string; text: string } | null>(null);
  const [photo, setPhoto] = useState<PhotoSettings>(DEFAULT_PHOTO);
  const [photoInfo, setPhotoInfo] = useState<{ name: string } | null>(null);
  const [cells, setCells] = useState<CellResult[]>([]);
  /** Wykryta średnica kropki na zrzucie (px); `null` = nie znaleziono kropek. */
  const [screenDot, setScreenDot] = useState<number | null | undefined>(undefined);
  const [suspicious, setSuspicious] = useState<number[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");

  const imageRef = useRef<ImageLike | null>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const viewRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const plan = plans[tab];

  // ——— CSV ———

  function loadCsv(source: { name: string; text: string }, y: number, m: number, jump: boolean) {
    try {
      const schedule = parseScheduleCsv(source.text, csvNameFor(source.name, y, m));
      const months = listAvailableMonths(schedule);
      if (months.length === 0) throw new Error("Plik nie zawiera żadnych dni.");
      const target = jump && !months.some((x) => x.year === y && x.month === m) ? months[0]! : { year: y, month: m };
      const { plan: loaded, skipped } = planFromSchedule(schedule, target.year, target.month);
      setYm(target);
      setPlans((prev) => ({ ...prev, csv: loaded }));

      const notes: string[] = [];
      if (jump && months.length > 1) {
        notes.push(
          `Plik zawiera ${months.length} miesięcy (${months.map((x) => `${x.year}-${String(x.month).padStart(2, "0")}`).join(", ")}) — pokazano ${MONTH_NOMINATIVE[target.month]} ${target.year}; inny wybierzesz w polu „Miesiąc”.`,
        );
      }
      if (skipped) notes.push(`Pominięto ${skipped} dni z niestandardową zmianą (inną niż 1/2/3/W).`);
      setMessage(notes.length ? { kind: "info", text: notes.join(" ") } : null);
    } catch (error) {
      setPlans((prev) => ({ ...prev, csv: null }));
      setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    }
  }

  async function onCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const source = { name: file.name, text: await file.text() };
    setCsvSource(source);
    loadCsv(source, year, month, true);
  }

  function changeMonth(y: number, m: number) {
    setYm({ year: y, month: m });
    if (csvSource) loadCsv(csvSource, y, m, false);
  }

  // ——— zdjęcie ———

  async function onPhotoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = "#fff"; // przezroczyste PNG-i traktujemy jak biały papier
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      baseRef.current = canvas;
      imageRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // Wysoki obraz (proporcje telefonu) to prawie na pewno zrzut ekranu; reszta — zdjęcie papieru.
      const screen = canvas.height / canvas.width > 1.6;
      setPhoto((prev) => ({ ...prev, mode: screen ? "screen" : "paper", crop: screen ? SCREEN_CROP : PAPER_CROP }));
      setMessage(null);
      setPhotoInfo({ name: file.name });
    } catch {
      setMessage({
        kind: "error",
        text: "Nie można odczytać zdjęcia. Użyj pliku JPG lub PNG (zdjęcie HEIC z iPhone'a zapisz najpierw jako JPG).",
      });
    }
  }

  function updatePhoto(patch: Partial<PhotoSettings>) {
    setPhoto((prev) => ({ ...prev, ...patch }));
  }

  // Zaznaczanie ramki siatki myszą / palcem bezpośrednio na podglądzie.
  function pointerPercent(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(100, Math.max(0, v));
    return {
      x: clamp(((event.clientX - box.left) / box.width) * 100),
      y: clamp(((event.clientY - box.top) / box.height) * 100),
    };
  }

  function onCanvasDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = pointerPercent(event);
  }

  function onCanvasMove(event: PointerEvent<HTMLCanvasElement>) {
    const start = dragRef.current;
    if (!start) return;
    const now = pointerPercent(event);
    const crop = {
      l: Math.min(start.x, now.x),
      r: Math.max(start.x, now.x),
      t: Math.min(start.y, now.y),
      b: Math.max(start.y, now.y),
    };
    if (crop.r - crop.l >= MIN_CROP_SPAN && crop.b - crop.t >= MIN_CROP_SPAN) {
      setPhoto((prev) => ({ ...prev, crop }));
    }
  }

  function onCanvasUp() {
    dragRef.current = null;
  }

  // Odczyt kropek (z lekkim opóźnieniem, żeby suwaki nie dławiły przeglądarki).
  useEffect(() => {
    const img = imageRef.current;
    if (!photoInfo || !img) return;
    const timer = setTimeout(() => {
      const layout = calendarLayout(year, month, photo.weekStart, photo.rows);
      const { crop } = photo;
      const rect = {
        x: (crop.l / 100) * img.width,
        y: (crop.t / 100) * img.height,
        w: ((crop.r - crop.l) / 100) * img.width,
        h: ((crop.b - crop.t) / 100) * img.height,
      };
      let result: CellResult[];
      if (photo.mode === "screen") {
        const shot = analyzeScreenshot(img, rect, layout.cols, layout.rows, photo.sensitivity);
        result = shot.cells;
        setScreenDot(shot.dotDiameter);
      } else {
        result = analyzeGrid(img, rect, layout.cols, layout.rows, {
          dotSize: photo.dotSize / 100,
          sensitivity: photo.sensitivity,
        });
      }
      const detected = countsToPlan(result.map((c) => c.count), layout);
      setCells(result);
      setSuspicious(detected.suspicious);
      setPlans((prev) => ({ ...prev, foto: detected.plan }));
    }, 150);
    return () => clearTimeout(timer);
  }, [photoInfo, photo, year, month]);

  // Podgląd zdjęcia z nałożoną siatką, numerami dni i wykrytymi kropkami.
  useEffect(() => {
    const view = viewRef.current;
    const base = baseRef.current;
    if (tab !== "foto" || !view || !base || !photoInfo) return;
    view.width = base.width;
    view.height = base.height;
    const ctx = view.getContext("2d")!;
    ctx.drawImage(base, 0, 0);

    const layout = calendarLayout(year, month, photo.weekStart, photo.rows);
    const { crop } = photo;
    const x = (crop.l / 100) * view.width;
    const y = (crop.t / 100) * view.height;
    const w = ((crop.r - crop.l) / 100) * view.width;
    const h = ((crop.b - crop.t) / 100) * view.height;
    const cw = w / layout.cols;
    const ch = h / layout.rows;
    const lw = Math.max(2, view.width / 450);

    ctx.lineWidth = lw;
    ctx.strokeStyle = "#3b82f6";
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = 0.55;
    for (let c = 1; c < layout.cols; c++) {
      ctx.beginPath();
      ctx.moveTo(x + c * cw, y);
      ctx.lineTo(x + c * cw, y + h);
      ctx.stroke();
    }
    for (let r = 1; r < layout.rows; r++) {
      ctx.beginPath();
      ctx.moveTo(x, y + r * ch);
      ctx.lineTo(x + w, y + r * ch);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const fontSize = Math.max(11, Math.min(cw, ch) * 0.2);
    ctx.font = `700 ${fontSize}px sans-serif`;
    ctx.textBaseline = "top";
    for (let day = 1; day <= layout.days; day++) {
      const index = layout.offset + day - 1;
      const text = String(day);
      const tx = x + (index % layout.cols) * cw + 3;
      const ty = y + Math.floor(index / layout.cols) * ch + 2;
      ctx.lineWidth = fontSize / 4;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.strokeText(text, tx, ty);
      ctx.fillStyle = suspicious.includes(day) ? "#f87171" : "#fde047";
      ctx.fillText(text, tx, ty);
    }

    ctx.lineWidth = lw;
    ctx.strokeStyle = "#4ade80";
    for (const cell of cells) {
      for (const dot of cell.dots) {
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, Math.max(5, lw * 2.5), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [tab, photoInfo, photo, year, month, cells, suspicious]);

  // ——— edycja, zapis, pobranie ———

  function setDay(index: number, code: ShiftCode | null) {
    setPlans((prev) => {
      const current = prev[tab];
      if (!current) return prev;
      const next = [...current];
      const before = next[index];
      next[index] = code === null ? null : before && before.code === code ? before : { code };
      return { ...prev, [tab]: next };
    });
  }

  function clearPlan() {
    setPlans((prev) => ({ ...prev, [tab]: emptyPlan(year, month) }));
  }

  function download() {
    if (!plan) return;
    const url = URL.createObjectURL(new Blob([planToCsv(plan)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = monthFileName(year, month);
    link.click();
    URL.revokeObjectURL(url);
  }

  async function save(overwrite = false): Promise<void> {
    if (!plan) return;
    setBusy(true);
    try {
      const response = await fetch("/api/panel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ year, month, csv: planToCsv(plan), overwrite, password }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fileName?: string;
        overwrote?: boolean;
        location?: string;
      };
      if (response.status === 409) {
        if (window.confirm(`Plik ${data.fileName} już istnieje. Nadpisać go?`)) return await save(true);
        setMessage({ kind: "info", text: "Anulowano — istniejący plik został bez zmian." });
        return;
      }
      if (!response.ok) throw new Error(data.error ?? `Błąd serwera (${response.status}).`);
      setMessage({
        kind: "ok",
        text: `Zapisano ${data.fileName}${data.overwrote ? " (nadpisano istniejący miesiąc)" : ""}. Odśwież grafik, by zobaczyć zmiany.`,
      });
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  }

  const filled = plan ? filledDays(plan) : 0;

  return (
    <div className="app">
      <header className="header-bar">
        <Logo />
        <span className="header-divider" aria-hidden="true" />
        <h1 className="month-title panel-title">Panel</h1>
        <span className="spacer" />
        <Link className="btn" href="/">
          ← Grafik
        </Link>
      </header>

      <main className="panel">
        <div className="panel-toolbar">
          <div className="segmented" role="tablist" aria-label="Źródło grafiku">
            <button type="button" className="segment" aria-pressed={tab === "csv"} onClick={() => setTab("csv")}>
              Plik CSV
            </button>
            <button type="button" className="segment" aria-pressed={tab === "foto"} onClick={() => setTab("foto")}>
              Zrzut ekranu / zdjęcie
            </button>
          </div>
          <span className="spacer" />
          <select
            className="month-combo"
            value={month}
            onChange={(e) => changeMonth(year, Number(e.target.value))}
            aria-label="Miesiąc"
          >
            {Object.entries(MONTH_NOMINATIVE).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <input
            className="text-input panel-year"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isInteger(value) && value >= 2000 && value <= 2100) changeMonth(value, month);
            }}
            aria-label="Rok"
          />
        </div>

        {tab === "csv" && (
          <section className="card panel-card">
            <p className="meta">
              Kolumny: <b>dzien</b> (lub <b>data</b> jako RRRR-MM-DD) i <b>zmiana</b> (1, 2, 3, W), opcjonalnie{" "}
              <b>godziny</b>. Gdy nazwa pliku nie zawiera miesiąca (np. <code>2027-02.csv</code>), użyję miesiąca wybranego
              powyżej.
            </p>
            <input type="file" className="file-input" accept=".csv,text/csv,text/plain" onChange={onCsvFile} aria-label="Plik CSV" />
            {csvSource && <p className="meta">Wczytano: {csvSource.name}</p>}
          </section>
        )}

        {tab === "foto" && (
          <section className="card panel-card">
            <p className="meta">
              Zrzut ekranu kalendarza z telefonu albo zdjęcie kalendarza na papierze. <b>1 kropka</b> = 1. zmiana, <b>2</b> =
              2. zmiana, <b>3</b> = 3. zmiana, <b>brak kropek</b> = wolne. Obraz nie opuszcza przeglądarki.
            </p>
            <input type="file" className="file-input" accept="image/*" onChange={onPhotoFile} aria-label="Zrzut ekranu lub zdjęcie kalendarza" />

            {photoInfo && (
              <>
                <div className="photo-controls">
                  <label className="field">
                    <span className="meta">Rodzaj obrazu</span>
                    <select
                      className="month-combo"
                      value={photo.mode}
                      onChange={(e) => updatePhoto({ mode: e.target.value as PhotoMode })}
                    >
                      <option value="screen">Zrzut ekranu</option>
                      <option value="paper">Zdjęcie papieru</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="meta">Tydzień zaczyna się od</span>
                    <select
                      className="month-combo"
                      value={photo.weekStart}
                      onChange={(e) => updatePhoto({ weekStart: e.target.value as WeekStart })}
                    >
                      <option value="mon">poniedziałku</option>
                      <option value="sun">niedzieli</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="meta">Liczba wierszy</span>
                    <select
                      className="month-combo"
                      value={photo.rows}
                      onChange={(e) => updatePhoto({ rows: Number(e.target.value) })}
                    >
                      <option value={0}>automatycznie</option>
                      <option value={5}>5</option>
                      <option value={6}>6</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="meta">Czułość: {photo.sensitivity.toFixed(1)}</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.1}
                      value={photo.sensitivity}
                      onChange={(e) => updatePhoto({ sensitivity: Number(e.target.value) })}
                    />
                  </label>
                  {photo.mode === "paper" && (
                    <label className="field">
                      <span className="meta">Wielkość kropki: {photo.dotSize}%</span>
                      <input
                        type="range"
                        min={2}
                        max={25}
                        step={0.5}
                        value={photo.dotSize}
                        onChange={(e) => updatePhoto({ dotSize: Number(e.target.value) })}
                      />
                    </label>
                  )}
                </div>
                <canvas
                  ref={viewRef}
                  className="photo-canvas"
                  aria-label="Podgląd z siatką — przeciągnij, aby zaznaczyć dni"
                  onPointerDown={onCanvasDown}
                  onPointerMove={onCanvasMove}
                  onPointerUp={onCanvasUp}
                  onPointerCancel={onCanvasUp}
                />
                <p className="meta">
                  Przeciągnij na obrazie ramkę wokół samych dni (bez nazw dni tygodnia). Żółte numery muszą zgadzać się z
                  kalendarzem, zielone kółka to wykryte kropki. Zmiana ustawień nadpisuje ręczne poprawki.
                  {photo.mode === "screen" && screenDot !== undefined && (
                    <>
                      {" "}
                      {screenDot === null
                        ? "Nie znaleziono kropek — sprawdź ramkę lub zwiększ czułość."
                        : `Wykryty rozmiar kropki: ok. ${Math.round(screenDot)} px.`}
                    </>
                  )}
                </p>
              </>
            )}
          </section>
        )}

        {message && (
          <div className="panel-message" data-kind={message.kind} role={message.kind === "error" ? "alert" : "status"}>
            {message.text}
          </div>
        )}

        {plan && (
          <section className="card panel-card">
            <div className="card-head">
              <h2 className="section-title">
                {MONTH_NOMINATIVE[month]!.toUpperCase()} {year}
              </h2>
              <span className="meta" data-testid="plan-count">
                Wypełniono {filled} z {plan.length} dni
              </span>
            </div>
            {tab === "foto" && suspicious.length > 0 && (
              <div className="error-text">
                Dni {suspicious.join(", ")}: wykryto więcej niż 3 kropki — wybierz zmianę ręcznie.
              </div>
            )}
            <PlanGrid
              year={year}
              month={month}
              plan={plan}
              flagged={tab === "foto" ? suspicious : []}
              dots={tab === "foto" ? cells.map((c) => c.count) : null}
              layoutOffset={tab === "foto" ? calendarLayout(year, month, photo.weekStart, photo.rows).offset : 0}
              onChange={setDay}
            />
            <div className="panel-actions">
              <button type="button" className="btn" onClick={clearPlan}>
                Wyczyść
              </button>
              <span className="spacer" />
              {needsPassword && canSave && (
                <input
                  className="text-input panel-password"
                  type="password"
                  placeholder="Hasło do panelu"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-label="Hasło do panelu"
                />
              )}
              <button type="button" className="btn" onClick={download} disabled={filled === 0}>
                Pobierz {monthFileName(year, month)}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void save()}
                disabled={busy || filled === 0 || !canSave || (needsPassword && !password)}
                title={canSave ? undefined : (disabledReason ?? "Zapis jest wyłączony — pobierz plik i dodaj go do folderu csv/")}
              >
                Zapisz
              </button>
            </div>
            {!canSave && (
              <p className="meta">
                {disabledReason ?? "Zapis jest tu wyłączony."} Pobierz CSV, dodaj go do folderu <code>csv/</code> w
                projekcie i wdróż ponownie.
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

interface PlanGridProps {
  year: number;
  month: number;
  plan: MonthPlan;
  flagged: number[];
  /** Liczba wykrytych kropek na komórkę (tylko tryb zdjęcia). */
  dots: number[] | null;
  layoutOffset: number;
  onChange: (index: number, code: ShiftCode | null) => void;
}

function PlanGrid({ year, month, plan, flagged, dots, layoutOffset, onChange }: PlanGridProps) {
  const lead = weekdayIndex(makeDate(year, month, 1));
  return (
    <div className="plan-grid" data-testid="plan-grid">
      {WEEKDAY_ABBR.map((name) => (
        <div key={name} className="plan-head">
          {name}
        </div>
      ))}
      {Array.from({ length: lead }, (_, i) => (
        <div key={`lead-${i}`} />
      ))}
      {plan.map((day, index) => {
        const code = day?.code ?? null;
        const count = dots ? dots[layoutOffset + index] : undefined;
        return (
          <div
            key={index}
            className="plan-day"
            data-shift={shiftCodeCss(code)}
            data-flagged={flagged.includes(index + 1) || undefined}
            data-testid={`plan-day-${index + 1}`}
          >
            <div className="plan-day-top">
              <span className="plan-day-num">{index + 1}</span>
              {count !== undefined && count > 0 && <span className="plan-dots" aria-hidden="true">{"●".repeat(Math.min(count, 6))}</span>}
            </div>
            <select
              className="plan-select"
              value={code === null ? "" : String(code)}
              aria-label={`Dzień ${index + 1}`}
              onChange={(e) => onChange(index, e.target.value === "" ? null : (Number(e.target.value) as ShiftCode))}
            >
              <option value="">—</option>
              {SHIFT_CODES.map((c) => (
                <option key={c} value={c}>
                  {shiftCodeLabel(c)}
                </option>
              ))}
            </select>
            {day?.hours && <span className="plan-hours">{day.hours}</span>}
          </div>
        );
      })}
    </div>
  );
}
