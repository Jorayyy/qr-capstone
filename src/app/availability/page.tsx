import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { PublicShell } from "@/components/public-shell";
import { Badge, buttonClass } from "@/components/ui";
import { DepartmentPicker } from "@/features/departments/department-picker";
import { buildingLabel } from "@/lib/buildings";
import {
  headAvailabilityForDate,
  isoWeekday,
  manilaIso,
  type AvailabilityClosure,
} from "@/lib/department-availability";
import { manilaMidnight, manilaParts, PH_TZ } from "@/lib/ph-time";
import { SITE } from "@/lib/site-info";
import { uuidSchema } from "@/lib/validation";
import { getCampusClosingMinute } from "@/lib/auto-checkout";
import { isOfficeOpenNow } from "@/lib/closing-time";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarOff,
  Clock,
  Clock3,
  DoorOpen,
  Minus,
  UserX,
} from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Head of office availability · ${SITE.shortName} Visitor Management`,
  description: `Check when EVSU heads of office are on leave, out of office, or available over the next 60 days before visiting.`,
};

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HORIZON_DAYS = 60;

const CELL_TONES = {
  AVAILABLE: "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]",
  ON_LEAVE: "border-[var(--warning)]/30 bg-[var(--warning-soft)] text-[var(--warning-strong)]",
  OUT: "border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]",
  PARTIAL: "border-[var(--brand)]/30 bg-[var(--brand-soft)] text-[var(--brand)]",
  WEEKEND: "border-dashed border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted)]",
} as const;

const STATUS_ICONS = {
  AVAILABLE: DoorOpen,
  ON_LEAVE: CalendarOff,
  OUT: UserX,
  PARTIAL: Clock3,
  WEEKEND: Minus,
} as const;

const LEGEND = [
  { status: "AVAILABLE", label: "Available", description: "Head of office available" },
  { status: "ON_LEAVE", label: "On leave", description: "Head of office on leave" },
  { status: "OUT", label: "Out of office", description: "Official travel, seminar, or other absence" },
  { status: "PARTIAL", label: "Partial day", description: "Available part of the day only" },
  { status: "WEEKEND", label: "Weekend", description: "Not a regular office day" },
] as const;

const LEGEND_ICON_TONES = {
  AVAILABLE: "text-[var(--success)]",
  ON_LEAVE: "text-[var(--warning)]",
  OUT: "text-[var(--danger)]",
  PARTIAL: "text-[var(--brand)]",
  WEEKEND: "text-[var(--muted)]",
} as const;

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

function closureLabel(closure: AvailabilityClosure): string {
  if (!closure.allDay) {
    return `Partial day (${clockLabel(closure.startMinute ?? 0)}–${clockLabel(closure.endMinute ?? 0)})`;
  }
  return closure.type === "ON_LEAVE" ? "On leave" : "Out of office";
}

function closureTone(closure: AvailabilityClosure): "amber" | "red" | "brand" {
  if (!closure.allDay) return "brand";
  return closure.type === "ON_LEAVE" ? "amber" : "red";
}

export default async function AvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<{ dept?: string }>;
}) {
  const { dept: rawDept } = await searchParams;
  const deptParsed = rawDept ? uuidSchema.safeParse(rawDept) : null;

  const now = new Date();
  const nowParts = manilaParts(now);
  const todayIso = manilaIso(now);
  const windowStart = new Date(`${todayIso}T00:00:00.000Z`);
  const lastDate = new Date(manilaMidnight(nowParts.year, nowParts.month, nowParts.day + HORIZON_DAYS - 1));
  const windowEnd = new Date(`${manilaIso(lastDate)}T00:00:00.000Z`);

  const departments = await db.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      officeOpen: true,
      headInOffice: true,
      contactPerson: true,
      statusUpdatedAt: true,
      closingMinute: true,
      buildings: { select: { building: { select: { name: true } } } },
    },
  });

  const selected =
    (deptParsed?.success
      ? departments.find((department) => department.id === deptParsed.data)
      : undefined) ?? departments[0];

  const closures = selected
    ? await db.departmentClosure.findMany({
        where: {
          departmentId: selected.id,
          scope: "HEAD",
          type: { in: ["ON_LEAVE", "OUT"] },
          startDate: { lte: windowEnd },
          endDate: { gte: windowStart },
        },
        orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          startDate: true,
          endDate: true,
          type: true,
          scope: true,
          allDay: true,
          startMinute: true,
          endMinute: true,
        },
      })
    : [];

  const days = Array.from({ length: HORIZON_DAYS }, (_, index) => {
    const date = new Date(manilaMidnight(nowParts.year, nowParts.month, nowParts.day + index));
    const iso = manilaIso(date);
    return {
      iso,
      dayNumber: manilaParts(date).day,
      weekday: isoWeekday(iso),
      availability: headAvailabilityForDate(closures, iso),
    };
  });

  const leadingBlanks = days[0]?.weekday ?? 0;
  const campusClosing = await getCampusClosingMinute();
  const openNow = selected
    ? isOfficeOpenNow(selected.officeOpen, selected.closingMinute, campusClosing)
    : false;
  const todayLiveClosed = Boolean(selected) && !openNow;

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight text-[var(--brand)]">
              <CalendarDays className="h-7 w-7" />
              Head of office availability
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
              Check when the head of each office is on leave, out of office, or available over the
              next {HORIZON_DAYS} days before heading to campus.
            </p>
          </div>
          <Link href="/register" className={buttonClass("primary")}>
            Register to visit
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {departments.length === 0 ? (
          <p className="mt-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-8 text-center text-sm text-[var(--muted)]">
            The department directory is being updated. Please ask the Front Desk for assistance.
          </p>
        ) : selected ? (
          <>
            <div className="mt-6 max-w-2xl">
              <DepartmentPicker
                departments={departments.map((department) => ({
                  id: department.id,
                  name: department.name,
                  building: buildingLabel(department.buildings),
                  head: department.contactPerson,
                }))}
                selectedId={selected.id}
              />
            </div>

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--brand)]">
                    {selected.name}
                  </h2>
                  {buildingLabel(selected.buildings) && (
                    <p className="mt-1 text-sm text-[var(--muted)]">{buildingLabel(selected.buildings)}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={openNow ? "green" : "red"}>
                    {openNow ? "Open now" : "Closed now"}
                  </Badge>
                  <Badge tone={selected.headInOffice ? "brand" : "amber"}>
                    {selected.headInOffice ? "Head of office in" : "Head of office out"}
                  </Badge>
                </div>
              </div>

              <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-[var(--border)] pt-4 text-sm">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--muted)]" />
                  <dt className="text-[var(--muted)]">Office hours</dt>
                  <dd className="font-semibold">
                    {SITE.officeHours[0].days}: {SITE.officeHours[0].hours}
                  </dd>
                </div>
                {selected.closingMinute != null && (
                  <div className="flex items-center gap-2">
                    <dt className="text-[var(--muted)]">Closes</dt>
                    <dd className="font-semibold">{clockLabel(selected.closingMinute)}</dd>
                  </div>
                )}
              </dl>
              {todayLiveClosed && (
                <p className="mt-4 rounded-lg border border-[var(--danger)]/25 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
                  {selected.name} is marked closed right now
                  {selected.statusUpdatedAt
                    ? ` (updated ${selected.statusUpdatedAt.toLocaleString("en-PH", {
                        timeZone: PH_TZ,
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })})`
                    : ""}
                  .
                </p>
              )}
            </div>

            <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {WEEKDAY_HEADERS.map((day) => (
                  <div key={day} className="pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                    {day}
                  </div>
                ))}
                {Array.from({ length: leadingBlanks }, (_, index) => (
                  <div key={`blank-${index}`} aria-hidden className="min-h-16" />
                ))}
                {days.map((day) => {
                  const isToday = day.iso === todayIso;
                  const isWeekend = day.weekday === 0 || day.weekday === 6;
                  const status =
                    isWeekend && day.availability.status === "AVAILABLE"
                      ? "WEEKEND"
                      : day.availability.status;
                  const label = status === "WEEKEND" ? "Weekend" : day.availability.label;
                  const StatusIcon = STATUS_ICONS[status];
                  return (
                    <div
                      key={day.iso}
                      className={`relative flex min-h-16 flex-col justify-between rounded-md border p-1.5 sm:p-2 ${
                        CELL_TONES[status]
                      } ${isToday ? "ring-2 ring-[var(--brand)] ring-offset-1 ring-offset-[var(--surface)]" : ""}`}
                    >
                      <span className="text-sm font-semibold tabular-nums leading-none">{day.dayNumber}</span>
                      <StatusIcon
                        aria-hidden
                        className={`absolute right-1.5 top-1.5 h-3.5 w-3.5 ${
                          status === "AVAILABLE" ? "text-[var(--success)]" : ""
                        }`}
                      />
                      {status !== "AVAILABLE" && (
                        <span className="text-[10px] font-semibold leading-tight sm:text-[11px]">{label}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div
                aria-label="Calendar legend"
                className="mt-4 grid gap-2 border-t border-[var(--border)] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-5"
              >
                {LEGEND.map((item) => {
                  const LegendIcon = STATUS_ICONS[item.status];
                  return (
                    <div
                      key={item.status}
                      className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5"
                    >
                      <LegendIcon
                        aria-hidden
                        className={`mt-0.5 h-4 w-4 shrink-0 ${LEGEND_ICON_TONES[item.status]}`}
                      />
                      <span className="min-w-0">
                        <span className="block font-semibold text-[var(--foreground)]">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[var(--muted)]">{item.description}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {closures.length > 0 && (
              <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
                <h2 className="text-base font-semibold tracking-tight">Scheduled leaves &amp; out-of-office</h2>
                <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
                  {closures.map((closure) => {
                    const startIso = closure.startDate.toISOString().slice(0, 10);
                    const endIso = closure.endDate.toISOString().slice(0, 10);
                    return (
                      <li key={closure.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <span className="font-medium">
                          {startIso === endIso ? dateLabel(startIso) : `${dateLabel(startIso)} – ${dateLabel(endIso)}`}
                        </span>
                        <Badge tone={closureTone(closure)}>{closureLabel(closure)}</Badge>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <p className="mt-4 text-center text-xs text-[var(--muted)]">
              Head availability is updated by each office. On leave or out-of-office days, check
              with the Front Desk before visiting.
            </p>
          </>
        ) : null}
      </div>
    </PublicShell>
  );
}
