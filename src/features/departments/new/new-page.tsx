import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import NewDepartmentForm from "./new-form";

export default async function NewDepartmentPage() {
  await requirePermission("department:manage");
  const buildings = await db.building.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return <NewDepartmentForm buildings={buildings} />;
}
