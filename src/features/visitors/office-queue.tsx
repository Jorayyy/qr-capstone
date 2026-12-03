import Link from "next/link";
import { db } from "@/lib/db";
import { Avatar, Badge, Card, CardHeader, EmptyState, Metric } from "@/components/ui";
import { PH_TZ } from "@/lib/ph-time";
import { manilaDayBounds, todayIso } from "@/lib/registration";
import { phQueueDay } from "@/lib/queue";
import { ArrowRight, Clock } from "lucide-react";
import { CallNextButton, CompleteButton, ServeButton } from "./queue-actions";

function timeLabel(value: Date | null | undefined): string {
  if (!value) return "—";
  return value.toLocaleTimeString("en-PH", {
    timeZone: PH_TZ,
    hour: "numeric",
    minute: "2-digit",
  });
}

function elapsed(from: Date): string {
  const minutes = Math.max(0, Math.floor((Date.now() - from.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function purposeLabel(
  stop: { purpose: string | null; purposeOther: string | null },
  visit: { purpose: string; purposeOther: string | null }
): string {
  const purpose = stop.purpose ?? visit.purpose;
  const other = stop.purpose === "OTHER" ? stop.purposeOther : visit.purposeOther;
  return purpose === "OTHER" && other ? other : purpose.replaceAll("_", " ");
}

/** Live numbered queue and current visitor transactions for one office. */
export async function OfficeQueue({
  departmentId,
  title = "Office queue",
  subtitle = "Numbered queue after gate check-in, and visitors currently at your office",
  visitorBasePath = "/staff/visitors",
}: {
  departmentId: string;
  title?: string;
  subtitle?: string;
  visitorBasePath?: string;
}) {
  const { start, end } = manilaDayBounds(todayIso());

  const [waiting, serving, expected] = await Promise.all([
    db.visitStop.findMany({
      where: {
        departmentId,
        queueDay: phQueueDay(),
        queuedAt: { not: null },
        checkedInAt: null,
        checkedOutAt: null,
        visit: { status: "CHECKED_IN" },
      },
      orderBy: { queueNumber: "asc" },
      take: 50,
      select: {
        id: true,
        queueNumber: true,
        queuedAt: true,
        purpose: true,
        purposeOther: true,
        hostName: true,
        visit: {
          select: {
            id: true,
            purpose: true,
            purposeOther: true,
            hostName: true,
            visitor: { select: { id: true, firstName: true, lastName: true, company: true } },
          },
        },
      },
    }),
    db.visitStop.findMany({
      where: {
        departmentId,
        checkedInAt: { not: null },
        checkedOutAt: null,
        visit: { status: "CHECKED_IN" },
      },
      orderBy: { checkedInAt: "asc" },
      take: 50,
      select: {
        id: true,
        queueNumber: true,
        checkedInAt: true,
        purpose: true,
        purposeOther: true,
        hostName: true,
        visit: {
          select: {
            id: true,
            purpose: true,
            purposeOther: true,
            hostName: true,
            visitor: { select: { id: true, firstName: true, lastName: true, company: true } },
          },
        },
      },
    }),
    db.visit.findMany({
      where: {
        status: "PENDING",
        AND: [
          { OR: [{ departmentId }, { stops: { some: { departmentId } } }] },
          {
            OR: [
              { expectedArrival: { gte: start, lt: end } },
              { expectedArrival: null, createdAt: { gte: start, lt: end } },
            ],
          },
        ],
      },
      orderBy: [{ expectedArrival: "asc" }, { createdAt: "asc" }],
      take: 50,
      select: {
        id: true,
        expectedArrival: true,
        purpose: true,
        purposeOther: true,
        visitor: { select: { id: true, firstName: true, lastName: true, company: true } },
      },
    }),
  ]);

  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={subtitle}
        action={<CallNextButton departmentId={departmentId} disabled={waiting.length === 0} />}
      />

      <div className="flex flex-col divide-y divide-[var(--border)] border-b border-[var(--border)] sm:flex-row sm:divide-x sm:divide-y-0">
        <Metric label="Waiting in queue" value={waiting.length} hint="Checked in at the gate, waiting for your office." />
        <Metric label="In office now" value={serving.length} hint="Called or being served at your office." />
        <Metric label="Expected today" value={expected.length} hint="Pre-registered, not yet at the gate." />
      </div>

      <div className="grid gap-0 divide-y divide-[var(--border)] xl:grid-cols-3 xl:divide-x xl:divide-y-0">
        <section>
          <p className="border-b border-[var(--border)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Waiting in queue
          </p>
          {waiting.length === 0 ? (
            <EmptyState title="No one waiting" hint="Visitors who check in at the gate join this queue." />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {waiting.map((stop) => {
                const name = `${stop.visit.visitor.firstName} ${stop.visit.visitor.lastName}`;
                return (
                  <li key={stop.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-sm font-semibold tabular-nums text-[var(--brand)]">
                      #{stop.queueNumber ?? "—"}
                    </span>
                    <Avatar name={name} className="hidden sm:inline-flex" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="truncate text-xs text-[var(--muted)]">
                        {purposeLabel(stop, stop.visit)} · {stop.visit.visitor.company ?? "Walk-in"}
                      </p>
                      {stop.hostName || stop.visit.hostName ? (
                        <p className="truncate text-xs text-[var(--muted)]">
                          Host: {stop.hostName ?? stop.visit.hostName}
                        </p>
                      ) : null}
                    </div>
                    <div className="text-right">
                      <p className="text-xs tabular-nums text-[var(--muted)]">
                        {stop.queuedAt ? elapsed(stop.queuedAt) : "—"}
                      </p>
                      <ServeButton stopId={stop.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <p className="border-b border-[var(--border)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Current transactions
          </p>
          {serving.length === 0 ? (
            <EmptyState title="No visitors in office" hint="Call the next person from the queue." />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {serving.map((stop) => {
                const name = `${stop.visit.visitor.firstName} ${stop.visit.visitor.lastName}`;
                return (
                  <li key={stop.id} className="flex items-center gap-3 px-5 py-3">
                    {stop.queueNumber ? (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--success-soft)] text-sm font-semibold tabular-nums text-[var(--success)]">
                        #{stop.queueNumber}
                      </span>
                    ) : (
                      <Avatar name={name} className="h-9 w-9" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="truncate text-xs text-[var(--muted)]">
                        {purposeLabel(stop, stop.visit)}
                      </p>
                      <p className="truncate text-xs text-[var(--muted)]">
                        Host: {stop.hostName ?? stop.visit.hostName ?? "Any"} ·{" "}
                        {stop.visit.visitor.company ?? "Walk-in"}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge tone="green">In office</Badge>
                      <p className="mt-1 flex items-center justify-end gap-1 text-xs tabular-nums text-[var(--muted)]">
                        <Clock className="h-3 w-3" />
                        {stop.checkedInAt ? elapsed(stop.checkedInAt) : "—"}
                      </p>
                      <CompleteButton stopId={stop.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <p className="border-b border-[var(--border)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Expected today
          </p>
          {expected.length === 0 ? (
            <EmptyState title="No expected visitors" hint="Pre-registered visitors for today appear here." />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {expected.map((visit) => {
                const name = `${visit.visitor.firstName} ${visit.visitor.lastName}`;
                const purpose =
                  visit.purpose === "OTHER" && visit.purposeOther
                    ? visit.purposeOther
                    : visit.purpose.replaceAll("_", " ");
                return (
                  <li key={visit.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{name}</p>
                      <p className="truncate text-xs text-[var(--muted)]">
                        {purpose} · {visit.visitor.company ?? "Walk-in"}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge tone="amber">Expected</Badge>
                      <p className="mt-1 text-xs tabular-nums text-[var(--muted)]">
                        {timeLabel(visit.expectedArrival)}
                      </p>
                    </div>
                    <Link
                      href={`${visitorBasePath}/${visit.visitor.id}`}
                      className="text-[var(--brand)] hover:underline"
                      aria-label={`Open ${name}`}
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Card>
  );
}
