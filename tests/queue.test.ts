import { describe, expect, it } from "vitest";
import { phQueueDay } from "@/lib/queue";

describe("phQueueDay", () => {
  it("uses the Manila calendar day, not the UTC day", () => {
    // 23:00 UTC is already 07:00 the next day in Manila.
    expect(phQueueDay(new Date("2026-11-18T23:00:00Z")).toISOString()).toBe(
      "2026-11-19T00:00:00.000Z"
    );
    expect(phQueueDay(new Date("2026-11-19T15:59:00Z")).toISOString()).toBe(
      "2026-11-19T00:00:00.000Z"
    );
    expect(phQueueDay(new Date("2026-11-19T16:00:00Z")).toISOString()).toBe(
      "2026-11-20T00:00:00.000Z"
    );
  });
});
