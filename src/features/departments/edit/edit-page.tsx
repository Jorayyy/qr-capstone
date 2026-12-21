import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { Card, CardHeader, PageHeader, buttonClass } from "@/components/ui";
import { PH_TZ } from "@/lib/ph-time";
import EditDepartmentForm from "./edit-form";
import { AvailabilityManager } from "../availability-manager";
import { OfficeStatusControl } from "../status-control";
import { HeadAvailabilityPreview } from "../head-availability-preview";

export default async function EditDepartmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  await requirePermission("department:manage");

  const [department, buildings] = await Promise.all([
    db.department.findUnique({
      where: { id },
      include: {
        photos: { orderBy: { position: "asc" }, select: { path: true } },
        buildings: { select: { buildingId: true } },
        closures: {
          orderBy: { startDate: "asc" },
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
        },
      },
    }),
    db.building.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  if (!department) notFound();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <Link
          href="/admin/departments"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Departments
        </Link>
        <div className="mt-4">
          <PageHeader
            title="Edit department"
            subtitle={department.name}
            actions={
              <Link
                href={`/office/${department.id}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass("secondary")}
              >
                <ExternalLink className="h-4 w-4" />
                View public page
              </Link>
            }
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <EditDepartmentForm department={department} buildings={buildings} />

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Live status" subtitle="Shown to visitors right now" />
            <div className="space-y-3 p-5">
              <OfficeStatusControl
                departmentId={department.id}
                officeOpen={department.officeOpen}
                headInOffice={department.headInOffice}
              />
              <p className="text-xs text-[var(--muted)]">
                {department.officeOpen
                  ? "Visitors see this office as open."
                  : "Visitors see this office as closed."}{" "}
                {department.headInOffice
                  ? "The head of office is in."
                  : "The head of office is out — the system shows a notice."}
              </p>
              {department.statusUpdatedAt && (
                <p className="text-xs text-[var(--muted)]">
                  Last updated{" "}
                  {department.statusUpdatedAt.toLocaleString("en-PH", {
                    timeZone: PH_TZ,
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {department.statusUpdatedBy ? ` by ${department.statusUpdatedBy}` : ""}
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Public availability" subtitle="What visitors see" />
            <div className="space-y-4 p-5 text-xs text-[var(--muted)]">
              <p>
                Head of office:{" "}
                <span className="font-semibold text-[var(--foreground)]">
                  {department.contactPerson ?? "Not set"}
                </span>
              </p>
              <div>
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
                  Next 60 days
                </p>
                <HeadAvailabilityPreview closures={department.closures} />
              </div>
              <Link
                href={`/availability?dept=${department.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--brand)] hover:underline"
              >
                Open public availability
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </Card>
        </aside>
      </div>

      <AvailabilityManager
        departmentId={department.id}
        headName={department.contactPerson}
        closedWeekdays={department.closedWeekdays}
        closures={department.closures.map((closure) => ({
          id: closure.id,
          startDate: closure.startDate.toISOString().slice(0, 10),
          endDate: closure.endDate.toISOString().slice(0, 10),
          type: closure.type,
          scope: closure.scope,
          allDay: closure.allDay,
          startMinute: closure.startMinute,
          endMinute: closure.endMinute,
        }))}
      />
    </div>
  );
}
