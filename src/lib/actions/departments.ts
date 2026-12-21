"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getRequestContext, getSession, type SessionUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { can, type Permission } from "@/lib/rbac";
import {
  campusClosingSchema,
  closureSchema,
  departmentSchema,
  departmentStatusSchema,
  formString,
  uuidSchema,
  weeklyClosedSchema,
} from "@/lib/validation";
import { revalidatePortals } from "@/lib/revalidate";
import { CAMPUS_CLOSING_KEY, formatClosingTime, parseClosingTime } from "@/lib/closing-time";

export type DepartmentActionState = {
  success: boolean;
  message: string;
};

const DENIED: DepartmentActionState = {
  success: false,
  message: "You are not authorized to manage departments.",
};

async function guard(
  permission: Permission,
  action: string,
  targetId?: string
): Promise<{ user: SessionUser; ctx: Awaited<ReturnType<typeof getRequestContext>> } | null> {
  const ctx = await getRequestContext();
  const user = await getSession();
  if (!user || !can(user.role, permission)) {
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
      meta: { permission, role: user?.role ?? "anonymous" },
    });
    return null;
  }
  return { user, ctx };
}

function readDepartmentForm(formData: FormData) {
  return departmentSchema.safeParse({
    name: formString(formData, "name"),
    buildingIds: formData
      .getAll("buildingIds")
      .map((value) => (typeof value === "string" ? value : "")),
    contactPerson: formString(formData, "contactPerson"),
    contactEmail: formString(formData, "contactEmail"),
    photoPaths: formData
      .getAll("photoPaths")
      .map((value) => (typeof value === "string" ? value : "")),
    closingTime: formString(formData, "closingTime"),
  });
}

async function buildingsExist(ids: string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const count = await db.building.count({ where: { id: { in: ids } } });
  return count === ids.length;
}

export async function createDepartmentAction(
  _prev: DepartmentActionState,
  formData: FormData
): Promise<DepartmentActionState> {
  const auth = await guard("department:manage", "DEPARTMENT_CREATED");
  if (!auth) return DENIED;

  const parsed = readDepartmentForm(formData);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check the form fields.",
    };
  }

  const { closingTime, photoPaths, buildingIds, ...fields } = parsed.data;
  const closingMinute = closingTime ? parseClosingTime(closingTime) : null;
  if (closingTime && closingMinute === null) {
    return { success: false, message: "Enter a valid closing time." };
  }

  try {
    const existing = await db.department.findFirst({ where: { name: parsed.data.name } });
    if (existing) {
      return { success: false, message: "A department with this name already exists." };
    }
    if (!(await buildingsExist(buildingIds))) {
      return { success: false, message: "One of the selected buildings no longer exists." };
    }

    const department = await db.department.create({
      data: {
        ...fields,
        photoPath: photoPaths[0] ?? null,
        closingMinute,
        photos: {
          create: photoPaths.map((path, position) => ({ path, position })),
        },
        buildings: {
          create: buildingIds.map((buildingId) => ({ buildingId })),
        },
      },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_CREATED",
      result: "SUCCESS",
      targetType: "department",
      targetId: department.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { name: department.name },
    });

    revalidatePath("/departments");
    revalidatePath("/");
    return { success: true, message: "Department created successfully." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_CREATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to create department." };
  }
}

export async function updateDepartmentAction(
  id: string,
  _prev: DepartmentActionState,
  formData: FormData
): Promise<DepartmentActionState> {
  const auth = await guard("department:manage", "DEPARTMENT_UPDATED", id);
  if (!auth) return DENIED;

  const departmentId = uuidSchema.safeParse(id);
  if (!departmentId.success) return { success: false, message: "Invalid department." };

  const parsed = readDepartmentForm(formData);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check the form fields.",
    };
  }

  const { closingTime, photoPaths, buildingIds, ...fields } = parsed.data;
  const closingMinute = closingTime ? parseClosingTime(closingTime) : null;
  if (closingTime && closingMinute === null) {
    return { success: false, message: "Enter a valid closing time." };
  }

  try {
    const target = await db.department.findUnique({ where: { id: departmentId.data } });
    if (!target) return { success: false, message: "Department not found." };

    const duplicate = await db.department.findFirst({
      where: { name: parsed.data.name, NOT: { id: departmentId.data } },
    });
    if (duplicate) {
      return { success: false, message: "A department with this name already exists." };
    }
    if (!(await buildingsExist(buildingIds))) {
      return { success: false, message: "One of the selected buildings no longer exists." };
    }

    await db.department.update({
      where: { id: departmentId.data },
      data: {
        ...fields,
        photoPath: photoPaths[0] ?? null,
        closingMinute,
        photos: {
          deleteMany: {},
          create: photoPaths.map((path, position) => ({ path, position })),
        },
        buildings: {
          deleteMany: {},
          create: buildingIds.map((buildingId) => ({ buildingId })),
        },
      },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_UPDATED",
      result: "SUCCESS",
      targetType: "department",
      targetId: departmentId.data,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { name: parsed.data.name },
    });

    revalidatePath("/departments");
    revalidatePath("/");
    revalidateAvailability(departmentId.data);
    return { success: true, message: "Department updated successfully." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_UPDATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to update department." };
  }
}

export async function toggleDepartmentAction(id: string): Promise<DepartmentActionState> {
  const auth = await guard("department:manage", "DEPARTMENT_TOGGLED", id);
  if (!auth) return DENIED;

  const departmentId = uuidSchema.safeParse(id);
  if (!departmentId.success) return { success: false, message: "Invalid department." };

  try {
    const dept = await db.department.findUnique({
      where: { id: departmentId.data },
      select: { id: true, isActive: true },
    });
    if (!dept) return { success: false, message: "Department not found." };

    await db.department.update({
      where: { id: dept.id },
      data: { isActive: !dept.isActive },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_TOGGLED",
      result: "SUCCESS",
      targetType: "department",
      targetId: dept.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { activated: !dept.isActive },
    });

    revalidatePath("/departments");
    revalidatePath("/");
    return {
      success: true,
      message: dept.isActive ? "Department deactivated." : "Department activated.",
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_TOGGLE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to toggle department status." };
  }
}

/** Staff report office open/closed and whether the head of office is in. */
export async function setDepartmentStatusAction(
  departmentId: string,
  officeOpen: boolean,
  headInOffice: boolean
): Promise<DepartmentActionState> {
  const auth = await guard("department:status", "DEPARTMENT_STATUS_UPDATED", departmentId);
  if (!auth) return { success: false, message: "You are not authorized to update office status." };

  const parsed = departmentStatusSchema.safeParse({ departmentId, officeOpen, headInOffice });
  if (!parsed.success) return { success: false, message: "Invalid office status." };

  try {
    const dept = await db.department.findUnique({
      where: { id: parsed.data.departmentId },
      select: { id: true, name: true },
    });
    if (!dept) return { success: false, message: "Department not found." };

    if (auth.user.role !== "ADMIN") {
      const profile = await db.user.findUnique({
        where: { id: auth.user.userId },
        select: { departmentId: true },
      });
      if (profile?.departmentId !== dept.id) {
        return { success: false, message: "You can only update your own office." };
      }
    }

    await db.department.update({
      where: { id: dept.id },
      data: {
        officeOpen: parsed.data.officeOpen,
        headInOffice: parsed.data.headInOffice,
        statusUpdatedAt: new Date(),
        statusUpdatedBy: auth.user.name,
      },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_STATUS_UPDATED",
      result: "SUCCESS",
      targetType: "department",
      targetId: dept.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { officeOpen: parsed.data.officeOpen, headInOffice: parsed.data.headInOffice },
    });

    revalidatePortals();
    revalidatePath("/departments");
    revalidatePath("/office/[id]", "page");
    revalidatePath("/availability");
    revalidatePath("/");
    revalidatePath("/admin/departments");
    revalidatePath(`/admin/departments/${dept.id}/edit`);
    return {
      success: true,
      message: parsed.data.officeOpen
        ? parsed.data.headInOffice
          ? "Office is open and the head is in."
          : "Office is open; head of office marked out."
        : "Office marked closed.",
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_STATUS_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to update office status." };
  }
}

async function ownsDepartment(user: SessionUser, departmentId: string): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  const profile = await db.user.findUnique({
    where: { id: user.userId },
    select: { departmentId: true },
  });
  return profile?.departmentId === departmentId;
}

function revalidateAvailability(departmentId: string): void {
  revalidatePath("/availability");
  revalidatePath("/office/[id]", "page");
  revalidatePath("/admin/departments");
  revalidatePath(`/admin/departments/${departmentId}/edit`);
  revalidatePortals();
}

export async function setWeeklyClosedAction(
  _prev: DepartmentActionState,
  formData: FormData
): Promise<DepartmentActionState> {
  const auth = await guard("department:availability", "DEPARTMENT_SCHEDULE_UPDATED");
  if (!auth) return { success: false, message: "You are not authorized to update office availability." };

  const parsed = weeklyClosedSchema.safeParse({
    departmentId: formString(formData, "departmentId"),
    weekdays: formData.getAll("weekdays").map((value) => Number(value)),
  });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Invalid weekdays." };
  }
  if (!(await ownsDepartment(auth.user, parsed.data.departmentId))) {
    return { success: false, message: "You can only update your own office." };
  }

  try {
    await db.department.update({
      where: { id: parsed.data.departmentId },
      data: { closedWeekdays: parsed.data.weekdays },
    });
    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_SCHEDULE_UPDATED",
      result: "SUCCESS",
      targetType: "department",
      targetId: parsed.data.departmentId,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { closedWeekdays: parsed.data.weekdays },
    });
    revalidateAvailability(parsed.data.departmentId);
    return { success: true, message: "Weekly schedule saved." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_SCHEDULE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to save the weekly schedule." };
  }
}

export async function createClosureAction(
  _prev: DepartmentActionState,
  formData: FormData
): Promise<DepartmentActionState> {
  const auth = await guard("department:availability", "DEPARTMENT_CLOSURE_CREATED");
  if (!auth) return { success: false, message: "You are not authorized to update office availability." };

  const parsed = closureSchema.safeParse({
    departmentId: formString(formData, "departmentId"),
    startDate: formString(formData, "startDate"),
    endDate: formString(formData, "endDate"),
    type: formString(formData, "type"),
    scope: formString(formData, "scope"),
    allDay: formData.get("allDay") === "on",
    startTime: formString(formData, "startTime"),
    endTime: formString(formData, "endTime"),
  });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check the closure fields.",
    };
  }
  if (!(await ownsDepartment(auth.user, parsed.data.departmentId))) {
    return { success: false, message: "You can only update your own office." };
  }

  try {
    const department = await db.department.findUnique({
      where: { id: parsed.data.departmentId },
      select: { id: true },
    });
    if (!department) return { success: false, message: "Department not found." };

    await db.departmentClosure.create({
      data: {
        departmentId: parsed.data.departmentId,
        startDate: new Date(`${parsed.data.startDate}T00:00:00.000Z`),
        endDate: new Date(`${parsed.data.endDate}T00:00:00.000Z`),
        type: parsed.data.type,
        scope: parsed.data.scope,
        allDay: parsed.data.allDay,
        startMinute: parsed.data.startMinute,
        endMinute: parsed.data.endMinute,
        createdById: auth.user.userId,
      },
    });
    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_CLOSURE_CREATED",
      result: "SUCCESS",
      targetType: "department",
      targetId: parsed.data.departmentId,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: {
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        type: parsed.data.type,
        scope: parsed.data.scope,
        allDay: parsed.data.allDay,
      },
    });
    revalidateAvailability(parsed.data.departmentId);
    return { success: true, message: "Availability entry added." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_CLOSURE_CREATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to add the availability entry." };
  }
}

export async function deleteClosureAction(closureId: string): Promise<DepartmentActionState> {
  const auth = await guard("department:availability", "DEPARTMENT_CLOSURE_DELETED", closureId);
  if (!auth) return { success: false, message: "You are not authorized to update office availability." };

  const parsed = uuidSchema.safeParse(closureId);
  if (!parsed.success) return { success: false, message: "Invalid entry." };

  try {
    const closure = await db.departmentClosure.findUnique({
      where: { id: parsed.data },
      select: { id: true, departmentId: true },
    });
    if (!closure) return { success: false, message: "Entry not found." };
    if (!(await ownsDepartment(auth.user, closure.departmentId))) {
      return { success: false, message: "You can only update your own office." };
    }

    await db.departmentClosure.delete({ where: { id: closure.id } });
    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_CLOSURE_DELETED",
      result: "SUCCESS",
      targetType: "department",
      targetId: closure.departmentId,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
    });
    revalidateAvailability(closure.departmentId);
    return { success: true, message: "Availability entry removed." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_CLOSURE_DELETE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to remove the availability entry." };
  }
}

export async function deleteDepartmentAction(id: string): Promise<DepartmentActionState> {
  const auth = await guard("department:manage", "DEPARTMENT_DELETED", id);
  if (!auth) return DENIED;

  const departmentId = uuidSchema.safeParse(id);
  if (!departmentId.success) return { success: false, message: "Invalid department." };

  try {
    const visitCount = await db.visit.count({ where: { departmentId: departmentId.data } });
    if (visitCount > 0) {
      return {
        success: false,
        message: `Cannot delete — this department is used by ${visitCount} visit(s). Deactivate it instead.`,
      };
    }

    const stopCount = await db.visitStop.count({ where: { departmentId: departmentId.data } });
    if (stopCount > 0) {
      return {
        success: false,
        message: `Cannot delete — this department is used by ${stopCount} visit stop(s). Deactivate it instead.`,
      };
    }

    await db.department.delete({ where: { id: departmentId.data } });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "DEPARTMENT_DELETED",
      result: "SUCCESS",
      targetType: "department",
      targetId: departmentId.data,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
    });

    revalidatePath("/departments");
    revalidatePath("/");
    return { success: true, message: "Department deleted." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "DEPARTMENT_DELETE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to delete department." };
  }
}

export async function updateCampusClosingAction(
  _prev: DepartmentActionState,
  formData: FormData
): Promise<DepartmentActionState> {
  const auth = await guard("department:manage", "CAMPUS_CLOSING_UPDATED");
  if (!auth) return DENIED;

  const parsed = campusClosingSchema.safeParse({ closingTime: formString(formData, "closingTime") });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Enter a closing time." };
  }

  const closingMinute = parseClosingTime(parsed.data.closingTime);
  if (closingMinute === null) {
    return { success: false, message: "Enter a valid closing time." };
  }

  try {
    await db.setting.upsert({
      where: { key: CAMPUS_CLOSING_KEY },
      update: { value: String(closingMinute) },
      create: { key: CAMPUS_CLOSING_KEY, value: String(closingMinute) },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "CAMPUS_CLOSING_UPDATED",
      result: "SUCCESS",
      targetType: "setting",
      targetId: CAMPUS_CLOSING_KEY,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { closingTime: formatClosingTime(closingMinute) },
    });

    revalidatePortals();
    revalidatePath("/admin/departments");
    return {
      success: true,
      message: `Campus closing time set to ${formatClosingTime(closingMinute)}.`,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "CAMPUS_CLOSING_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to update the campus closing time." };
  }
}
