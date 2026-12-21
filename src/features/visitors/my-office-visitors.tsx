import Link from "next/link";
import { db } from "@/lib/db";
import { Avatar, Badge, Card, CardHeader, EmptyState, Metric } from "@/components/ui";
import { manilaMidnight, manilaParts, PH_TZ } from "@/lib/ph-time";
import { buildingLabel } from "@/lib/buildings";
import { availabilityForDate, manilaIso } from "@/lib/department-availability";
import { Building2, CalendarX } from "lucide-react";

function expectedLabel(expectedArrival: Date | null, method: string): string {
  if (!expectedArrival) return "—";
  const parts = manilaParts(expectedArrival);
  if (parts.hour === 0 && method === "PRE_REGISTERED") return "Any time";
  return expectedArrival.toLocaleTimeString("en-PH", {
    timeZone: PH_TZ,
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Today's expected and on-site visitors for the signed-in staff member's office. */
export async function MyOfficeVisitors({ departmentId }: { departmentId: string | null }) {
  if (!departmentId) {
    return (
      <Card>
        <CardHeader title="My Office Visitors" subtitle="Today" />
        <EmptyState
          title="No office assigned"
          hint="Ask an administrator to set your office in Admin → Security → Users."
        />
      </Card>
    );
  }

  const now = manilaParts(new Date());
  const start = manilaMidnight(now.year, now.month, now.day);
  const end = manilaMidnight(now.year, now.month, now.day + 1);

  const todayIso = manilaIso(new Date());
  const todayUtc = new Date(`${todayIso}T00:00:00.000Z`);

  const [department, visits] = await Promise.all([
    db.department.findUnique({
      where: { id: departmentId },
      select: {
        name: true,
        closedWeekdays: true,
        buildings: { select: { building: { select: { name: true } } } },
        closures: {
          where: { startDate: { lte: todayUtc }, endDate: { gte: todayUtc } },
          select: { startDate: true, endDate: true, type: true, scope: true, allDay: true, startMinute: true, endMinute: true },
        },
      },
    }),
    db.visit.findMany({
      where: {
        status: { in: ["PENDING", "CHECKED_IN", "CHECKED_OUT"] },
        AND: [
          { OR: [{ departmentId }, { stops: { some: { departmentId } } }] },
          {
            OR: [
              { expectedArrival: { gte: start, lt: end } },
              { expectedArrival: null, createdAt: { gte: start, lt: end } },
              { createdAt: { gte: start, lt: end } },
            ],
          },
        ],
      },
      orderBy: [{ expectedArrival: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        status: true,
        purpose: true,
        purposeOther: true,
        method: true,
        hostName: true,
        expectedArrival: true,
        createdAt: true,
        visitor: {
          select: { id: true, firstName: true, lastName: true, company: true },
        },
        stops: {
          where: { departmentId },
          select: {
            purpose: true,
            purposeOther: true,
            hostName: true,
            queueNumber: true,
            queuedAt: true,
            checkedInAt: true,
            checkedOutAt: true,
          },
        },
      },
    }),
  ]);

  const visitors = new Set(visits.map((visit) => visit.visitor.id)).size;
  const pending = visits.filter((visit) => visit.status === "PENDING").length;
  const onCampus = visits.filter(
    (visit) => visit.status === "CHECKED_IN" && !visit.stops.some((stop) => stop.checkedInAt)
  ).length;
  const arrived = visits.filter(
    (visit) => visit.status === "CHECKED_IN" && visit.stops.some((stop) => stop.checkedInAt)
  ).length;
  const completed = visits.filter((visit) => visit.status === "CHECKED_OUT").length;
  const officeName = department?.name ?? "My office";
  const officeBuilding = buildingLabel(department?.buildings);
  const todayAvailability = department
    ? availabilityForDate(
        { closedWeekdays: department.closedWeekdays, closures: department.closures },
        todayIso
      )
    : null;
  const todayLabel = new Date().toLocaleDateString("en-PH", {
    timeZone: PH_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <Card>
      <CardHeader
        title="My Office Visitors"
        subtitle={`${officeName}${officeBuilding ? ` · ${officeBuilding}` : ""} · ${todayLabel}`}
      />

      {department && todayAvailability && todayAvailability.status !== "AVAILABLE" ? (
        <div className="flex items-start gap-2.5 border-b border-[var(--warning)]/25 bg-[var(--warning-soft)] px-5 py-3 text-sm text-[var(--warning-strong)]">
          <CalendarX className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong className="font-semibold">
              {todayAvailability.status === "CLOSED"
                ? `${officeName} is marked closed today.`
                : `The head of ${officeName} is marked ${todayAvailability.label.toLowerCase()} today.`}
            </strong>{" "}
            {pending > 0
              ? `${pending} expected visit${pending === 1 ? "" : "s"} fall on this day — contact the visitor or reschedule.`
              : "No expected visits today."}
          </p>
        </div>
      ) : null}

      <div className="flex flex-col divide-y divide-[var(--border)] border-b border-[var(--border)] sm:flex-row sm:divide-x sm:divide-y-0">
        <Metric
          label="Visitors"
          value={visitors}
          hint="Visitors scheduled for your office today."
        />
        <Metric
          label="Expected"
          value={pending}
          hint="Registered but not yet at the gate."
        />
        <Metric
          label="In Queue"
          value={onCampus}
          hint="Checked in at the gate, waiting for this office."
        />
        <Metric
          label="In Office"
          value={arrived}
          hint="Arrived at this office and not yet checked out."
        />
        <Metric
          label="Complete Visit"
          value={completed}
          hint="Checked out today."
        />
      </div>

      {visits.length === 0 ? (
        <EmptyState
          title="No visitors today"
          hint={`No visits for ${officeName} today.`}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[760px]">
            <thead>
              <tr>
                <th className="px-5 py-2.5 font-semibold">Visitor</th>
                <th className="px-5 py-2.5 font-semibold">Company</th>
                <th className="px-5 py-2.5 font-semibold">Purpose</th>
                <th className="px-5 py-2.5 font-semibold">Host</th>
                <th className="px-5 py-2.5 font-semibold">Expected</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((visit) => {
                const stop = visit.stops[0] ?? null;
                const name = `${visit.visitor.firstName} ${visit.visitor.lastName}`;
                return (
                  <tr key={visit.id}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={name} />
                        <span className="font-medium">{name}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3 text-[var(--muted)]">{visit.visitor.company ?? "—"}</td>
                    <td className="px-5 py-3 text-[var(--muted)]">
                      {(stop?.purpose === "OTHER" && stop.purposeOther
                        ? stop.purposeOther
                        : stop?.purpose === "OTHER" && visit.purposeOther
                          ? visit.purposeOther
                          : stop?.purpose ?? visit.purpose
                      ).replaceAll("_", " ")}
                    </td>
                    <td className="px-5 py-3 text-[var(--muted)]">
                      {stop?.hostName ?? visit.hostName ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-[var(--muted)]">
                      {expectedLabel(visit.expectedArrival, visit.method)}
                    </td>
                    <td className="px-5 py-3">
                      {visit.status === "PENDING" ? (
                        <Badge tone="amber">Expected</Badge>
                      ) : visit.status === "CHECKED_IN" ? (
                        stop?.checkedInAt ? (
                          <Badge tone="green">In office</Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <Badge tone="brand">In queue</Badge>
                            {stop?.queueNumber ? (
                              <span className="text-xs tabular-nums text-[var(--muted)]">
                                #{stop.queueNumber}
                              </span>
                            ) : null}
                          </span>
                        )
                      ) : (
                        <Badge tone="gray">Complete Visit</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-[var(--border)] px-5 py-3 text-right">
        <Link
          href={`/staff/visitors?dept=${departmentId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand)] hover:underline"
        >
          <Building2 className="h-3.5 w-3.5" />
          View all visitors for this office
        </Link>
      </div>
    </Card>
  );
}
