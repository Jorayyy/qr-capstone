import { describe, expect, it } from "vitest";
import {
  availabilityForDate,
  headAvailabilityForDate,
  isoWeekday,
  manilaIso,
  type AvailabilityClosure,
} from "@/lib/department-availability";
import { closureSchema, weeklyClosedSchema } from "@/lib/validation";

function closure(overrides: Partial<AvailabilityClosure> = {}): AvailabilityClosure {
  return {
    startDate: new Date("2026-12-22T00:00:00.000Z"),
    endDate: new Date("2026-12-24T00:00:00.000Z"),
    type: "CLOSED",
    scope: "HEAD",
    allDay: true,
    startMinute: null,
    endMinute: null,
    ...overrides,
  };
}

describe("availabilityForDate", () => {
  it("treats closed weekdays as closed all day", () => {
    const rule = { closedWeekdays: [0, 6], closures: [] };
    expect(availabilityForDate(rule, "2026-12-20").status).toBe("CLOSED");
    expect(availabilityForDate(rule, "2026-12-21").status).toBe("AVAILABLE");
  });

  it("covers inclusive multi-day closure ranges", () => {
    const rule = { closedWeekdays: [], closures: [closure()] };
    expect(availabilityForDate(rule, "2026-12-21").status).toBe("AVAILABLE");
    expect(availabilityForDate(rule, "2026-12-22").status).toBe("CLOSED");
    expect(availabilityForDate(rule, "2026-12-24").status).toBe("CLOSED");
    expect(availabilityForDate(rule, "2026-12-25").status).toBe("AVAILABLE");
  });

  it("labels all-day leave as on leave", () => {
    const rule = { closedWeekdays: [], closures: [closure({ type: "ON_LEAVE" })] };
    expect(availabilityForDate(rule, "2026-12-23")).toEqual({ status: "ON_LEAVE", label: "On leave" });
  });

  it("marks partial-day entries as partial", () => {
    const rule = {
      closedWeekdays: [],
      closures: [closure({ startDate: new Date("2026-12-21T00:00:00.000Z"), endDate: new Date("2026-12-21T00:00:00.000Z"), allDay: false, startMinute: 8 * 60, endMinute: 12 * 60 })],
    };
    expect(availabilityForDate(rule, "2026-12-21")).toEqual({ status: "PARTIAL", label: "Partial day" });
    expect(availabilityForDate(rule, "2026-12-22").status).toBe("AVAILABLE");
  });

  it("prefers an all-day entry over a partial one", () => {
    const rule = {
      closedWeekdays: [],
      closures: [
        closure({ type: "ON_LEAVE" }),
        closure({ allDay: false, startMinute: 9 * 60, endMinute: 10 * 60 }),
      ],
    };
    expect(availabilityForDate(rule, "2026-12-22").status).toBe("ON_LEAVE");
  });

  it("lets a closed weekday win over an on-leave entry", () => {
    const rule = { closedWeekdays: [2], closures: [closure({ type: "ON_LEAVE" })] };
    expect(availabilityForDate(rule, "2026-12-22").status).toBe("CLOSED");
  });

  it("converts Manila-day instants to the right calendar date", () => {
    expect(manilaIso(new Date("2026-12-20T16:30:00.000Z"))).toBe("2026-12-21");
    expect(isoWeekday("2026-12-20")).toBe(0);
  });
});

describe("headAvailabilityForDate", () => {
  it("ignores office closures and closed weekdays", () => {
    const closures = [closure({ type: "CLOSED" })];
    expect(headAvailabilityForDate(closures, "2026-12-22")).toEqual({
      status: "AVAILABLE",
      label: "Available",
    });
  });

  it("ignores internal office-scoped leave entries", () => {
    expect(
      headAvailabilityForDate([closure({ type: "ON_LEAVE", scope: "OFFICE" })], "2026-12-23")
    ).toEqual({ status: "AVAILABLE", label: "Available" });
  });

  it("reports all-day leave and out-of-office entries", () => {
    expect(
      headAvailabilityForDate([closure({ type: "ON_LEAVE" })], "2026-12-23")
    ).toEqual({ status: "ON_LEAVE", label: "On leave" });
    expect(
      headAvailabilityForDate([closure({ type: "OUT" })], "2026-12-23")
    ).toEqual({ status: "OUT", label: "Out of office" });
  });

  it("marks partial-day entries as partial and prefers all-day entries", () => {
    const partial = closure({
      type: "OUT",
      startDate: new Date("2026-12-22T00:00:00.000Z"),
      endDate: new Date("2026-12-22T00:00:00.000Z"),
      allDay: false,
      startMinute: 8 * 60,
      endMinute: 12 * 60,
    });
    expect(headAvailabilityForDate([partial], "2026-12-22")).toEqual({
      status: "PARTIAL",
      label: "Partial day",
    });
    expect(
      headAvailabilityForDate([partial, closure({ type: "ON_LEAVE" })], "2026-12-22").status
    ).toBe("ON_LEAVE");
  });
});

describe("closureSchema", () => {
  const base = {
    departmentId: "11111111-1111-4111-8111-111111111111",
    startDate: "2026-12-22",
    endDate: "2026-12-24",
    type: "CLOSED",
    scope: "OFFICE",
    allDay: true,
    startTime: "",
    endTime: "",
  };

  it("accepts a valid all-day range", () => {
    const parsed = closureSchema.safeParse(base);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.startMinute).toBeNull();
  });

  it("accepts the out-of-office type", () => {
    expect(closureSchema.safeParse({ ...base, type: "OUT" }).success).toBe(true);
    expect(
      closureSchema.safeParse({ ...base, type: "OUT", scope: "HEAD" }).success
    ).toBe(true);
  });

  it("rejects office-closed entries scoped to the head", () => {
    expect(closureSchema.safeParse({ ...base, type: "CLOSED", scope: "HEAD" }).success).toBe(false);
  });

  it("rejects reversed dates and invalid partial windows", () => {
    expect(closureSchema.safeParse({ ...base, endDate: "2026-12-21" }).success).toBe(false);
    expect(
      closureSchema.safeParse({ ...base, allDay: false, startTime: "12:00", endTime: "08:00" }).success
    ).toBe(false);
    expect(
      closureSchema.safeParse({ ...base, allDay: false, startTime: "8am", endTime: "12:00" }).success
    ).toBe(false);
    const ok = closureSchema.safeParse({ ...base, allDay: false, startTime: "08:00", endTime: "12:00" });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.startMinute).toBe(480);
  });
});

describe("weeklyClosedSchema", () => {
  it("dedupes, sorts and validates weekday numbers", () => {
    const parsed = weeklyClosedSchema.safeParse({
      departmentId: "11111111-1111-4111-8111-111111111111",
      weekdays: [6, 0, 6],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.weekdays).toEqual([0, 6]);
    expect(
      weeklyClosedSchema.safeParse({
        departmentId: "11111111-1111-4111-8111-111111111111",
        weekdays: [7],
      }).success
    ).toBe(false);
  });
});
