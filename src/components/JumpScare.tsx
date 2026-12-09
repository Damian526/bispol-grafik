"use client";

import { useEffect } from "react";
import { MONTH_GENITIVE, WEEKDAY_FULL } from "@/lib/constants";
import { dayOf, weekdayIndex, type IsoDate } from "@/lib/dates";
import { Monster } from "./Monster";

/** Chwila ciszy i ciemności przed atakiem (ms) — musi zgadzać się z opóźnieniem krzyku w screech.ts. */
export const SCARE_DELAY_MS = 450;
const SCARE_TOTAL_MS = 3100;

interface JumpScareProps {
  date: IsoDate;
  onClose: () => void;
}

/**
 * Jump scare przy trzeciej zmianie w dzień powszedni: ekran gaśnie na moment,
 * po czym potwór rzuca się na widza z krzykiem, migotaniem i drganiem obrazu.
 */
export function JumpScare({ date, onClose }: JumpScareProps) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, SCARE_TOTAL_MS);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      className="jumpscare"
      role="alert"
      data-testid="jumpscare"
      onClick={onClose}
      style={{ ["--scare-delay" as string]: `${SCARE_DELAY_MS}ms` }}
    >
      <div className="jumpscare-lunge">
        <div className="jumpscare-shake">
          <Monster className="jumpscare-monster" />
        </div>
      </div>
      <div className="jumpscare-caption">
        3. zmiana w tygodniu — {WEEKDAY_FULL[weekdayIndex(date)]}, {dayOf(date)}{" "}
        {MONTH_GENITIVE[Number(date.slice(5, 7))]}
      </div>
    </div>
  );
}
