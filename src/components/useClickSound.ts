"use client";

import { useEffect, useRef } from "react";
import type { IsoDate } from "@/lib/dates";
import type { Schedule } from "@/lib/schedule";
import { soundForDay, type ClickSound } from "@/lib/sounds";

const SOUND_SRC: Record<ClickSound, string> = {
  serek: "/sounds/serek.mp3",
  zbyniooo: "/sounds/zbyniooo.ogg",
};

/**
 * Odtwarza dźwięk przy kliknięciu, zależnie od dnia, którego dotyczy kliknięcie
 * (kafelek lub wiersz „W pobliżu”; przy innych kliknięciach — wybrany dzień):
 * trzecia zmiana w weekend → SEREK, dzień wolny → ZBYNIOOO.
 */
export function useClickSound(schedule: Schedule, selected: IsoDate): void {
  const latest = useRef({ schedule, selected });
  latest.current = { schedule, selected };

  useEffect(() => {
    const audios = Object.fromEntries(
      (Object.keys(SOUND_SRC) as ClickSound[]).map((name) => {
        const audio = new Audio(SOUND_SRC[name]);
        audio.preload = "auto";
        return [name, audio];
      }),
    ) as Record<ClickSound, HTMLAudioElement>;

    const onClick = (event: MouseEvent) => {
      const clicked = (event.target as Element | null)?.closest?.("[data-date]");
      const date = clicked?.getAttribute("data-date") ?? latest.current.selected;
      const sound = soundForDay(date, latest.current.schedule[date]);
      if (!sound) return;

      const audio = audios[sound];
      audio.currentTime = 0;
      // Przeglądarka może odrzucić odtwarzanie (np. brak gestu użytkownika) — ignorujemy.
      audio.play().catch(() => {});
    };

    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}
