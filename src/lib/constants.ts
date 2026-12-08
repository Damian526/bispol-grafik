export const MONTH_NOMINATIVE: Record<number, string> = {
  1: "Styczeń",
  2: "Luty",
  3: "Marzec",
  4: "Kwiecień",
  5: "Maj",
  6: "Czerwiec",
  7: "Lipiec",
  8: "Sierpień",
  9: "Wrzesień",
  10: "Październik",
  11: "Listopad",
  12: "Grudzień",
};

export const MONTH_GENITIVE: Record<number, string> = {
  1: "stycznia",
  2: "lutego",
  3: "marca",
  4: "kwietnia",
  5: "maja",
  6: "czerwca",
  7: "lipca",
  8: "sierpnia",
  9: "września",
  10: "października",
  11: "listopada",
  12: "grudnia",
};

export const MONTH_ABBR: Record<number, string> = {
  1: "sty",
  2: "lut",
  3: "mar",
  4: "kwi",
  5: "maj",
  6: "cze",
  7: "lip",
  8: "sie",
  9: "wrz",
  10: "paź",
  11: "lis",
  12: "gru",
};

/** Indeks dnia tygodnia: 0 = poniedziałek … 6 = niedziela. */
export const WEEKDAY_FULL: readonly string[] = [
  "Poniedziałek",
  "Wtorek",
  "Środa",
  "Czwartek",
  "Piątek",
  "Sobota",
  "Niedziela",
];

export const WEEKDAY_ABBR: readonly string[] = [
  "PON",
  "WT",
  "ŚR",
  "CZW",
  "PT",
  "SOB",
  "NIEDZ",
];

export const WEEKDAY_HEADERS: readonly string[] = WEEKDAY_ABBR;

export const STANDARD_SHIFT_ORDER: readonly string[] = [
  "pierwsza zmiana",
  "druga zmiana",
  "trzecia zmiana",
  "wolne",
];
