import { NextResponse } from "next/server";
import { parseScheduleCsv } from "@/lib/csv";
import { monthFileName } from "@/lib/panel";
import { monthExists, passwordMatches, saveMonth, saveStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_CSV_LENGTH = 100_000;

/**
 * Zapisuje grafik jednego miesiąca jako `RRRR-MM.csv` (dysk lokalnie, Vercel Blob na Vercel).
 * Nazwa pliku jest zawsze budowana z roku i miesiąca (nigdy ze ścieżki od klienta).
 * Bez `overwrite: true` istniejący miesiąc nie zostanie nadpisany (409).
 * Gdy ustawiono PANEL_PASSWORD, wymagane jest pole `password`.
 */
export async function POST(request: Request) {
  const status = saveStatus();
  if (!status.canSave) {
    return NextResponse.json(
      { error: `${status.reason ?? "Zapis jest wyłączony."} Możesz pobrać plik CSV i dodać go do folderu csv/.` },
      { status: 403 },
    );
  }

  let body: { year?: unknown; month?: unknown; csv?: unknown; overwrite?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe ciało żądania (oczekiwano JSON)." }, { status: 400 });
  }

  if (status.needsPassword && !passwordMatches(body.password)) {
    return NextResponse.json({ error: "Nieprawidłowe hasło.", badPassword: true }, { status: 401 });
  }

  const { year, month, csv } = body;
  if (!Number.isInteger(year) || !Number.isInteger(month) || (month as number) < 1 || (month as number) > 12) {
    return NextResponse.json({ error: "Nieprawidłowy rok lub miesiąc." }, { status: 400 });
  }
  if ((year as number) < 2000 || (year as number) > 2100) {
    return NextResponse.json({ error: "Rok poza zakresem 2000–2100." }, { status: 400 });
  }
  if (typeof csv !== "string" || !csv.trim() || csv.length > MAX_CSV_LENGTH) {
    return NextResponse.json({ error: "Brak zawartości CSV (lub jest zbyt duża)." }, { status: 400 });
  }

  const fileName = monthFileName(year as number, month as number);
  try {
    // waliduje format i daty, zanim cokolwiek trafi do magazynu
    const schedule = parseScheduleCsv(csv, fileName);
    if (Object.keys(schedule).length === 0) {
      return NextResponse.json({ error: "Plik nie zawiera żadnego dnia." }, { status: 400 });
    }

    const exists = await monthExists(fileName);
    if (exists && body.overwrite !== true) {
      return NextResponse.json({ error: `Plik ${fileName} już istnieje.`, exists: true, fileName }, { status: 409 });
    }
    const location = await saveMonth(fileName, csv);
    return NextResponse.json({ fileName, location, overwrote: exists });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
