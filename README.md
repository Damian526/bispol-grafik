# Bispol — Grafik zmian i godzin pracy

Aplikacja do przeglądania i analizy grafiku zmian oraz godzin pracy:
nowoczesny ciemny interfejs w przeglądarce (**Next.js 16 + React 19 + TypeScript**) oraz CLI w terminalu.
To przepisana na TypeScript wersja aplikacji z Pythona (Qt/PySide6); stara wersja jest w historii gita (commit `8d3c182`).

## Wymagania

- Node.js 20.9+ (rozwijane na Node 24)
- npm

```bash
npm install
```

## Aplikacja webowa

```bash
npm run dev            # tryb deweloperski: http://localhost:3000
npm run build && npm start   # tryb produkcyjny
```

Kliknięcia odtwarzają dźwięki (pliki w [`public/sounds/`](public/sounds/)), zależnie od klikniętego dnia
(przy innych kliknięciach — od wybranego dnia):

- **trzecia zmiana w sobotę lub niedzielę** → `SEREK`,
- **trzecia zmiana w dzień powszedni (pon–pt)** → JUMP SCARE: chwila ciemności i ciszy, potem potwór rzuca się na ekran z głośnym syntezowanym wrzaskiem, migotaniem i drganiem obrazu (znika po ok. 3 s lub po kliknięciu; przy systemowym „ogranicz ruch” bez błysków i drgań),
- **dzień wolny** → `ZBYNIOOO`,
- pozostałe dni → cisza.

### Skróty klawiszowe

| Skrót | Działanie |
| --- | --- |
| `←` / `→` | Poprzedni / następny dzień (`±1` dzień) |
| `↑` / `↓` | Poprzedni / następny tydzień (`±7` dni) |
| `PageUp` / `PageDown` | Poprzedni / następny miesiąc |
| `Home` lub `T` | Przejście do dzisiejszej daty |
| `R` | Przeładowanie grafiku z dysku |
| `Esc` | Wyłączenie aktywnego filtra zmiany |

Przycisk **Źródło danych…** pozwala wskazać inny plik CSV lub folder (ścieżka na komputerze, na którym działa serwer).
Aplikacja jest przeznaczona do użytku lokalnego — nie wystawiaj jej publicznie w internecie.

## Wiersz poleceń (CLI)

Domyślne wywołanie wyświetla grafik na **wczoraj**, **dzisiaj** i **jutro**:

```bash
npm run bispol
npm run bispol -- --help     # pełna lista opcji (argumenty po `--`)
```

Przykłady:

```bash
# Konkretny dzień (dzień domyślnego miesiąca lub data RRRR-MM-DD)
npm run bispol -- -d 15
npm run bispol -- -d 2026-12-15

# Zakres dat
npm run bispol -- --od 1 --do 10

# Filtrowanie po zmianie (1, 2, 3, W, pierwsza, wolne)
npm run bispol -- -z 1

# Statystyki godzin pracy dla miesiąca (lub wszystkich miesięcy z -a)
npm run bispol -- -s
npm run bispol -- -a -s

# Cały grafik
npm run bispol -- -a

# Inny plik lub folder CSV / bez kolorów ANSI
npm run bispol -- --plik csv/2026-12.csv --bez-kolorow
```

Polecenie `bispol` można też wywołać bezpośrednio: `node bin/bispol.mjs -s`.

## Dodawanie kolejnych miesięcy (`csv/`)

Domyślnym źródłem danych jest folder `csv/` (wczytywane są wszystkie pliki `*.csv` w kolejności alfabetycznej;
inną lokalizację ustawisz zmienną `BISPOL_DATA_PATH`). Aby dodać miesiąc, utwórz plik `RRRR-MM.csv`,
np. `csv/2027-02.csv`, w formacie `dzien,zmiana`:

```csv
dzien,zmiana
1,W
2,1
3,1
4,2
5,3
```

Obsługiwane skróty zmian:
- `1`, `I`, `1. zmiana`, `pierwsza` → `pierwsza zmiana` (`06:00–14:00`, 8 godz.)
- `2`, `II`, `2. zmiana`, `druga` → `druga zmiana` (`14:00–22:00`, 8 godz.)
- `3`, `III`, `3. zmiana`, `trzecia` → `trzecia zmiana` (`22:00–06:00`, 8 godz., nocne)
- `W`, `0`, `-`, `wolne` → `wolne` (`—`, 0 godz.)

Opcjonalna kolumna `godziny` nadpisuje standardowy przedział (np. nadgodziny):

```csv
dzien,zmiana,godziny
1,1,06:00-18:00
2,W,
```

Zamiast `dzien` można podać pełną datę w kolumnie `data` (`RRRR-MM-DD`) — wtedy nazwa pliku jest dowolna.

## Panel (`/panel`)

Strona `/panel` (przycisk **Panel** w nagłówku) pozwala dodać grafik miesiąca na dwa sposoby:

1. **Plik CSV** — wybierasz plik (`dzien,zmiana[,godziny]` albo z kolumną `data`), widzisz podgląd miesiąca i możesz poprawić pojedyncze dni.
2. **Zrzut ekranu lub zdjęcie kalendarza** — kropki pod/przy dniu: **1 kropka = 1. zmiana, 2 = 2. zmiana, 3 = 3. zmiana, brak kropek = wolne**.
   - *Zrzut ekranu z telefonu* (widok miesiąca): rozmiar kropki jest wykrywany automatycznie, działa też w trybie ciemnym i z kropkami w różnych kolorach.
   - *Zdjęcie papierowego kalendarza*: dodatkowo ustawiasz wielkość kropki; linie siatki i cyfry są ignorowane.
   - Tryb wybierany jest sam po proporcjach obrazu (wysoki = zrzut), ale można go zmienić.
   - Na podglądzie przeciągnij myszą ramkę na siatce dni (bez nazw dni tygodnia); żółte numery muszą zgadzać się z kalendarzem,
     zielone kółka to wykryte kropki. Obraz jest przetwarzany wyłącznie w przeglądarce (nigdzie się nie wysyła).
   - Dni, w których wykryto więcej niż 3 kropki, zostają puste i są podświetlone na czerwono.

Wynik zawsze możesz poprawić ręcznie, a potem **Zapisz** albo **Pobierz** plik CSV.

### Gdzie trafia zapis

| Środowisko | Miejsce zapisu | Wymagania |
| --- | --- | --- |
| Lokalnie | plik `csv/RRRR-MM.csv` | — |
| Vercel | prywatny magazyn **Vercel Blob** (`grafik/RRRR-MM.csv`) | store Blob podłączony do projektu (`BLOB_READ_WRITE_TOKEN`) i hasło `PANEL_PASSWORD` |

- Pliki z folderu `csv/` w repozytorium są danymi startowymi. Miesiąc zapisany w Blob **zastępuje w całości** ten sam miesiąc z `csv/`.
- Panel pyta przed nadpisaniem istniejącego miesiąca. Zapis na Vercel wymaga hasła z `PANEL_PASSWORD` (bez tej zmiennej zapis jest wyłączony).
- Strona z grafikiem jest publiczna; hasło chroni tylko zapis. Blob jest prywatny — odczytuje go wyłącznie serwer.
- `BISPOL_STORAGE=blob` (lub `disk`) wymusza tryb zapisu niezależnie od środowiska, np. do lokalnego testu Blob.
- Plik `.env` z tokenem jest w `.gitignore` — nie commituj go.

## Testy i kontrola typów

```bash
npm test             # Vitest (logika, CLI, komponenty React)
npm run typecheck
```

## Struktura

```
src/lib/         logika współdzielona przez WWW i CLI (daty, zmiany, CSV, analityka)
src/lib/source.ts  odczyt plików z dysku (tylko po stronie serwera / CLI)
src/lib/photo.ts   odczyt kropek ze zdjęcia kalendarza (czyste piksele → liczba kropek na dzień)
src/lib/panel.ts   plan miesiąca ↔ CSV, układ kalendarza na zdjęciu
src/lib/storage.ts zapis i odczyt miesięcy: dysk lokalnie, Vercel Blob na Vercel
src/app/         Next.js App Router: strona główna, /panel oraz API (/api/schedule, /api/panel)
src/components/  interfejs React (kalendarz, panel boczny, dźwięki kliknięć)
src/cli/         CLI (parsowanie argumentów, formatowanie, uruchamianie)
csv/             dane grafiku
```
