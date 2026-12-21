import { manilaParts } from "@/lib/ph-time";

export type ClosureKind = "CLOSED" | "ON_LEAVE" | "OUT";
export type ClosureScopeKind = "HEAD" | "OFFICE";

export type AvailabilityClosure = {
  startDate: Date;
  endDate: Date;
  type: ClosureKind;
  scope: ClosureScopeKind;
  allDay: boolean;
  startMinute: number | null;
  endMinute: number | null;
};

export type AvailabilityRule = {
  closedWeekdays: number[];
  closures: AvailabilityClosure[];
};

export type DayAvailabilityStatus = "AVAILABLE" | "CLOSED" | "ON_LEAVE" | "OUT" | "PARTIAL";

export type DayAvailability = {
  status: DayAvailabilityStatus;
  label: string;
};

export type HeadAvailabilityStatus = Exclude<DayAvailabilityStatus, "CLOSED">;

export type HeadDayAvailability = {
  status: HeadAvailabilityStatus;
  label: string;
};

const LABELS: Record<DayAvailabilityStatus, string> = {
  AVAILABLE: "Available",
  CLOSED: "Closed",
  ON_LEAVE: "On leave",
  OUT: "Out of office",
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
  if (matching.some((closure) => closure.allDay && closure.type === "OUT")) {
    return { status: "OUT", label: LABELS.OUT };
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

/** Head-of-office schedule: only public HEAD-scoped ON_LEAVE and OUT entries count. */
export function headAvailabilityForDate(
  closures: AvailabilityClosure[],
  iso: string
): HeadDayAvailability {
  const matching = closures.filter(
    (closure) =>
      closure.scope === "HEAD" &&
      (closure.type === "ON_LEAVE" || closure.type === "OUT") &&
      storedIso(closure.startDate) <= iso &&
      iso <= storedIso(closure.endDate)
  );

  if (matching.some((closure) => closure.allDay && closure.type === "ON_LEAVE")) {
    return { status: "ON_LEAVE", label: LABELS.ON_LEAVE };
  }
  if (matching.some((closure) => closure.allDay && closure.type === "OUT")) {
    return { status: "OUT", label: LABELS.OUT };
  }
  if (
    matching.some(
      (closure) =>
        !closure.allDay &&
        closure.startMinute != null &&
        closure.endMinute != null &&
        closure.startMinute < closure.endMinute
    )
  ) {
    return { status: "PARTIAL", label: LABELS.PARTIAL };
  }
  return { status: "AVAILABLE", label: LABELS.AVAILABLE };
}
