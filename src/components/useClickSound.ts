"use client";

import { useEffect } from "react";

const SOUND_SRC = "/sounds/zbyniooo.ogg";

/** Odtwarza dźwięk ZBYNIOOO przy każdym kliknięciu w dowolne miejsce strony. */
export function useClickSound(): void {
  useEffect(() => {
    const audio = new Audio(SOUND_SRC);
    audio.preload = "auto";

    const play = () => {
      audio.currentTime = 0;
      // Przeglądarka może odrzucić odtwarzanie (np. brak gestu użytkownika) — ignorujemy.
      audio.play().catch(() => {});
    };

    window.addEventListener("click", play, true);
    return () => window.removeEventListener("click", play, true);
  }, []);
}
