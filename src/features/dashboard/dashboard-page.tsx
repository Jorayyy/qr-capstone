import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader, Button, Card, CardHeader, EmptyState, Select } from "@/components/ui";
import { DashboardOverview } from "@/components/dashboard-overview";
import { OfficeQueue } from "@/features/visitors/office-queue";
import { AutoRefresh } from "@/components/auto-refresh";
import { isDashboardPeriod, type DashboardPeriod } from "@/lib/reports";
import { uuidSchema } from "@/lib/validation";
import { PH_TZ } from "@/lib/ph-time";
import { buildingLabel } from "@/lib/buildings";
import { QrCode } from "lucide-react";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; dept?: string }>;
}) {
  await requirePermission("visit:read");

  const { period: rawPeriod, dept: rawDept } = await searchParams;
  const period: DashboardPeriod = isDashboardPeriod(rawPeriod) ? rawPeriod : "day";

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
  const deptId = rawDept ? uuidSchema.safeParse(rawDept) : null;
  const selected =
    departments.find((department) => department.id === (deptId?.success ? deptId.data : undefined)) ??
    departments[0] ??
    null;

  const todayLabel = new Date().toLocaleDateString("en-PH", {
    timeZone: PH_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-6">
      <AutoRefresh />
      <PageHeader
        title="Dashboard"
        subtitle={todayLabel}
        actions={
          <Link href="/admin/scanner">
            <Button variant="secondary">
              <QrCode className="h-4 w-4" />
              Scan QR
            </Button>
          </Link>
        }
      />

      <DashboardOverview period={period} />

      <div id="office-queue" className="space-y-6 scroll-mt-6">
        <Card>
          <CardHeader title="Office queue" subtitle="Choose an office to manage its queue" />
          <form action="/admin/dashboard#office-queue" className="flex flex-wrap items-end gap-3 p-5">
            <input type="hidden" name="period" value={period} />
            <label className="min-w-56 flex-1 text-xs font-medium text-[var(--muted)]">
              Office
              <Select name="dept" defaultValue={selected?.id ?? ""} className="mt-1">
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                    {department.building ? ` (${department.building})` : ""}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" variant="secondary">
              View queue
            </Button>
          </form>
        </Card>

        {selected ? (
          <OfficeQueue
            departmentId={selected.id}
            title={`${selected.name} queue`}
            subtitle="Gate check-in queue and current transactions for this office"
            visitorBasePath="/admin/visitors"
          />
        ) : (
          <Card>
            <EmptyState title="No offices yet" hint="Add a department to start managing visitor queues." />
          </Card>
        )}
      </div>
    </div>
  );
}
