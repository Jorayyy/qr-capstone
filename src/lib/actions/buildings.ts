"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getRequestContext, getSession, type SessionUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { can } from "@/lib/rbac";
import { buildingSchema, formString, uuidSchema } from "@/lib/validation";
import { revalidatePortals } from "@/lib/revalidate";
import { buildingNameKey } from "@/lib/buildings";

export type BuildingActionState = {
  success: boolean;
  message: string;
};

const DENIED: BuildingActionState = {
  success: false,
  message: "You are not authorized to manage buildings.",
};

async function guard(
  action: string,
  targetId?: string
): Promise<{ user: SessionUser; ctx: Awaited<ReturnType<typeof getRequestContext>> } | null> {
  const ctx = await getRequestContext();
  const user = await getSession();
  if (!user || !can(user.role, "department:manage")) {
    await recordAudit({
      actorId: user?.userId,
      actorEmail: user?.email,
      action,
      result: "DENIED",
      targetType: "action",
      targetId,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      meta: { permission: "department:manage", role: user?.role ?? "anonymous" },
    });
    return null;
  }
  return { user, ctx };
}

function revalidateBuildings() {
  revalidatePath("/admin/buildings");
  revalidatePath("/admin/departments");
  revalidatePath("/");
  revalidatePath("/register");
  revalidatePath("/office/[id]", "page");
  revalidatePortals();
}

export async function createBuildingAction(
  _prev: BuildingActionState,
  formData: FormData
): Promise<BuildingActionState> {
  const auth = await guard("BUILDING_CREATED");
  if (!auth) return DENIED;

  const parsed = buildingSchema.safeParse({ name: formString(formData, "name") });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Enter a building name." };
  }

  try {
    const existing = await db.building.findUnique({
      where: { nameKey: buildingNameKey(parsed.data.name) },
    });
    if (existing) return { success: false, message: "A building with this name already exists." };

    const building = await db.building.create({
      data: { name: parsed.data.name, nameKey: buildingNameKey(parsed.data.name) },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "BUILDING_CREATED",
      result: "SUCCESS",
      targetType: "building",
      targetId: building.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { name: building.name },
    });

    revalidateBuildings();
    return { success: true, message: `Building "${building.name}" added.` };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "BUILDING_CREATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to add building." };
  }
}

export async function updateBuildingAction(
  id: string,
  _prev: BuildingActionState,
  formData: FormData
): Promise<BuildingActionState> {
  const auth = await guard("BUILDING_UPDATED", id);
  if (!auth) return DENIED;

  const buildingId = uuidSchema.safeParse(id);
  if (!buildingId.success) return { success: false, message: "Invalid building." };

  const parsed = buildingSchema.safeParse({ name: formString(formData, "name") });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Enter a building name." };
  }

  try {
    const target = await db.building.findUnique({ where: { id: buildingId.data } });
    if (!target) return { success: false, message: "Building not found." };

    const nameKey = buildingNameKey(parsed.data.name);
    const duplicate = await db.building.findFirst({
      where: { nameKey, NOT: { id: buildingId.data } },
    });
    if (duplicate) return { success: false, message: "A building with this name already exists." };

    await db.building.update({
      where: { id: buildingId.data },
      data: { name: parsed.data.name, nameKey },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "BUILDING_UPDATED",
      result: "SUCCESS",
      targetType: "building",
      targetId: buildingId.data,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { name: parsed.data.name },
    });

    revalidateBuildings();
    return { success: true, message: `Building renamed to "${parsed.data.name}".` };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "BUILDING_UPDATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to rename building." };
  }
}

export async function deleteBuildingAction(id: string): Promise<BuildingActionState> {
  const auth = await guard("BUILDING_DELETED", id);
  if (!auth) return DENIED;

  const buildingId = uuidSchema.safeParse(id);
  if (!buildingId.success) return { success: false, message: "Invalid building." };

  try {
    const target = await db.building.findUnique({
      where: { id: buildingId.data },
      select: { id: true, name: true, _count: { select: { departments: true } } },
    });
    if (!target) return { success: false, message: "Building not found." };

    await db.building.delete({ where: { id: target.id } });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "BUILDING_DELETED",
      result: "SUCCESS",
      targetType: "building",
      targetId: target.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { name: target.name, departments: target._count.departments },
    });

    revalidateBuildings();
    return {
      success: true,
      message:
        target._count.departments > 0
          ? `Building removed. ${target._count.departments} department(s) are now unassigned from it.`
          : "Building removed.",
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "BUILDING_DELETE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to delete building." };
  }
}
