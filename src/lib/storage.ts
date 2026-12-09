import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { get, list, put } from "@vercel/blob";
import { parseScheduleCsv } from "./csv";
import { sortedDates, type Schedule } from "./schedule";
import { getSourcePath, loadCurrent, type SchedulePayload } from "./source";

/**
 * Gdzie trafiają miesiące zapisane w panelu:
 *  - `disk`  — plik `RRRR-MM.csv` w folderze z danymi (lokalnie),
 *  - `blob`  — prywatny magazyn Vercel Blob (na Vercel; dysk jest tam tylko do odczytu).
 * Pliki z folderu `csv/` w repozytorium zawsze są wczytywane jako dane startowe, a miesiąc z Blob je zastępuje.
 */
export type StorageMode = "disk" | "blob";

const BLOB_PREFIX = "grafik/";
const MONTH_FILE_RE = /^(\d{4})-(\d{2})\.csv$/;

export function storageMode(): StorageMode {
  const forced = process.env.BISPOL_STORAGE;
  if (forced === "blob" || forced === "disk") return forced;
  return process.env.VERCEL ? "blob" : "disk";
}

export interface SaveStatus {
  canSave: boolean;
  /** Dlaczego zapis jest wyłączony (po polsku, do pokazania w panelu). */
  reason?: string;
  needsPassword: boolean;
}

export function saveStatus(): SaveStatus {
  const needsPassword = Boolean(process.env.PANEL_PASSWORD);
  if (storageMode() === "blob") {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return {
        canSave: false,
        needsPassword,
        reason: "Vercel Blob nie jest podłączony do projektu (brak BLOB_READ_WRITE_TOKEN).",
      };
    }
    if (!needsPassword) {
      return {
        canSave: false,
        needsPassword,
        reason: "Zapis jest wyłączony, dopóki nie ustawisz zmiennej środowiskowej PANEL_PASSWORD (hasło do panelu).",
      };
    }
    return { canSave: true, needsPassword };
  }
  if (process.env.BISPOL_READONLY === "1") {
    return { canSave: false, needsPassword, reason: "Zapis jest wyłączony (BISPOL_READONLY=1)." };
  }
  return { canSave: true, needsPassword };
}

/** Porównanie haseł odporne na ataki czasowe. */
export function passwordMatches(candidate: unknown): boolean {
  const expected = process.env.PANEL_PASSWORD;
  if (!expected || typeof candidate !== "string") return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(candidate), digest(expected));
}

const blobPath = (fileName: string) => `${BLOB_PREFIX}${fileName}`;

async function readBlobText(pathname: string): Promise<string | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200) return null;
  return new Response(result.stream).text();
}

/** Wszystkie miesiące zapisane w Blob jako `{ nazwa pliku, treść CSV }`. */
async function readBlobMonths(): Promise<{ name: string; text: string }[]> {
  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: BLOB_PREFIX, cursor });
    for (const blob of page.blobs) pathnames.push(blob.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const months = await Promise.all(
    pathnames
      .map((pathname) => pathname.slice(BLOB_PREFIX.length))
      .filter((name) => MONTH_FILE_RE.test(name))
      .map(async (name) => ({ name, text: await readBlobText(blobPath(name)) })),
  );
  return months.flatMap((m) => (m.text === null ? [] : [{ name: m.name, text: m.text }]));
}

/** Dane startowe z dysku + (w trybie `blob`) miesiące zapisane w panelu, które zastępują te z dysku. */
export async function loadCurrentWithStorage(): Promise<SchedulePayload> {
  const payload = loadCurrent();
  if (storageMode() !== "blob" || !process.env.BLOB_READ_WRITE_TOKEN) return payload;

  try {
    const merged: Schedule = { ...payload.schedule };
    for (const { name, text } of await readBlobMonths()) {
      const month = parseScheduleCsv(text, name);
      const prefix = name.slice(0, 7);
      for (const date of sortedDates(merged)) if (date.startsWith(prefix)) delete merged[date];
      Object.assign(merged, month);
    }
    return { ...payload, schedule: merged };
  } catch (error) {
    // Awaria Blob nie może zasłonić całego grafiku — pokazujemy dane z repozytorium.
    console.error("Nie udało się wczytać miesięcy z Vercel Blob:", error);
    return payload;
  }
}

/** Czy dla tego miesiąca istnieją już dane w magazynie (Blob lub plik na dysku). */
export async function monthExists(fileName: string): Promise<boolean> {
  if (storageMode() === "blob") {
    if ((await readBlobText(blobPath(fileName))) !== null) return true;
  }
  return existsSync(join(getSourcePath(), fileName));
}

/** Zapisuje miesiąc w aktywnym magazynie. Zwraca opis miejsca zapisu. */
export async function saveMonth(fileName: string, csv: string): Promise<string> {
  if (storageMode() === "blob") {
    await put(blobPath(fileName), csv, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "text/csv; charset=utf-8",
    });
    return `Vercel Blob (${blobPath(fileName)})`;
  }

  const dir = getSourcePath();
  if (existsSync(dir) && !statSync(dir).isDirectory()) {
    throw new Error(`Źródłem danych jest pojedynczy plik (${dir}) — zapis miesięcy wymaga folderu z plikami CSV.`);
  }
  mkdirSync(dir, { recursive: true });
  const target = join(dir, fileName);
  writeFileSync(target, csv, "utf-8");
  return target;
}
