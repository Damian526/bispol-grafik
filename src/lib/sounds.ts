import { weekdayIndex, type IsoDate } from "./dates";
import type { DayEntry } from "./schedule";

export type ClickSound = "serek" | "zbyniooo";

/**
 * Który dźwięk odtworzyć dla danego dnia:
 * - trzecia zmiana w sobotę lub niedzielę → SEREK,
 * - dzień wolny → ZBYNIOOO,
 * - w pozostałych przypadkach cisza (null).
 */
export function soundForDay(date: IsoDate, entry: DayEntry | undefined): ClickSound | null {
  if (!entry) return null;
  if (entry.shift === "wolne") return "zbyniooo";
  if (entry.shift === "trzecia zmiana" && weekdayIndex(date) >= 5) return "serek";
  return null;
}
