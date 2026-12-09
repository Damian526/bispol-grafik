/**
 * Odczyt kropek z zdjęcia kalendarza — czysta logika na surowych pikselach RGBA (bez zależności od przeglądarki).
 *
 * Dla każdej komórki siatki:
 *  1. tło (papier) = mediana koloru komórki, więc cień czy żółtawy papier nie przeszkadzają,
 *  2. „tusz” = piksele wyraźnie różne od tła,
 *  3. erozja usuwa cienkie elementy (linie siatki, cyfry), a kropki (grube, wypełnione) zostają,
 *  4. liczba kropek = liczba spójnych plam po erozji (stykające się kropki zwykle się rozdzielają).
 */

export interface ImageLike {
  width: number;
  height: number;
  /** RGBA, 4 bajty na piksel. */
  data: Uint8ClampedArray | Uint8Array;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DetectParams {
  /** Średnica kropki jako ułamek mniejszego wymiaru komórki (np. 0.08 = 8%). */
  dotSize: number;
  /** Czułość: >1 wykrywa też jaśniejsze kropki, <1 odrzuca słabszy szum. */
  sensitivity: number;
}

export const DEFAULT_PARAMS: DetectParams = { dotSize: 0.08, sensitivity: 1 };

export interface CellResult {
  count: number;
  /** Środki wykrytych kropek we współrzędnych obrazu. */
  dots: { x: number; y: number }[];
}

const CELL_INSET = 0.04;
const MIN_THRESHOLD = 70;
const MAX_THRESHOLD = 150;
const ERODE_RATIO = 0.2;

function median(hist: Uint32Array, total: number): number {
  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i]!;
    if (acc >= half) return i;
  }
  return 255;
}

/** Odległość koloru każdego piksela od mediany koloru komórki (0–765). */
function cellDistances(img: ImageLike, x0: number, y0: number, w: number, h: number): Uint16Array {
  const hr = new Uint32Array(256);
  const hg = new Uint32Array(256);
  const hb = new Uint32Array(256);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = (y * img.width + x) * 4;
      hr[img.data[i]!]!++;
      hg[img.data[i + 1]!]!++;
      hb[img.data[i + 2]!]!++;
    }
  }
  const total = w * h;
  const br = median(hr, total);
  const bg = median(hg, total);
  const bb = median(hb, total);

  const dist = new Uint16Array(total);
  let k = 0;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++, k++) {
      const i = (y * img.width + x) * 4;
      dist[k] = Math.abs(img.data[i]! - br) + Math.abs(img.data[i + 1]! - bg) + Math.abs(img.data[i + 2]! - bb);
    }
  }
  return dist;
}

/** Próg Otsu na histogramie odległości (w jednostkach odległości 0–765). */
function otsuThreshold(all: Uint16Array[]): number {
  const hist = new Float64Array(256);
  let total = 0;
  for (const dist of all) {
    for (let i = 0; i < dist.length; i++) hist[Math.min(255, Math.floor(dist[i]! / 3))]!++;
    total += dist.length;
  }
  if (total === 0) return MIN_THRESHOLD;

  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]!;
  let weightBg = 0;
  let sumBg = 0;
  let best = 0;
  let bestBin = 0;
  for (let t = 0; t < 256; t++) {
    weightBg += hist[t]!;
    if (weightBg === 0) continue;
    const weightFg = total - weightBg;
    if (weightFg === 0) break;
    sumBg += t * hist[t]!;
    const meanBg = sumBg / weightBg;
    const meanFg = (sumAll - sumBg) / weightFg;
    const between = weightBg * weightFg * (meanBg - meanFg) ** 2;
    if (between > best) {
      best = between;
      bestBin = t;
    }
  }
  return (bestBin + 1) * 3;
}

/** Erozja maską kwadratową o promieniu `r` (poza obrazem = 0). Zwraca nową maskę. */
export function erode(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask.slice();
  const horizontal = new Uint8Array(w * h);
  const prefix = new Int32Array(Math.max(w, h) + 1);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) prefix[x + 1] = prefix[x]! + mask[y * w + x]!;
    for (let x = r; x < w - r; x++) {
      if (prefix[x + r + 1]! - prefix[x - r]! === 2 * r + 1) horizontal[y * w + x] = 1;
    }
  }

  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) prefix[y + 1] = prefix[y]! + horizontal[y * w + x]!;
    for (let y = r; y < h - r; y++) {
      if (prefix[y + r + 1]! - prefix[y - r]! === 2 * r + 1) out[y * w + x] = 1;
    }
  }
  return out;
}

interface Blob {
  area: number;
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function findBlobs(mask: Uint8Array, w: number, h: number): Blob[] {
  const seen = new Uint8Array(w * h);
  const blobs: Blob[] = [];
  const stack: number[] = [];

  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const blob: Blob = { area: 0, cx: 0, cy: 0, minX: w, maxX: 0, minY: h, maxY: 0 };
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      blob.area++;
      blob.cx += x;
      blob.cy += y;
      if (x < blob.minX) blob.minX = x;
      if (x > blob.maxX) blob.maxX = x;
      if (y < blob.minY) blob.minY = y;
      if (y > blob.maxY) blob.maxY = y;
      if (x > 0 && mask[p - 1] && !seen[p - 1]) (seen[p - 1] = 1), stack.push(p - 1);
      if (x < w - 1 && mask[p + 1] && !seen[p + 1]) (seen[p + 1] = 1), stack.push(p + 1);
      if (y > 0 && mask[p - w] && !seen[p - w]) (seen[p - w] = 1), stack.push(p - w);
      if (y < h - 1 && mask[p + w] && !seen[p + w]) (seen[p + w] = 1), stack.push(p + w);
    }
    blob.cx /= blob.area;
    blob.cy /= blob.area;
    blobs.push(blob);
  }
  return blobs;
}

/** Pole rdzenia idealnej kropki o średnicy `d` po erozji o promieniu `r` (liczone, nie przybliżane). */
function expectedCoreArea(d: number, r: number): number {
  const size = Math.ceil(d) + 2 * r + 4;
  const mask = new Uint8Array(size * size);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x - c) ** 2 + (y - c) ** 2 <= (d / 2) ** 2) mask[y * size + x] = 1;
    }
  }
  return erode(mask, size, size, r).reduce((sum, v) => sum + v, 0);
}

interface Region {
  x0: number;
  y0: number;
  w: number;
  h: number;
  dist: Uint16Array | null;
}

/** Dzieli prostokąt na komórki, liczy odległości od tła i wybiera próg „tuszu”. */
function prepareGrid(img: ImageLike, rect: Rect, cols: number, rows: number, sensitivity: number) {
  const cellW = rect.w / cols;
  const cellH = rect.h / rows;
  const regions: Region[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.max(0, Math.round(rect.x + c * cellW + cellW * CELL_INSET));
      const y0 = Math.max(0, Math.round(rect.y + r * cellH + cellH * CELL_INSET));
      const x1 = Math.min(img.width, Math.round(rect.x + (c + 1) * cellW - cellW * CELL_INSET));
      const y1 = Math.min(img.height, Math.round(rect.y + (r + 1) * cellH - cellH * CELL_INSET));
      const w = x1 - x0;
      const h = y1 - y0;
      regions.push({ x0, y0, w, h, dist: w >= 3 && h >= 3 ? cellDistances(img, x0, y0, w, h) : null });
    }
  }
  const otsu = otsuThreshold(regions.flatMap((r) => (r.dist ? [r.dist] : [])));
  const threshold = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, otsu)) / Math.max(0.1, sensitivity);
  return { regions, threshold, cellW, cellH };
}

function inkMask(dist: Uint16Array, threshold: number): Uint8Array {
  const ink = new Uint8Array(dist.length);
  for (let i = 0; i < ink.length; i++) ink[i] = dist[i]! >= threshold ? 1 : 0;
  return ink;
}

/**
 * Zdjęcie papierowego kalendarza: liczy kropki w każdej komórce siatki `cols` × `rows`
 * rozpiętej na prostokącie `rect` (współrzędne w pikselach obrazu). Wynik: `cols * rows` komórek, wiersz po wierszu.
 */
export function analyzeGrid(
  img: ImageLike,
  rect: Rect,
  cols: number,
  rows: number,
  params: DetectParams = DEFAULT_PARAMS,
): CellResult[] {
  const { regions, threshold, cellW, cellH } = prepareGrid(img, rect, cols, rows, params.sensitivity);

  const diameter = Math.max(4, params.dotSize * Math.min(cellW, cellH));
  const erodeRadius = Math.max(1, Math.round(diameter * ERODE_RATIO));
  const coreArea = Math.max(1, expectedCoreArea(diameter, erodeRadius));

  return regions.map(({ x0, y0, w, h, dist }): CellResult => {
    if (!dist) return { count: 0, dots: [] };
    const dots: CellResult["dots"] = [];
    for (const blob of findBlobs(erode(inkMask(dist, threshold), w, h, erodeRadius), w, h)) {
      const bw = blob.maxX - blob.minX + 1;
      const bh = blob.maxY - blob.minY + 1;
      const compact = Math.max(bw, bh) <= 2.5 * Math.min(bw, bh);
      if (blob.area >= coreArea * 0.3 && blob.area <= coreArea * 12 && compact) {
        dots.push({ x: x0 + blob.cx, y: y0 + blob.cy });
      }
    }
    dots.sort((a, b) => a.x - b.x);
    return { count: dots.length, dots };
  });
}

export interface ScreenshotResult {
  cells: CellResult[];
  /** Wykryta średnica kropki w pikselach obrazu; `null`, gdy nie znaleziono żadnej kropki. */
  dotDiameter: number | null;
}

const median1 = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
};

/**
 * Zrzut ekranu z telefonu (czysty, bez perspektywy): kropki to małe, pełne, okrągłe plamy,
 * a cyfry dni, zaznaczenie „dzisiaj” i linie są od nich większe albo mają otwory. Rozmiar kropki jest
 * wykrywany automatycznie (najczęstsza mała, pełna plama w całej siatce). Działa też w trybie ciemnym.
 * Stykające się w poziomie kropki są liczone po szerokości plamy.
 */
export function analyzeScreenshot(
  img: ImageLike,
  rect: Rect,
  cols: number,
  rows: number,
  sensitivity = 1,
): ScreenshotResult {
  const { regions, threshold, cellW, cellH } = prepareGrid(img, rect, cols, rows, sensitivity);
  const maxDotSide = 0.35 * Math.min(cellW, cellH);

  const perCell = regions.map(({ w, h, dist }) => (dist ? findBlobs(inkMask(dist, threshold), w, h) : []));

  const isSolidSmall = (b: Blob) => {
    const bw = b.maxX - b.minX + 1;
    const bh = b.maxY - b.minY + 1;
    return (
      Math.max(bw, bh) <= maxDotSide &&
      Math.max(bw, bh) <= 1.3 * Math.min(bw, bh) &&
      b.area / (bw * bh) >= 0.58 &&
      Math.min(bw, bh) >= 3
    );
  };

  const sizes = perCell.flatMap((blobs) =>
    blobs.filter(isSolidSmall).map((b) => (b.maxX - b.minX + 1 + (b.maxY - b.minY + 1)) / 2),
  );
  if (sizes.length === 0) {
    return { cells: regions.map(() => ({ count: 0, dots: [] })), dotDiameter: null };
  }
  const d = median1(sizes);

  const cells = perCell.map((blobs, index): CellResult => {
    const { x0, y0 } = regions[index]!;
    const dots: CellResult["dots"] = [];
    for (const blob of blobs) {
      const bw = blob.maxX - blob.minX + 1;
      const bh = blob.maxY - blob.minY + 1;
      const solid = blob.area / (bw * bh) >= 0.5;
      if (!solid || bh < 0.6 * d || bh > 1.5 * d || bw < 0.6 * d || bw > 3.6 * d) continue;
      const n = Math.max(1, Math.round(bw / d));
      for (let k = 0; k < n; k++) {
        dots.push({ x: x0 + blob.minX + ((k + 0.5) * bw) / n, y: y0 + blob.cy });
      }
    }
    dots.sort((a, b) => a.x - b.x);
    return { count: dots.length, dots };
  });
  return { cells, dotDiameter: d };
}
