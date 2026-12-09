import { NextResponse } from "next/server";
import { describeSource, isSourceChangeAllowed, loadSchedule, setSourcePath } from "@/lib/source";
import { loadCurrentWithStorage } from "@/lib/storage";
import { resolve } from "node:path";

export const dynamic = "force-dynamic";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Przeładowuje aktualne źródło z dysku. */
export async function GET() {
  try {
    return NextResponse.json(await loadCurrentWithStorage());
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 500 });
  }
}

/** Zmienia źródło danych (plik CSV lub folder z plikami CSV) na lokalnym dysku serwera. */
export async function PUT(request: Request) {
  if (!isSourceChangeAllowed()) {
    return NextResponse.json({ error: "Zmiana źródła danych jest wyłączona w tym środowisku." }, { status: 403 });
  }
  let path: unknown;
  try {
    ({ path } = (await request.json()) as { path?: unknown });
  } catch {
    return NextResponse.json({ error: "Nieprawidłowe ciało żądania (oczekiwano JSON)." }, { status: 400 });
  }
  if (typeof path !== "string" || !path.trim()) {
    return NextResponse.json({ error: "Podaj ścieżkę do pliku CSV lub folderu." }, { status: 400 });
  }

  try {
    const resolved = resolve(path.trim());
    const schedule = loadSchedule(resolved); // waliduje zanim zmienimy źródło
    setSourcePath(resolved);
    return NextResponse.json({ schedule, source: describeSource(resolved) });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}
