import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, getRequestContext } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { can } from "@/lib/rbac";
import { LIMITS, WINDOWS, rateLimit } from "@/lib/rate-limit";
import { searchQuerySchema, uuidSchema } from "@/lib/validation";
import { PageHeader, Button, Card, Badge, EmptyState, Input, Select } from "@/components/ui";
import { Search } from "lucide-react";
import { DeleteVisitorButton } from "./actions-client";
import { currentPortal } from "@/lib/portal-server";
import { portalHref } from "@/lib/portal";
import { isBeforeManilaDay, manilaParts, PH_TZ } from "@/lib/ph-time";
import { buildingLabel } from "@/lib/buildings";

function timeLabel(value: Date | null | undefined): string {
  if (!value) return "—";
  return value.toLocaleTimeString("en-PH", {
    timeZone: PH_TZ,
    hour: "numeric",
    minute: "2-digit",
  });
}

function elapsed(from: Date | null | undefined): string {
  if (!from) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - from.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function expectedLabel(value: Date, method: string, now: Date): string {
  const parts = manilaParts(value);
  const today = manilaParts(now);
  const sameDay =
    parts.year === today.year && parts.month === today.month && parts.day === today.day;
  const date = sameDay
    ? "today"
    : value.toLocaleDateString("en-PH", {
        timeZone: PH_TZ,
        month: "short",
        day: "numeric",
      });
  const time =
    parts.hour === 0 && method === "PRE_REGISTERED"
      ? "any time"
      : value.toLocaleTimeString("en-PH", {
          timeZone: PH_TZ,
          hour: "numeric",
          minute: "2-digit",
        });
  return `${date}, ${time}`;
}

export default async function VisitorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; dept?: string }>;
}) {
  const user = await requirePermission("visitor:read");
  const portal = await currentPortal();
  const mayDelete = can(user.role, "visitor:delete");
  const { q: rawQ, dept: rawDept } = await searchParams;

  const search = rawQ ? searchQuerySchema.safeParse(rawQ) : null;
  const q = search?.success && search.data ? search.data : undefined;

  const deptParsed = rawDept ? uuidSchema.safeParse(rawDept) : null;
  const departmentId = deptParsed?.success ? deptParsed.data : undefined;

  let blocked = false;
  if (q) {
    const limit = await rateLimit(`search:user:${user.userId}`, LIMITS.searchPerUser(), WINDOWS.short);
    blocked = !limit.ok;
  }

  const departmentRows = await db.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      buildings: { select: { building: { select: { name: true } } } },
    },
  });
  const departments = departmentRows.map((department) => ({
    id: department.id,
    name: department.name,
    building: buildingLabel(department.buildings),
  }));

  const visitors = !blocked
    ? await db.visitor.findMany({
        where: {
          ...(q
            ? {
                OR: [
                  { firstName: { contains: q, mode: "insensitive" } },
                  { lastName: { contains: q, mode: "insensitive" } },
                  { email: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
          ...(departmentId ? { visits: { some: { departmentId } } } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          visits: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              status: true,
              departmentId: true,
              expectedArrival: true,
              actualArrival: true,
              method: true,
              createdAt: true,
              department: { select: { name: true } },
              stops: {
                select: {
                  departmentId: true,
                  queueNumber: true,
                  queuedAt: true,
                  checkedInAt: true,
                  checkedOutAt: true,
                  department: { select: { name: true } },
                },
              },
            },
          },
        },
      })
    : [];

  if (blocked) {
    const ctx = await getRequestContext();
    await recordAudit({
      actorId: user.userId,
      actorEmail: user.email,
      action: "SEARCH_RATE_LIMITED",
      result: "DENIED",
      ip: ctx.ip,
      requestId: ctx.requestId,
    });
  }

  const now = new Date();

  return (
    <div>
      <PageHeader
        title="Visitors"
        subtitle="Manage registered visitors"
      />

      <Card>
        <div className="border-b border-[var(--border)] px-5 py-3">
          <form className="flex max-w-xl flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
              <Input
                name="q"
                placeholder="Search by name or email..."
                defaultValue={rawQ ? rawQ.slice(0, 100) : undefined}
                maxLength={100}
                className="pl-9"
              />
            </div>
            <Select
              name="dept"
              aria-label="Filter by office"
              defaultValue={departmentId ?? ""}
              className="max-w-56"
            >
              <option value="">All offices</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.building ? ` (${d.building})` : ""}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">
              Filter
            </Button>
          </form>
        </div>

        {blocked ? (
          <EmptyState
            title="Too many searches"
            hint="Please wait a moment before searching again."
          />
        ) : visitors.length === 0 ? (
          <EmptyState
            title="No visitors found"
            hint={
              q || departmentId
                ? "Try a different search term or office."
                : "Register your first visitor to get started."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[900px]">
              <thead>
                <tr>
                  <th className="px-5 py-3 font-semibold">Name</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Phone</th>
                  <th className="px-5 py-3 font-semibold">Company</th>
                  <th className="px-5 py-3 font-semibold">ID Type</th>
                  <th className="px-5 py-3 font-semibold">Offices Visited</th>
                  <th className="px-5 py-3 font-semibold">Tracked now</th>
                  <th className="px-5 py-3 text-center">Total Visits</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visitors.map((v) => {
                  const visits = departmentId
                    ? v.visits.filter((visit) => visit.departmentId === departmentId)
                    : v.visits;
                  const offices = [...new Set(v.visits.map((visit) => visit.department?.name).filter(Boolean))] as string[];
                  const active =
                    v.visits.find((visit) => visit.status === "CHECKED_IN") ??
                    v.visits.find(
                      (visit) =>
                        visit.status === "PENDING" &&
                        !isBeforeManilaDay(visit.expectedArrival ?? visit.createdAt, now)
                    );
                  const insideStop = active?.stops.find((stop) => stop.checkedInAt && !stop.checkedOutAt);
                  const queuedStop = active?.stops.find(
                    (stop) => stop.queuedAt && !stop.checkedInAt && !stop.checkedOutAt
                  );
                  const locationName =
                    insideStop?.department.name ?? queuedStop?.department.name ?? active?.department.name;
                  const since =
                    insideStop?.checkedInAt ?? queuedStop?.queuedAt ?? active?.actualArrival ?? null;
                  return (
                    <tr key={v.id}>
                      <td className="px-5 py-3 font-medium">
                        {v.firstName} {v.lastName}
                      </td>
                      <td className="px-5 py-3 text-[var(--muted)]">{v.email ?? "—"}</td>
                      <td className="px-5 py-3 text-[var(--muted)]">{v.phone ?? "—"}</td>
                      <td className="px-5 py-3 text-[var(--muted)]">{v.company ?? "—"}</td>
                      <td className="px-5 py-3">
                        <Badge>{v.idType === "OTHER" && v.idTypeOther ? v.idTypeOther : v.idType.replace("_", " ")}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        {offices.length === 0 ? (
                          <span className="text-[var(--muted)]">—</span>
                        ) : (
                          <span className="flex flex-wrap gap-1">
                            {offices.slice(0, 2).map((name) => (
                              <Badge key={name} tone="brand">
                                {name}
                              </Badge>
                            ))}
                            {offices.length > 2 && (
                              <Badge>+{offices.length - 2}</Badge>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {active ? (
                          <div className="space-y-1">
                            {active.status === "CHECKED_IN" ? (
                              <Badge tone={insideStop ? "green" : "brand"}>
                                {insideStop ? "Inside" : "In queue"}
                              </Badge>
                            ) : (
                              <Badge tone="amber">Expected</Badge>
                            )}
                            <p className="text-xs text-[var(--muted)]">
                              {locationName ?? "—"}
                              {active.status === "CHECKED_IN"
                                ? since
                                  ? ` · ${insideStop ? "" : "queued "}${timeLabel(since)} (${elapsed(since)})`
                                  : ""
                                : ` · expected ${expectedLabel(
                                    active.expectedArrival ?? active.createdAt,
                                    active.method,
                                    now
                                  )}`}
                              {!insideStop && queuedStop?.queueNumber
                                ? ` · ticket #${queuedStop.queueNumber}`
                                : ""}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[var(--muted)]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-center font-medium">{visits.length}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={portalHref(portal, `/visitors/${v.id}`)}>
                            <Button variant="secondary" className="text-xs">
                              View
                            </Button>
                          </Link>
                          {mayDelete && <DeleteVisitorButton visitorId={v.id} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
