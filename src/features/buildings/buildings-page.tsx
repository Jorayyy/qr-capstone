import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Button, EmptyState } from "@/components/ui";
import { ArrowLeft } from "lucide-react";
import { AddBuildingForm, RenameBuildingForm, DeleteBuildingForm } from "./building-forms";

export default async function BuildingsPage() {
  await requirePermission("department:manage");

  const buildings = await db.building.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { departments: true } } },
  });

  return (
    <div>
      <PageHeader
        title="Buildings"
        subtitle="Campus buildings that departments can be assigned to"
        actions={
          <Link href="/admin/departments">
            <Button variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              Departments
            </Button>
          </Link>
        }
      />

      <Card className="mb-6">
        <CardHeader
          title="Add building"
          subtitle="Give each building one clear name; departments pick from this list."
        />
        <div className="p-5">
          <AddBuildingForm />
        </div>
      </Card>

      {buildings.length === 0 ? (
        <Card>
          <EmptyState title="No buildings" hint="Add a building to assign departments to it." />
        </Card>
      ) : (
        <Card>
          <CardHeader title={`${buildings.length} building${buildings.length === 1 ? "" : "s"}`} />
          <ul className="divide-y divide-[var(--border)]">
            {buildings.map((building) => (
              <li
                key={building.id}
                className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <RenameBuildingForm id={building.id} name={building.name} />
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {building._count.departments === 0
                      ? "Not linked to any department"
                      : `${building._count.departments} department${building._count.departments === 1 ? "" : "s"}`}
                  </p>
                </div>
                <DeleteBuildingForm
                  id={building.id}
                  departmentCount={building._count.departments}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
