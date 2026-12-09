import { weekdayIndex, type IsoDate } from "./dates";
import type { DayEntry } from "./schedule";

export type ClickSound = "serek" | "zbyniooo" | "jumpscare";

/**
 * Co się dzieje po kliknięciu danego dnia:
 * - trzecia zmiana w sobotę lub niedzielę → SEREK,
 * - trzecia zmiana w dzień powszedni (pon–pt) → JUMP SCARE (krzyk + duch na ekranie),
 * - dzień wolny → ZBYNIOOO,
 * - w pozostałych przypadkach cisza (null).
 */
export function soundForDay(date: IsoDate, entry: DayEntry | undefined): ClickSound | null {
  if (!entry) return null;
  if (entry.shift === "wolne") return "zbyniooo";
  if (entry.shift === "trzecia zmiana") return weekdayIndex(date) >= 5 ? "serek" : "jumpscare";
  return null;
}
