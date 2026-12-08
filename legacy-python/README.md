# Bispol — Grafik zmian i godzin pracy

Aplikacja do przeglądania i analizy grafiku zmian oraz godzin pracy w trybie wiersza poleceń (CLI) oraz nowoczesnego ciemnego interfejsu okienkowego (GUI, Qt 6 / PySide6).

## Wymagania

- `uv`
- Python 3.15+
- System operacyjny: Windows 11, Linux lub macOS

## Szybki start

### Aplikacja okienkowa (GUI)

```bash
uv run bispol --app
```

lub bezpośrednio:

```bash
uv run bispol-gui
```

### Wiersz poleceń (CLI)

Domyślne wywołanie wyświetla grafik na **wczoraj**, **dzisiaj** i **jutro**:

```bash
uv run bispol
```

Wybrane przykłady użycia CLI:

```bash
# Konkretny dzień (np. 15. dzień domyślnego miesiąca lub data RRRR-MM-DD)
uv run bispol -d 15
uv run bispol -d 2026-12-15

# Zakres dat
uv run bispol --od 1 --do 10
uv run bispol --od 2026-12-01 --do 2026-12-15

# Filtrowanie po zmianie (1, 2, 3, W, pierwsza, wolne)
uv run bispol -z 1

# Statystyki godzin pracy i zmian dla miesiąca (lub wszystkich miesięcy z -a)
uv run bispol -s
uv run bispol -a -s

# Cały grafik
uv run bispol -a

# Wskazanie innego pliku lub folderu CSV / wyłączenie kolorów ANSI
uv run bispol --plik csv/2026-12.csv --bez-kolorow
```

Pełną listę opcji można sprawdzić poleceniem:

```bash
uv run bispol --help
```

## Skróty klawiszowe w GUI

| Skrót | Działanie |
| --- | --- |
| `←` / `→` | Poprzedni / następny dzień (`±1` dzień) |
| `↑` / `↓` | Poprzedni / następny tydzień (`±7` dni) |
| `PageUp` / `PageDown` | Poprzedni / następny miesiąc |
| `Home` lub `T` | Przejście do dzisiejszej daty |
| `R` | Przeładowanie grafiku z dysku |
| `Esc` | Wyłączenie aktywnego filtra zmiany |

## Dodawanie kolejnych miesięcy (`csv/`)

Domyślnym źródłem danych jest folder `csv/` (wczytywane są wszystkie pliki `*.csv` w kolejności alfabetycznej).
Aby dodać nowy miesiąc, utwórz plik o nazwie `RRRR-MM.csv`, np. `csv/2027-01.csv`, w prostym formacie `dzien,zmiana`:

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

Możesz także dodać opcjonalną kolumnę `godziny`, aby nadpisać standardowy przedział (np. nadgodziny lub inne godziny):

```csv
dzien,zmiana,godziny
1,1,06:00-18:00
2,W,
```

## Uruchamianie testów

Testy korzystają z wbudowanego modułu `unittest` i działają w pełni offline:

```bash
QT_QPA_PLATFORM=offscreen uv run python -m unittest discover -s tests -v
```
