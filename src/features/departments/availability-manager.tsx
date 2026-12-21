"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Input, Select } from "@/components/ui";
import {
  createClosureAction,
  deleteClosureAction,
  setWeeklyClosedAction,
  type DepartmentActionState,
} from "@/lib/actions/departments";

export type ClosureRow = {
  id: string;
  startDate: string;
  endDate: string;
  type: "CLOSED" | "ON_LEAVE" | "OUT";
  allDay: boolean;
  startMinute: number | null;
  endMinute: number | null;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const INITIAL: DepartmentActionState = { success: false, message: "" };

function dateLabel(iso: string): string {
  return new Date(`${iso}T00:00:00.000Z`).toLocaleDateString("en-PH", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function clockLabel(minute: number): string {
  const hours = Math.floor(minute / 60);
  const minutes = String(minute % 60).padStart(2, "0");
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

function closureLabel(row: ClosureRow): string {
  if (!row.allDay) {
    return `Partial day ${clockLabel(row.startMinute ?? 0)}–${clockLabel(row.endMinute ?? 0)}`;
  }
  if (row.type === "ON_LEAVE") return "On leave";
  if (row.type === "OUT") return "Out of office";
  return "Closed";
}

function closureTone(row: ClosureRow): "amber" | "red" | "brand" {
  if (!row.allDay) return "brand";
  return row.type === "ON_LEAVE" ? "amber" : "red";
}

export function AvailabilityManager({
  departmentId,
  closedWeekdays,
  closures,
}: {
  departmentId: string;
  closedWeekdays: number[];
  closures: ClosureRow[];
}) {
  const router = useRouter();
  const [weeklyState, weeklyAction, weeklyPending] = useActionState(
    setWeeklyClosedAction,
    INITIAL
  );
  const [closureState, closureAction, closurePending] = useActionState(
    createClosureAction,
    INITIAL
  );
  const [allDay, setAllDay] = useState(true);
  const [pendingDelete, startDelete] = useTransition();

  function remove(id: string) {
    startDelete(async () => {
      await deleteClosureAction(id);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader
        title="Head availability & office closures"
        subtitle="Head leave and out-of-office entries appear on the public availability page; office closures stay internal."
      />
      <div className="space-y-6 p-5">
        <form action={weeklyAction} className="space-y-3">
          <input type="hidden" name="departmentId" value={departmentId} />
          <div>
            <p className="text-sm font-semibold">Closed weekdays</p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Internal office schedule; not shown on the public head availability page.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day, index) => (
              <label
                key={day}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold has-checked:border-[var(--brand)] has-checked:bg-[var(--brand-soft)] has-checked:text-[var(--brand)]"
              >
                <input
                  type="checkbox"
                  name="weekdays"
                  value={index}
                  defaultChecked={closedWeekdays.includes(index)}
                />
                {day}
              </label>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="secondary" disabled={weeklyPending}>
              Save weekly schedule
            </Button>
            {weeklyState.message && (
              <span className="text-xs text-[var(--muted)]">{weeklyState.message}</span>
            )}
          </div>
        </form>

        <form action={closureAction} className="space-y-3 border-t border-[var(--border)] pt-5">
          <input type="hidden" name="departmentId" value={departmentId} />
          <p className="text-sm font-semibold">Add leave, out-of-office, or closure</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs font-medium text-[var(--muted)]">
              Start date
              <Input type="date" name="startDate" required />
            </label>
            <label className="space-y-1 text-xs font-medium text-[var(--muted)]">
              End date
              <Input type="date" name="endDate" required />
            </label>
            <label className="space-y-1 text-xs font-medium text-[var(--muted)]">
              Type
              <Select name="type" defaultValue="ON_LEAVE">
                <option value="ON_LEAVE">On leave (head)</option>
                <option value="OUT">Out of office (head)</option>
                <option value="CLOSED">Closed (office)</option>
              </Select>
            </label>
            <div className="space-y-1 text-xs font-medium text-[var(--muted)]">
              Time
              <label className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-foreground">
                <input
                  type="checkbox"
                  name="allDay"
                  checked={allDay}
                  onChange={(event) => setAllDay(event.target.checked)}
                />
                <span className="text-xs font-medium">All day</span>
              </label>
            </div>
          </div>
          {!allDay && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs font-medium text-[var(--muted)]">
                From
                <Input type="time" name="startTime" required />
              </label>
              <label className="space-y-1 text-xs font-medium text-[var(--muted)]">
                Until
                <Input type="time" name="endTime" required />
              </label>
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={closurePending}>
              <Plus className="h-4 w-4" />
              Add entry
            </Button>
            {closureState.message && (
              <span className="text-xs text-[var(--muted)]">{closureState.message}</span>
            )}
          </div>
        </form>

        <div className="border-t border-[var(--border)] pt-5">
          <p className="text-sm font-semibold">Scheduled entries</p>
          {closures.length === 0 ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <CalendarDays className="h-3.5 w-3.5" />
              No availability entries scheduled.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {closures.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone={closureTone(row)}>
                      {closureLabel(row)}
                    </Badge>
                    <span className="tabular-nums text-[var(--muted)]">
                      {row.startDate === row.endDate
                        ? dateLabel(row.startDate)
                        : `${dateLabel(row.startDate)} – ${dateLabel(row.endDate)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(row.id)}
                    disabled={pendingDelete}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-50"
                    aria-label="Remove entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
