"use client";

import { useEffect, useRef } from "react";
import type { IsoDate } from "@/lib/dates";
import type { Schedule } from "@/lib/schedule";
import { soundForDay, type ClickSound } from "@/lib/sounds";
import { SCARE_DELAY_MS } from "./JumpScare";
import { playScreech } from "./screech";

const SOUND_SRC: Record<Exclude<ClickSound, "jumpscare">, string> = {
  serek: "/sounds/serek.mp3",
  zbyniooo: "/sounds/zbyniooo.ogg",
};

const TAG = "[bispol sound]";
const log = (...args: unknown[]) => console.log(TAG, ...args);

/**
 * Odtwarza dźwięk przy kliknięciu, zależnie od dnia, którego dotyczy kliknięcie
 * (kafelek lub wiersz „W pobliżu”; przy innych kliknięciach — wybrany dzień):
 * trzecia zmiana w weekend → SEREK, trzecia zmiana w tygodniu → JUMP SCARE
 * (syntezowany krzyk + callback `onJumpScare`), dzień wolny → ZBYNIOOO.
 *
 * Diagnostyka: wszystkie kroki loguje do konsoli przeglądarki (prefiks "[bispol sound]").
 */
export function useClickSound(
  schedule: Schedule,
  selected: IsoDate,
  onJumpScare: (date: IsoDate) => void,
): void {
  const latest = useRef({ schedule, selected, onJumpScare });
  latest.current = { schedule, selected, onJumpScare };

  useEffect(() => {
    const probe = new Audio();
    log("hook aktywny. canPlayType:", {
      "audio/mpeg": probe.canPlayType("audio/mpeg") || "NIE",
      'audio/ogg; codecs="opus"': probe.canPlayType('audio/ogg; codecs="opus"') || "NIE",
    });

    const audios = Object.fromEntries(
      (Object.keys(SOUND_SRC) as (keyof typeof SOUND_SRC)[]).map((name) => {
        const audio = new Audio(SOUND_SRC[name]);
        audio.preload = "auto";
        audio.addEventListener("loadeddata", () =>
          log(`${name}: załadowano (${audio.duration.toFixed(2)} s) ${SOUND_SRC[name]}`),
        );
        audio.addEventListener("error", () =>
          log(
            `${name}: BŁĄD ładowania ${SOUND_SRC[name]} — kod ${audio.error?.code}`,
            audio.error?.message || "(brak komunikatu; kod 4 = plik nie istnieje lub zły format)",
          ),
        );
        audio.addEventListener("ended", () => log(`${name}: zakończono odtwarzanie`));
        return [name, audio];
      }),
    ) as Record<keyof typeof SOUND_SRC, HTMLAudioElement>;

    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(".jumpscare")) return; // zamknięcie duszka nie uruchamia go ponownie
      const clicked = target?.closest?.("[data-date]");
      const date = clicked?.getAttribute("data-date") ?? latest.current.selected;
      const entry = latest.current.schedule[date];
      const sound = soundForDay(date, entry);
      log("klik", {
        źródłoDaty: clicked ? "klikniętyDzień" : "wybranyDzień",
        date,
        shift: entry?.shift ?? "(brak wpisu)",
        wynik: sound ?? "cisza (reguła nie pasuje)",
      });
      if (!sound) return;

      if (sound === "jumpscare") {
        log("jumpscare: krzyk (Web Audio) + duch na ekranie", { date });
        log(`jumpscare: dźwięk ${playScreech(SCARE_DELAY_MS / 1000) ? "uruchomiony" : "NIE uruchomiony (brak AudioContext?)"}`);
        latest.current.onJumpScare(date);
        return;
      }

      const audio = audios[sound];
      log(`${sound}: play()`, { readyState: audio.readyState, networkState: audio.networkState, muted: audio.muted, volume: audio.volume });
      audio.currentTime = 0;
      audio.play().then(
        () => log(`${sound}: play() OK — powinno być słychać`),
        (error: unknown) => log(`${sound}: play() ODRZUCONE`, error),
      );
    };

    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}
