import {
  headAvailabilityForDate,
  isoWeekday,
  manilaIso,
  type AvailabilityClosure,
} from "@/lib/department-availability";
import { manilaMidnight, manilaParts } from "@/lib/ph-time";

const WEEKDAY_HEADERS = ["S", "M", "T", "W", "T", "F", "S"];
const HORIZON_DAYS = 60;

const CELL_TONES = {
  AVAILABLE: "bg-[var(--success-soft)] text-[var(--success)]",
  ON_LEAVE: "bg-[var(--warning-soft)] text-[var(--warning-strong)]",
  OUT: "bg-[var(--danger-soft)] text-[var(--danger)]",
  PARTIAL: "bg-[var(--brand-soft)] text-[var(--brand)]",
  WEEKEND: "bg-[var(--surface-muted)] text-[var(--muted)]",
} as const;

type PreviewStatus = keyof typeof CELL_TONES;

const LEGEND = [
  { status: "AVAILABLE", label: "Available", dot: "bg-[var(--success)]" },
  { status: "ON_LEAVE", label: "On leave", dot: "bg-[var(--warning)]" },
  { status: "OUT", label: "Out", dot: "bg-[var(--danger)]" },
  { status: "PARTIAL", label: "Partial", dot: "bg-[var(--brand)]" },
  { status: "WEEKEND", label: "Weekend", dot: "bg-[var(--muted)]" },
] as const;

export function HeadAvailabilityPreview({ closures }: { closures: AvailabilityClosure[] }) {
  const now = new Date();
  const parts = manilaParts(now);
  const todayIso = manilaIso(now);

  const days = Array.from({ length: HORIZON_DAYS }, (_, index) => {
    const date = new Date(manilaMidnight(parts.year, parts.month, parts.day + index));
    const iso = manilaIso(date);
    const weekday = isoWeekday(iso);
    const base = headAvailabilityForDate(closures, iso);
    const status: PreviewStatus =
      (weekday === 0 || weekday === 6) && base.status === "AVAILABLE" ? "WEEKEND" : base.status;
    return {
      iso,
      dayNumber: manilaParts(date).day,
      weekday,
      status,
      label: status === "WEEKEND" ? "Weekend" : base.label,
    };
  });

  const leadingBlanks = days[0]?.weekday ?? 0;

  return (
    <div>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_HEADERS.map((day, index) => (
          <div
            key={`${day}-${index}`}
            className="pb-0.5 text-center text-[10px] font-semibold uppercase text-[var(--muted)]"
          >
            {day}
          </div>
        ))}
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <div key={`blank-${index}`} />
        ))}
        {days.map((day) => (
          <div
            key={day.iso}
            title={`${day.iso} · ${day.label}`}
            aria-label={`${day.iso}: ${day.label}`}
            className={`flex h-6 items-center justify-center rounded text-[10px] font-semibold tabular-nums ${
              CELL_TONES[day.status]
            } ${day.iso === todayIso ? "ring-2 ring-[var(--brand)] ring-offset-1 ring-offset-[var(--surface)]" : ""}`}
          >
            {day.dayNumber}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[var(--muted)]">
        {LEGEND.map((item) => (
          <span key={item.status} className="inline-flex items-center gap-1">
            <span aria-hidden className={`h-2 w-2 rounded-full ${item.dot}`} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
