import { describe, expect, it } from "vitest";
import { analyzeGrid, analyzeScreenshot, erode, type ImageLike } from "./photo";

const CELL = 100;
const COLS = 7;

/** Syntetyczne zdjęcie kalendarza: papier, linie siatki, cyfra z cienkich kresek i kropki o promieniu 9 px. */
function makeCalendar(rows: number, dotsPerCell: number[], opts: { noise?: boolean; touching?: boolean } = {}): ImageLike {
  const width = COLS * CELL;
  const height = rows * CELL;
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const set = (x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  const rect = (x0: number, y0: number, w: number, h: number, c: [number, number, number]) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, ...c);
  };
  const disk = (cx: number, cy: number, r: number, c: [number, number, number]) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) set(x, y, ...c);
  };

  rect(0, 0, width, height, [245, 240, 230]);
  for (let c = 0; c <= COLS; c++) rect(Math.min(c * CELL, width - 2), 0, 2, height, [60, 60, 60]);
  for (let r = 0; r <= rows; r++) rect(0, Math.min(r * CELL, height - 2), width, 2, [60, 60, 60]);

  dotsPerCell.forEach((count, index) => {
    const x0 = (index % COLS) * CELL;
    const y0 = Math.floor(index / COLS) * CELL;
    // „cyfra”: dwie cienkie kreski w lewym górnym rogu
    rect(x0 + 8, y0 + 8, 3, 22, [30, 30, 30]);
    rect(x0 + 8, y0 + 8, 14, 3, [30, 30, 30]);
    for (let k = 0; k < count; k++) {
      const spacing = opts.touching ? 18 : 28;
      disk(x0 + 30 + k * spacing, y0 + 68, 9, [20, 30, 120]);
    }
  });

  if (opts.noise) {
    for (let i = 0; i < width * height; i++) {
      const n = Math.round((rand() - 0.5) * 24);
      for (let ch = 0; ch < 3; ch++) data[i * 4 + ch] = Math.max(0, Math.min(255, data[i * 4 + ch]! + n));
    }
  }
  return { width, height, data };
}

const rows = 3;
const expected = [0, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 0, 1, 2, 0, 0, 0, 0, 0, 0, 1];
const area = { x: 0, y: 0, w: COLS * CELL, h: rows * CELL };
const params = { dotSize: 0.18, sensitivity: 1 };
const counts = (img: ImageLike) => analyzeGrid(img, area, COLS, rows, params).map((c) => c.count);

describe("analyzeGrid", () => {
  it("liczy kropki i ignoruje linie siatki oraz cyfry", () => {
    expect(counts(makeCalendar(rows, expected))).toEqual(expected);
  });

  it("działa z szumem jak na zdjęciu", () => {
    expect(counts(makeCalendar(rows, expected, { noise: true }))).toEqual(expected);
  });

  it("rozdziela stykające się kropki", () => {
    expect(counts(makeCalendar(rows, expected, { touching: true }))).toEqual(expected);
  });

  it("pusty kalendarz daje same zera", () => {
    expect(counts(makeCalendar(rows, new Array(21).fill(0)))).toEqual(new Array(21).fill(0));
  });

  it("zwraca środki kropek w układzie współrzędnych obrazu", () => {
    const cells = analyzeGrid(makeCalendar(rows, expected), area, COLS, rows, params);
    const dot = cells[1]!.dots[0]!; // komórka (0,1) z jedną kropką
    expect(dot.x).toBeCloseTo(CELL + 30, 0);
    expect(dot.y).toBeCloseTo(68, 0);
  });
});

describe("erode", () => {
  it("usuwa cienkie linie, zostawia grube plamy", () => {
    const w = 20;
    const mask = new Uint8Array(w * w);
    for (let x = 0; x < w; x++) mask[3 * w + x] = 1; // linia 1 px
    for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) mask[y * w + x] = 1; // plama 8x8
    const out = erode(mask, w, w, 2);
    expect(out.reduce((s, v) => s + v, 0)).toBe(16); // rdzeń 4x4
    expect(out[3 * w + 10]).toBe(0);
  });
});

// ——— zrzut ekranu z telefonu ———

type Rgb = [number, number, number];

/** Komórki 150×200 px: cyfra-pierścień i „1”, kropki o średnicy 12 px pod spodem, ewentualnie zaznaczenie „dzisiaj”. */
function makeScreenshot(
  dotsPerCell: number[],
  opts: { dark?: boolean; touching?: boolean; todayIndex?: number; colors?: Rgb[] } = {},
): ImageLike {
  const cw = 150;
  const ch = 200;
  const width = COLS * cw;
  const height = Math.ceil(dotsPerCell.length / COLS) * ch;
  const bg: Rgb = opts.dark ? [18, 18, 20] : [255, 255, 255];
  const fg: Rgb = opts.dark ? [240, 240, 240] : [20, 20, 20];
  const data = new Uint8ClampedArray(width * height * 4);
  const set = (x: number, y: number, c: Rgb) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    data[i] = c[0];
    data[i + 1] = c[1];
    data[i + 2] = c[2];
    data[i + 3] = 255;
  };
  const fillRect = (x0: number, y0: number, w: number, h: number, c: Rgb) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, c);
  };
  const ring = (cx: number, cy: number, outer: number, inner: number, c: Rgb) => {
    for (let y = cy - outer; y <= cy + outer; y++)
      for (let x = cx - outer; x <= cx + outer; x++) {
        const d2 = (x - cx) ** 2 + (y - cy) ** 2;
        if (d2 <= outer * outer && d2 >= inner * inner) set(x, y, c);
      }
  };
  const disk = (cx: number, cy: number, r: number, c: Rgb) => ring(cx, cy, r, 0, c);

  fillRect(0, 0, width, height, bg);
  for (let r = 1; r < Math.ceil(dotsPerCell.length / COLS); r++) fillRect(0, r * ch, width, 1, [200, 200, 200]);

  dotsPerCell.forEach((count, index) => {
    const x0 = (index % COLS) * cw;
    const y0 = Math.floor(index / COLS) * ch;
    const cx = x0 + cw / 2;
    if (index === opts.todayIndex) disk(cx, y0 + 50, 38, [220, 40, 40]);
    // dwie cyfry: „1” (pionowa belka) i „0” (pierścień)
    fillRect(cx - 24, y0 + 32, 8, 36, index === opts.todayIndex ? [255, 255, 255] : fg);
    ring(cx + 8, y0 + 50, 20, 12, index === opts.todayIndex ? [255, 255, 255] : fg);
    const gap = opts.touching ? 12 : 22;
    const colors = opts.colors ?? [[0, 122, 255]];
    for (let k = 0; k < count; k++) {
      disk(Math.round(cx - ((count - 1) * gap) / 2 + k * gap), y0 + 120, 6, colors[k % colors.length]!);
    }
  });
  return { width, height, data };
}

describe("analyzeScreenshot", () => {
  const shotRows = 3;
  const shotArea = { x: 0, y: 0, w: COLS * 150, h: shotRows * 200 };
  const run = (img: ImageLike) => analyzeScreenshot(img, shotArea, COLS, shotRows);
  const shotCounts = (img: ImageLike) => run(img).cells.map((c) => c.count);

  it("liczy kropki pod cyframi i sam wykrywa ich rozmiar", () => {
    const result = run(makeScreenshot(expected));
    expect(result.cells.map((c) => c.count)).toEqual(expected);
    expect(result.dotDiameter).toBeGreaterThan(10);
    expect(result.dotDiameter).toBeLessThan(14);
  });

  it("działa w trybie ciemnym i z różnokolorowymi kropkami", () => {
    const colors: Rgb[] = [[255, 59, 48], [52, 199, 89], [255, 204, 0]];
    expect(shotCounts(makeScreenshot(expected, { dark: true, colors }))).toEqual(expected);
  });

  it("nie myli zaznaczenia „dzisiaj” z kropką", () => {
    expect(shotCounts(makeScreenshot(expected, { todayIndex: 8 }))).toEqual(expected);
  });

  it("liczy stykające się kropki po szerokości plamy", () => {
    expect(shotCounts(makeScreenshot(expected, { touching: true }))).toEqual(expected);
  });

  it("bez kropek: same zera i brak rozmiaru", () => {
    const result = run(makeScreenshot(new Array(21).fill(0)));
    expect(result.cells.every((c) => c.count === 0)).toBe(true);
    expect(result.dotDiameter).toBeNull();
  });
});
