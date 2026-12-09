// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Panel } from "./Panel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const csvFile = (text: string, name: string) => new File([text], name, { type: "text/csv" });

// jsdom nie implementuje File.text()
const withText = (file: File, text: string) => Object.assign(file, { text: () => Promise.resolve(text) });

async function uploadCsv(text: string, name: string) {
  const input = screen.getByLabelText("Plik CSV") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [withText(csvFile(text, name), text)] } });
  await waitFor(() => expect(screen.queryByTestId("plan-grid")).not.toBeNull());
}

const select = (day: number) => screen.getByLabelText(`Dzień ${day}`) as HTMLSelectElement;

describe("Panel", () => {
  it("wczytuje CSV, przeskakuje na miesiąc z pliku i pozwala poprawić dzień", async () => {
    render(<Panel today="2026-12-09" canSave />);
    await uploadCsv("dzien,zmiana\n1,1\n2,2\n3,3\n4,W\n", "2027-02.csv");

    expect((screen.getByLabelText("Miesiąc") as HTMLSelectElement).value).toBe("2");
    expect((screen.getByLabelText("Rok") as HTMLInputElement).value).toBe("2027");
    expect(screen.getByTestId("plan-count").textContent).toBe("Wypełniono 4 z 28 dni");
    expect(select(1).value).toBe("1");
    expect(select(4).value).toBe("0");
    expect(select(5).value).toBe("");

    fireEvent.change(select(5), { target: { value: "2" } });
    expect(screen.getByTestId("plan-day-5").getAttribute("data-shift")).toBe("shift-2");
    expect(screen.getByTestId("plan-count").textContent).toBe("Wypełniono 5 z 28 dni");
  });

  it("plik z samymi numerami dni i bez miesiąca w nazwie używa wybranego miesiąca", async () => {
    render(<Panel today="2026-12-09" canSave />);
    await uploadCsv("dzien,zmiana\n1,1\n2,2\n", "grafik.csv");
    expect((screen.getByLabelText("Miesiąc") as HTMLSelectElement).value).toBe("12");
    expect(screen.getByTestId("plan-count").textContent).toBe("Wypełniono 2 z 31 dni");

    fireEvent.change(screen.getByLabelText("Miesiąc"), { target: { value: "11" } });
    expect(screen.getByTestId("plan-count").textContent).toBe("Wypełniono 2 z 30 dni");
  });

  it("pokazuje błąd dla nieprawidłowego CSV", async () => {
    render(<Panel today="2026-12-09" canSave />);
    const input = screen.getByLabelText("Plik CSV") as HTMLInputElement;
    const bad = "foo,bar\n1,2\n";
    fireEvent.change(input, { target: { files: [withText(csvFile(bad, "x.csv"), bad)] } });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Brak kolumny 'zmiana'");
    expect(screen.queryByTestId("plan-grid")).toBeNull();
  });

  it("zapisuje przez API; przy istniejącym pliku pyta o nadpisanie", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "x", fileName: "2027-02.csv" }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ fileName: "2027-02.csv", overwrote: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<Panel today="2026-12-09" canSave />);
    await uploadCsv("dzien,zmiana\n1,1\n", "2027-02.csv");
    fireEvent.click(screen.getByRole("button", { name: "Zapisz" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const first = JSON.parse(fetchMock.mock.calls[0]![1].body);
    const second = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(first).toMatchObject({ year: 2027, month: 2, csv: "dzien,zmiana\n1,1\n", overwrite: false });
    expect(second.overwrite).toBe(true);
    expect((await screen.findByRole("status")).textContent).toContain("Zapisano 2027-02.csv (nadpisano");
  });

  it("bez uprawnień do zapisu przycisk jest wyłączony, ale pobieranie działa", async () => {
    render(<Panel today="2026-12-09" canSave={false} />);
    await uploadCsv("dzien,zmiana\n1,1\n", "2027-02.csv");
    expect((screen.getByRole("button", { name: "Zapisz" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Pobierz 2027-02.csv" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("gdy serwer wymaga hasła, zapis jest zablokowany bez hasła i wysyła je w żądaniu", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ fileName: "2027-02.csv" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<Panel today="2026-12-09" canSave needsPassword />);
    await uploadCsv("dzien,zmiana\n1,1\n", "2027-02.csv");
    const save = screen.getByRole("button", { name: "Zapisz" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Hasło do panelu"), { target: { value: "sekret" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).password).toBe("sekret");
  });

  it("pokazuje powód wyłączenia zapisu", async () => {
    render(<Panel today="2026-12-09" canSave={false} disabledReason="Brak PANEL_PASSWORD." />);
    await uploadCsv("dzien,zmiana\n1,1\n", "2027-02.csv");
    expect(screen.getByText(/Brak PANEL_PASSWORD\./)).not.toBeNull();
  });
});
