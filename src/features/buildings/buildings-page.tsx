import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Button, Badge } from "@/components/ui";
import { ArrowLeft, Building2 } from "lucide-react";
import { AddBuildingForm, BuildingRow } from "./building-forms";

export default async function BuildingsPage() {
  await requirePermission("department:manage");

  const buildings = await db.building.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { departments: true } } },
  });
  const linked = buildings.filter((building) => building._count.departments > 0).length;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        title="Buildings"
        subtitle="Campus buildings that departments can be assigned to"
        leading={
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] sm:inline-flex">
            <Building2 className="h-5 w-5" />
          </span>
        }
        actions={
          <Link href="/admin/departments">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              Departments
            </Button>
          </Link>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="order-2 lg:order-1">
          {buildings.length === 0 ? (
            <Card>
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
                  <Building2 className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold">No buildings yet</p>
                <p className="mt-1 max-w-sm text-xs text-[var(--muted)]">
                  Add the first campus building so departments can be linked to it.
                </p>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title="Campus buildings"
                subtitle={`${buildings.length} building${buildings.length === 1 ? "" : "s"} on the directory`}
                action={<Badge tone={linked > 0 ? "brand" : "gray"}>{linked} linked</Badge>}
              />
              <ul className="divide-y divide-[var(--border)]">
                {buildings.map((building) => (
                  <BuildingRow
                    key={building.id}
                    id={building.id}
                    name={building.name}
                    departmentCount={building._count.departments}
                  />
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-6">
          <Card>
            <CardHeader title="Add building" subtitle="Departments pick from this list." />
            <div className="p-5">
              <AddBuildingForm />
            </div>
          </Card>
          <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-xs leading-relaxed text-[var(--muted)]">
            Renaming a building updates every department linked to it. Deleting a building
            unassigns its departments.
          </p>
        </aside>
      </div>
    </div>
  );
}
