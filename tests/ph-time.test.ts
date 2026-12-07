import { describe, expect, it } from "vitest";
import { isBeforeManilaDay } from "@/lib/ph-time";

const at = (iso: string) => new Date(iso);

describe("isBeforeManilaDay", () => {
  const ref = at("2026-12-07T02:00:00Z"); // Dec 7, 10:00 Manila

  it("uses Manila calendar days, not UTC", () => {
    expect(isBeforeManilaDay(at("2026-12-06T16:30:00Z"), ref)).toBe(false); // Dec 7, 00:30 Manila
    expect(isBeforeManilaDay(at("2026-12-06T15:30:00Z"), ref)).toBe(true); // Dec 6, 23:30 Manila
  });

  it("is false for the same or a later day", () => {
    expect(isBeforeManilaDay(ref, ref)).toBe(false);
    expect(isBeforeManilaDay(at("2026-12-08T00:00:00Z"), ref)).toBe(false);
  });
});
