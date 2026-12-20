import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import EditDepartmentForm from "./edit-form";
import { AvailabilityManager } from "../availability-manager";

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
    <div className="space-y-6">
      <EditDepartmentForm department={department} buildings={buildings} />
      <AvailabilityManager
        departmentId={department.id}
        closedWeekdays={department.closedWeekdays}
        closures={department.closures.map((closure) => ({
          id: closure.id,
          startDate: closure.startDate.toISOString().slice(0, 10),
          endDate: closure.endDate.toISOString().slice(0, 10),
          type: closure.type,
          allDay: closure.allDay,
          startMinute: closure.startMinute,
          endMinute: closure.endMinute,
        }))}
      />
    </div>
  );
}
