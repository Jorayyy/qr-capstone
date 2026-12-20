import { manilaParts } from "@/lib/ph-time";

export type ClosureKind = "CLOSED" | "ON_LEAVE";

export type AvailabilityClosure = {
  startDate: Date;
  endDate: Date;
  type: ClosureKind;
  allDay: boolean;
  startMinute: number | null;
  endMinute: number | null;
};

export type AvailabilityRule = {
  closedWeekdays: number[];
  closures: AvailabilityClosure[];
};

export type DayAvailability = {
  status: "AVAILABLE" | "CLOSED" | "ON_LEAVE" | "PARTIAL";
  label: string;
};

const LABELS: Record<DayAvailability["status"], string> = {
  AVAILABLE: "Available",
  CLOSED: "Closed",
  ON_LEAVE: "On leave",
  PARTIAL: "Partial day",
};

/** YYYY-MM-DD for a Manila calendar day. */
export function manilaIso(date: Date): string {
  const { year, month, day } = manilaParts(date);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** @db.Date values come back at UTC midnight, so their UTC date is the calendar date. */
function storedIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isoWeekday(iso: string): number {
  return new Date(`${iso}T00:00:00.000Z`).getUTCDay();
}

export function availabilityForDate(rule: AvailabilityRule, iso: string): DayAvailability {
  if (rule.closedWeekdays.includes(isoWeekday(iso))) {
    return { status: "CLOSED", label: LABELS.CLOSED };
  }

  const matching = rule.closures.filter(
    (closure) => storedIso(closure.startDate) <= iso && iso <= storedIso(closure.endDate)
  );

  if (matching.some((closure) => closure.allDay && closure.type === "CLOSED")) {
    return { status: "CLOSED", label: LABELS.CLOSED };
  }
  if (matching.some((closure) => closure.allDay && closure.type === "ON_LEAVE")) {
    return { status: "ON_LEAVE", label: LABELS.ON_LEAVE };
  }
  const partial = matching.some(
    (closure) =>
      !closure.allDay &&
      closure.startMinute != null &&
      closure.endMinute != null &&
      closure.startMinute < closure.endMinute
  );
  if (partial) {
    return { status: "PARTIAL", label: LABELS.PARTIAL };
  }
  return { status: "AVAILABLE", label: LABELS.AVAILABLE };
}
