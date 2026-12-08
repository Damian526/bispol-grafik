export interface ShiftInfo {
  canonical: string;
  shortLabel: string;
  cssClass: string;
  hoursRange: string;
  hours: number;
  isWorking: boolean;
  isNight: boolean;
}

const SHIFT_ALIASES: Record<string, string> = {
  "1": "pierwsza zmiana",
  i: "pierwsza zmiana",
  "1 zmiana": "pierwsza zmiana",
  "1. zmiana": "pierwsza zmiana",
  pierwsza: "pierwsza zmiana",
  "pierwsza zmiana": "pierwsza zmiana",
  "2": "druga zmiana",
  ii: "druga zmiana",
  "2 zmiana": "druga zmiana",
  "2. zmiana": "druga zmiana",
  druga: "druga zmiana",
  "druga zmiana": "druga zmiana",
  "3": "trzecia zmiana",
  iii: "trzecia zmiana",
  "3 zmiana": "trzecia zmiana",
  "3. zmiana": "trzecia zmiana",
  trzecia: "trzecia zmiana",
  "trzecia zmiana": "trzecia zmiana",
  w: "wolne",
  "0": "wolne",
  "-": "wolne",
  wolne: "wolne",
};

const TIME_RANGE_RE = /^\s*(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})\s*$/;
const NUMERIC_HOURS_RE = /^\s*(\d+(?:[.,]\d+)?)\s*[hH]?\s*$/;

const DEFAULT_SHIFTS: Record<string, ShiftInfo> = {
  "pierwsza zmiana": {
    canonical: "pierwsza zmiana",
    shortLabel: "1. zmiana",
    cssClass: "shift-1",
    hoursRange: "06:00–14:00",
    hours: 8,
    isWorking: true,
    isNight: false,
  },
  "druga zmiana": {
    canonical: "druga zmiana",
    shortLabel: "2. zmiana",
    cssClass: "shift-2",
    hoursRange: "14:00–22:00",
    hours: 8,
    isWorking: true,
    isNight: false,
  },
  "trzecia zmiana": {
    canonical: "trzecia zmiana",
    shortLabel: "3. zmiana",
    cssClass: "shift-3",
    hoursRange: "22:00–06:00",
    hours: 8,
    isWorking: true,
    isNight: true,
  },
  wolne: {
    canonical: "wolne",
    shortLabel: "Wolne",
    cssClass: "shift-free",
    hoursRange: "—",
    hours: 0,
    isWorking: false,
    isNight: false,
  },
};

const NONE_SHIFT: ShiftInfo = {
  canonical: "brak danych",
  shortLabel: "Brak danych",
  cssClass: "shift-none",
  hoursRange: "—",
  hours: 0,
  isWorking: false,
  isNight: false,
};

const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/** Normalizuje nazwę lub skrót zmiany do postaci kanonicznej. */
export function normalizeShift(value: string): string {
  const stripped = value.trim();
  const collapsed = stripped.split(/\s+/).join(" ").toLowerCase();
  return hasOwn(SHIFT_ALIASES, collapsed) ? SHIFT_ALIASES[collapsed]! : stripped;
}

export interface ParsedHours {
  hoursRange: string;
  hours: number;
  isNight: boolean;
}

const two = (n: number) => String(n).padStart(2, "0");

/** Parsuje specyfikację godzin: zakres `HH:MM-HH:MM` albo liczbę godzin (`10`, `7,5h`). */
export function parseHoursSpec(spec: string): ParsedHours {
  const range = TIME_RANGE_RE.exec(spec);
  if (range) {
    const [sh, sm, eh, em] = range.slice(1, 5).map(Number) as [number, number, number, number];
    if (!(sh <= 23 && sm <= 59 && eh <= 24 && em <= 59)) {
      throw new Error(`Nieprawidłowa godzina w zakresie: '${spec}'`);
    }
    if (eh === 24 && em !== 0) {
      throw new Error(`Nieprawidłowa godzina końcowa: '${spec}'`);
    }

    const startMinutes = sh * 60 + sm;
    let endMinutes = eh * 60 + em;
    const wrapped = endMinutes <= startMinutes;
    if (wrapped) endMinutes += 24 * 60;

    return {
      hoursRange: `${two(sh)}:${two(sm)}–${two(eh)}:${two(em)}`,
      hours: Math.round(((endMinutes - startMinutes) / 60) * 100) / 100,
      isNight: wrapped || sh >= 22 || sh < 6,
    };
  }

  const numeric = NUMERIC_HOURS_RE.exec(spec);
  if (numeric) {
    const hours = Number(numeric[1]!.replace(",", "."));
    return { hoursRange: `${hours}h`, hours, isNight: false };
  }

  throw new Error(`Nieprawidłowy format godzin: '${spec}'`);
}

/** Klasyfikuje zmianę i zwraca pełne metadane. */
export function classifyShift(
  shiftText?: string | null,
  customHours?: string | null,
): ShiftInfo {
  if (shiftText == null || !shiftText.trim()) return NONE_SHIFT;

  const canonical = normalizeShift(shiftText);
  const base: ShiftInfo = hasOwn(DEFAULT_SHIFTS, canonical)
    ? DEFAULT_SHIFTS[canonical]!
    : {
        canonical,
        shortLabel: canonical,
        cssClass: "shift-other",
        hoursRange: "—",
        hours: 0,
        isWorking: false,
        isNight: false,
      };

  if (customHours == null || !customHours.trim()) return base;

  const parsed = parseHoursSpec(customHours);
  const isWorking = parsed.hours > 0;
  const isNight =
    parsed.isNight || (base.isNight && isWorking && !customHours.includes(":"));
  return { ...base, hoursRange: parsed.hoursRange, hours: parsed.hours, isWorking, isNight };
}
