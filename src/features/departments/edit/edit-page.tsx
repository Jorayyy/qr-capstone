import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import EditDepartmentForm from "./edit-form";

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
      },
    }),
    db.building.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  if (!department) notFound();

  return <EditDepartmentForm department={department} buildings={buildings} />;
}
