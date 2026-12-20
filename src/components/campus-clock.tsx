"use client";

import { useEffect, useState } from "react";
import { cx } from "@/components/ui";
import { PH_TZ } from "@/lib/ph-time";

type SegmentKey = "a" | "b" | "c" | "d" | "e" | "f" | "g";

const SEGMENTS: Record<SegmentKey, { x: number; y: number; width: number; height: number }> = {
  a: { x: 4, y: 0, width: 22, height: 5 },
  b: { x: 25, y: 5, width: 5, height: 20 },
  c: { x: 25, y: 27, width: 5, height: 20 },
  d: { x: 4, y: 47, width: 22, height: 5 },
  e: { x: 0, y: 27, width: 5, height: 20 },
  f: { x: 0, y: 5, width: 5, height: 20 },
  g: { x: 4, y: 23.5, width: 22, height: 5 },
};

const DIGIT_SEGMENTS: Record<string, readonly SegmentKey[]> = {
  "0": ["a", "b", "c", "d", "e", "f"],
  "1": ["b", "c"],
  "2": ["a", "b", "d", "e", "g"],
  "3": ["a", "b", "c", "d", "g"],
  "4": ["b", "c", "f", "g"],
  "5": ["a", "c", "d", "f", "g"],
  "6": ["a", "c", "d", "e", "f", "g"],
  "7": ["a", "b", "c"],
  "8": ["a", "b", "c", "d", "e", "f", "g"],
  "9": ["a", "b", "c", "d", "f", "g"],
};

const LIT = "#ffb224";
const UNLIT = "rgba(255, 178, 36, 0.09)";
const GLOW = "drop-shadow(0 0 5px rgba(255, 178, 36, 0.5))";

function LedDigit({ value }: { value: string }) {
  const lit = new Set(DIGIT_SEGMENTS[value] ?? []);
  return (
    <svg viewBox="0 0 30 52" className="h-9 w-auto sm:h-10" aria-hidden style={{ filter: GLOW }}>
      {(Object.keys(SEGMENTS) as SegmentKey[]).map((key) => {
        const segment = SEGMENTS[key];
        return (
          <rect
            key={key}
            x={segment.x}
            y={segment.y}
            width={segment.width}
            height={segment.height}
            rx={2.4}
            fill={lit.has(key) ? LIT : UNLIT}
          />
        );
      })}
    </svg>
  );
}

function LedColon({ on }: { on: boolean }) {
  return (
    <span aria-hidden className="flex h-9 flex-col justify-center gap-2 sm:h-10">
      <span
        className={cx(
          "h-1.5 w-1.5 rounded-full bg-[#ffb224] shadow-[0_0_6px_rgba(255,178,36,0.8)] transition-opacity duration-200",
          on ? "opacity-100" : "opacity-25"
        )}
      />
      <span
        className={cx(
          "h-1.5 w-1.5 rounded-full bg-[#ffb224] shadow-[0_0_6px_rgba(255,178,36,0.8)] transition-opacity duration-200",
          on ? "opacity-100" : "opacity-25"
        )}
      />
    </span>
  );
}

export function CampusClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setNow(new Date());
    });
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, []);

  const parts = now
    ? new Intl.DateTimeFormat("en-PH", {
        timeZone: PH_TZ,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).formatToParts(now)
    : [];
  const hour = (parts.find((part) => part.type === "hour")?.value ?? "").padStart(2, "0");
  const minute = parts.find((part) => part.type === "minute")?.value ?? "";
  const period = parts.find((part) => part.type === "dayPeriod")?.value ?? "";
  const dateLabel = now
    ? now.toLocaleDateString("en-PH", {
        timeZone: PH_TZ,
        weekday: "short",
        month: "short",
        day: "numeric",
      })
    : "";
  const digits = now ? [hour[0], hour[1], minute[0], minute[1]] : [" ", " ", " ", " "];
  const colonOn = now ? now.getSeconds() % 2 === 0 : false;
  const label = now ? `${hour}:${minute} ${period}, Philippine time` : "Campus time in Manila";

  return (
    <div
      role="timer"
      aria-label={label}
      className="inline-flex w-fit flex-col gap-2 rounded-xl border border-[#e2ab2c]/30 bg-[linear-gradient(180deg,#2b0b0c_0%,#180506_100%)] px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),inset_0_0_0_1px_rgba(255,178,36,0.05),0_14px_30px_-14px_rgba(0,0,0,0.8)]"
    >
      <div className="flex items-center justify-between gap-8">
        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#e9b949]/80">
          Campus time · Manila
        </span>
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-white/35">
          UTC+8
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <div className="flex items-center gap-1" aria-hidden>
          <LedDigit value={digits[0]} />
          <LedDigit value={digits[1]} />
          <LedColon on={colonOn} />
          <LedDigit value={digits[2]} />
          <LedDigit value={digits[3]} />
          <span className="ml-1.5 pb-1 text-xs font-semibold uppercase tracking-wider text-[#e9b949]">
            {period || "—"}
          </span>
        </div>
        <span className="pb-1 text-xs font-medium text-white/55">{dateLabel || "\u00A0"}</span>
      </div>
    </div>
  );
}
