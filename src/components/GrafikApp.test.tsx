// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultDataPath, describeSource, loadSchedule } from "@/lib/source";
import { GrafikApp } from "./GrafikApp";

const created: { src: string; play: ReturnType<typeof vi.fn> }[] = [];

class FakeAudio {
  src: string;
  currentTime = 0;
  preload = "";
  duration = 3;
  error = null;
  play = vi.fn(() => Promise.resolve());
  canPlayType = () => "probably";
  addEventListener = vi.fn();
  constructor(src: string) {
    this.src = src;
    created.push(this);
  }
}

const path = defaultDataPath();
const schedule = loadSchedule(path);
const source = describeSource(path);

function renderApp(today = "2026-12-15") {
  return render(
    <GrafikApp initialSchedule={schedule} initialSource={source} initialError={null}
      today={today}
      canChangeSource
    />,
  );
}

const tile = (day: number) =>
  document.querySelector<HTMLElement>(`[data-date="2026-12-${String(day).padStart(2, "0")}"]`)!;

beforeEach(() => {
  created.length = 0;
  vi.stubGlobal("Audio", FakeAudio);
  vi.spyOn(console, "log").mockImplementation(() => {}); // logi diagnostyczne dźwięku
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GrafikApp", () => {
  it("renderuje miesiąc, wybrany dzień i analizę", () => {
    renderApp();
    expect(screen.getByTestId("month-title").textContent).toBe("Grudzień 2026");
    expect(document.querySelectorAll(".day-tile")).toHaveLength(31);
    expect(tile(15).getAttribute("data-selected")).toBe("true");
    expect(screen.getByTestId("analytics-hours").textContent).toContain("144");
    expect(screen.getByTestId("analytics-hours").textContent).toContain("40");
    expect(screen.getByTestId("analytics-days").textContent).toContain("18");
  });

  it("wybiera dzień kliknięciem i pokazuje szczegóły", () => {
    renderApp();
    fireEvent.click(tile(9));
    expect(tile(9).getAttribute("data-selected")).toBe("true");
    const card = screen.getByRole("region", { name: "Wybrany dzień" });
    expect(card.textContent).toContain("9 grudnia 2026");
    expect(card.textContent).toContain("1. zmiana");
    expect(card.textContent).toContain("06:00–14:00");
  });

  it("filtruje zmiany i zdejmuje filtr klawiszem Esc", () => {
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: /^1\. zmiana/ }));
    expect(tile(9).getAttribute("data-dimmed")).toBe("false");
    expect(tile(15).getAttribute("data-dimmed")).toBe("true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(tile(15).getAttribute("data-dimmed")).toBe("false");
  });

  it("nawiguje klawiaturą i przyciskami miesięcy", () => {
    renderApp();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(tile(16).getAttribute("data-selected")).toBe("true");
    fireEvent.keyDown(window, { key: "ArrowUp" });
    expect(tile(9).getAttribute("data-selected")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Następny miesiąc" }));
    expect(screen.getByTestId("month-title").textContent).toBe("Styczeń 2027");
    fireEvent.keyDown(window, { key: "PageUp" });
    expect(screen.getByTestId("month-title").textContent).toBe("Grudzień 2026");
  });

  it("SEREK (3. zmiana w weekend), ZBYNIOOO (wolne), pozostałe dni milczą", () => {
    renderApp();
    const serek = created.find((a) => a.src === "/sounds/serek.mp3")!;
    const zbyniooo = created.find((a) => a.src === "/sounds/zbyniooo.ogg")!;

    fireEvent.click(tile(5)); // sobota, trzecia zmiana
    expect(serek.play).toHaveBeenCalledTimes(1);
    expect(zbyniooo.play).not.toHaveBeenCalled();

    fireEvent.click(tile(7)); // poniedziałek, wolne
    expect(zbyniooo.play).toHaveBeenCalledTimes(1);
    expect(serek.play).toHaveBeenCalledTimes(1);

    fireEvent.click(tile(9)); // środa, pierwsza zmiana
    expect(serek.play).toHaveBeenCalledTimes(1);
    expect(zbyniooo.play).toHaveBeenCalledTimes(1);

    // kliknięcie wiersza „W pobliżu” liczy się dla jego dnia (dziś wybrane: 9 → wiersz 10 to 1. zmiana, 7 → wolne)
    const rows = within(screen.getByRole("region", { name: "W pobliżu" })).getAllByRole("button");
    fireEvent.click(rows[0]!); // 7 grudnia, wolne
    expect(zbyniooo.play).toHaveBeenCalledTimes(2);

    // klawiatura to nie kliknięcie
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(zbyniooo.play).toHaveBeenCalledTimes(2);
  });

  it("trzecia zmiana w tygodniu: jump scare na ekranie, bez SEREK/ZBYNIOOO, zamykany kliknięciem", () => {
    renderApp();
    const serek = created.find((a) => a.src === "/sounds/serek.mp3")!;
    const zbyniooo = created.find((a) => a.src === "/sounds/zbyniooo.ogg")!;
    expect(screen.queryByTestId("jumpscare")).toBeNull();

    fireEvent.click(tile(14)); // poniedziałek, trzecia zmiana
    const scare = screen.getByTestId("jumpscare");
    expect(scare.querySelector("svg")).not.toBeNull(); // potwór
    expect(scare.textContent).toContain("14 grudnia");
    expect(serek.play).not.toHaveBeenCalled();
    expect(zbyniooo.play).not.toHaveBeenCalled();

    // kliknięcie w ducha zamyka go i nie odpala ponownie (wybrany dzień to wciąż 14.)
    fireEvent.click(scare);
    expect(screen.queryByTestId("jumpscare")).toBeNull();

    fireEvent.click(tile(9)); // 1. zmiana — bez efektu
    expect(screen.queryByTestId("jumpscare")).toBeNull();
  });

  it("klik poza dniami używa wybranego dnia", () => {
    renderApp("2026-12-15");
    const zbyniooo = created.find((a) => a.src === "/sounds/zbyniooo.ogg")!;
    fireEvent.click(tile(16)); // wolne → wybrany dzień
    expect(zbyniooo.play).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Dziś" }));
    expect(zbyniooo.play).toHaveBeenCalledTimes(2); // wciąż liczy się dzień sprzed kliknięcia (16 grudnia, wolne)
  });
});
