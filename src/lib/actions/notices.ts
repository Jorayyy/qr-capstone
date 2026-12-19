"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getRequestContext, getSession, type SessionUser } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import { can } from "@/lib/rbac";
import { formString, noticeSchema, uuidSchema } from "@/lib/validation";
import { revalidatePortals } from "@/lib/revalidate";

export type NoticeActionState = {
  success: boolean;
  message: string;
};

const DENIED: NoticeActionState = {
  success: false,
  message: "You are not authorized to manage campus notices.",
};

async function guard(
  action: string,
  targetId?: string
): Promise<{ user: SessionUser; ctx: Awaited<ReturnType<typeof getRequestContext>> } | null> {
  const ctx = await getRequestContext();
  const user = await getSession();
  if (!user || !can(user.role, "notice:manage")) {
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
      meta: { permission: "notice:manage", role: user?.role ?? "anonymous" },
    });
    return null;
  }
  return { user, ctx };
}

function revalidateNotices() {
  revalidatePath("/admin/notices");
  revalidatePath("/");
  revalidatePortals();
}

export async function createNoticeAction(
  _prev: NoticeActionState,
  formData: FormData
): Promise<NoticeActionState> {
  const auth = await guard("NOTICE_CREATED");
  if (!auth) return DENIED;

  const parsed = noticeSchema.safeParse({ text: formString(formData, "text") });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Enter a notice." };
  }

  try {
    const notice = await db.campusNotice.create({ data: { text: parsed.data.text } });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "NOTICE_CREATED",
      result: "SUCCESS",
      targetType: "notice",
      targetId: notice.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { text: notice.text },
    });

    revalidateNotices();
    return { success: true, message: "Notice added." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "NOTICE_CREATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to add notice." };
  }
}

export async function updateNoticeAction(
  id: string,
  _prev: NoticeActionState,
  formData: FormData
): Promise<NoticeActionState> {
  const auth = await guard("NOTICE_UPDATED", id);
  if (!auth) return DENIED;

  const noticeId = uuidSchema.safeParse(id);
  if (!noticeId.success) return { success: false, message: "Invalid notice." };

  const parsed = noticeSchema.safeParse({ text: formString(formData, "text") });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message ?? "Enter a notice." };
  }

  try {
    const target = await db.campusNotice.findUnique({ where: { id: noticeId.data } });
    if (!target) return { success: false, message: "Notice not found." };

    await db.campusNotice.update({
      where: { id: noticeId.data },
      data: { text: parsed.data.text },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "NOTICE_UPDATED",
      result: "SUCCESS",
      targetType: "notice",
      targetId: noticeId.data,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { text: parsed.data.text },
    });

    revalidateNotices();
    return { success: true, message: "Notice saved." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "NOTICE_UPDATE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to save notice." };
  }
}

export async function toggleNoticeAction(id: string): Promise<NoticeActionState> {
  const auth = await guard("NOTICE_TOGGLED", id);
  if (!auth) return DENIED;

  const noticeId = uuidSchema.safeParse(id);
  if (!noticeId.success) return { success: false, message: "Invalid notice." };

  try {
    const notice = await db.campusNotice.findUnique({
      where: { id: noticeId.data },
      select: { id: true, isActive: true },
    });
    if (!notice) return { success: false, message: "Notice not found." };

    await db.campusNotice.update({
      where: { id: notice.id },
      data: { isActive: !notice.isActive },
    });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "NOTICE_TOGGLED",
      result: "SUCCESS",
      targetType: "notice",
      targetId: notice.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { active: !notice.isActive },
    });

    revalidateNotices();
    return {
      success: true,
      message: notice.isActive ? "Notice hidden." : "Notice shown.",
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "NOTICE_TOGGLE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to update notice." };
  }
}

export async function deleteNoticeAction(id: string): Promise<NoticeActionState> {
  const auth = await guard("NOTICE_DELETED", id);
  if (!auth) return DENIED;

  const noticeId = uuidSchema.safeParse(id);
  if (!noticeId.success) return { success: false, message: "Invalid notice." };

  try {
    const target = await db.campusNotice.findUnique({
      where: { id: noticeId.data },
      select: { id: true, text: true },
    });
    if (!target) return { success: false, message: "Notice not found." };

    await db.campusNotice.delete({ where: { id: target.id } });

    await recordAudit({
      actorId: auth.user.userId,
      actorEmail: auth.user.email,
      action: "NOTICE_DELETED",
      result: "SUCCESS",
      targetType: "notice",
      targetId: target.id,
      ip: auth.ctx.ip,
      userAgent: auth.ctx.userAgent,
      requestId: auth.ctx.requestId,
      meta: { text: target.text },
    });

    revalidateNotices();
    return { success: true, message: "Notice removed." };
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "NOTICE_DELETE_ERROR",
        requestId: auth.ctx.requestId,
        error: error instanceof Error ? error.message : String(error),
      })
    );
    return { success: false, message: "Failed to delete notice." };
  }
}
