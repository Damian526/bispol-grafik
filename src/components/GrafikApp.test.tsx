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
  play = vi.fn(() => Promise.resolve());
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
    <GrafikApp initialSchedule={schedule} initialSource={source} initialError={null} today={today} />,
  );
}

const tile = (day: number) =>
  document.querySelector<HTMLElement>(`[data-date="2026-12-${String(day).padStart(2, "0")}"]`)!;

beforeEach(() => {
  created.length = 0;
  vi.stubGlobal("Audio", FakeAudio);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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

  it("odtwarza dźwięk ZBYNIOOO po każdym kliknięciu", () => {
    renderApp();
    expect(created.map((a) => a.src)).toEqual(["/sounds/zbyniooo.ogg"]);
    const [audio] = created;

    fireEvent.click(tile(3));
    expect(audio!.play).toHaveBeenCalledTimes(1);

    fireEvent.click(within(screen.getByRole("region", { name: "W pobliżu" })).getAllByRole("button")[0]!);
    expect(audio!.play).toHaveBeenCalledTimes(2);

    // klawiatura to nie kliknięcie
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(audio!.play).toHaveBeenCalledTimes(2);
  });
});
