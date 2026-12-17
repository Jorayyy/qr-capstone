import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { PH_TZ } from "@/lib/ph-time";
import {
  adminResetMfaAction,
  adminResetPasswordAction,
  createUserAction,
  revokeSessionAction,
  revokeUserSessionsAction,
  setUserActiveAction,
  setUserDepartmentAction,
  setUserRoleAction,
  unlockUserAction,
} from "@/lib/actions/admin";
import { USER_ROLES } from "@/lib/validation";
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import {
  AuditTable,
  CreateUserForm,
  RowAction,
  UsersTable,
  type AuditEntry,
  type UserRow,
} from "./security-client";

const TABS = [
  { key: "users", label: "Users", permission: "users:manage" as Permission },
  { key: "sessions", label: "Sessions", permission: "sessions:manage" as Permission },
  { key: "audit", label: "Audit log", permission: "audit:read" as Permission },
];

const AUDIT_PAGE_SIZE = 50;

function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

function formatDateTime(date: Date): string {
  return date.toLocaleString("en-PH", {
    timeZone: PH_TZ,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function humanizeAction(action: string): string {
  const words = action.toLowerCase().split("_").filter(Boolean);
  if (words.length === 0) return action;
  return words.map((word, index) => (index === 0 ? word[0].toUpperCase() + word.slice(1) : word)).join(" ");
}

function formatMeta(meta: unknown): string | null {
  if (meta == null) return null;
  try {
    return JSON.stringify(meta, null, 2);
  } catch {
    return String(meta);
  }
}

function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Browser";
  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /Android/.test(userAgent)
      ? "Android"
      : /iPhone|iPad|iPod/.test(userAgent)
        ? "iOS"
        : /Mac OS X|Macintosh/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}

export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; action?: string }>;
}) {
  const session = await requireSession();
  const { tab: rawTab, page: rawPage, action: rawAction } = await searchParams;

  const allowed = TABS.filter((t) => can(session.role, t.permission));
  if (allowed.length === 0) redirect("/admin/dashboard");

  const tab = allowed.some((t) => t.key === rawTab) ? rawTab! : allowed[0].key;
  const now = new Date();

  const [usersCount, sessionsCount, auditCount] = await Promise.all([
    allowed.some((t) => t.key === "users") ? db.user.count() : Promise.resolve(null),
    allowed.some((t) => t.key === "sessions")
      ? db.session.count({
          where: { revokedAt: null, absoluteExpiresAt: { gt: now } },
        })
      : Promise.resolve(null),
    allowed.some((t) => t.key === "audit") ? db.auditLog.count() : Promise.resolve(null),
  ]);

  const counts: Record<string, number | null> = {
    users: usersCount,
    sessions: sessionsCount,
    audit: auditCount,
  };

  return (
    <div>
      <PageHeader title="Security" subtitle="Users, sessions and audit trail" />

      <div className="mb-5 flex w-full gap-1 overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-1 sm:w-fit">
        {allowed.map((t) => {
          const active = t.key === tab;
          const count = counts[t.key];
          return (
            <Link
              key={t.key}
              href={`/admin/security?tab=${t.key}`}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "inline-flex shrink-0 items-center gap-2 rounded-md bg-[var(--surface)] px-3.5 py-2 text-sm font-semibold text-[var(--brand)] shadow-xs ring-1 ring-black/5"
                  : "inline-flex shrink-0 items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface)]/60 hover:text-[var(--foreground)]"
              }
            >
              {t.label}
              {count != null && (
                <span
                  className={
                    active
                      ? "rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--brand)]"
                      : "rounded bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--muted)] ring-1 ring-black/5"
                  }
                >
                  {count.toLocaleString("en-PH")}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {tab === "users" && <UsersSection actorId={session.userId} />}
      {tab === "sessions" && <SessionsSection actorId={session.userId} />}
      {tab === "audit" && <AuditSection page={rawPage} actionFilter={rawAction} />}
    </div>
  );
}

async function UsersSection({ actorId }: { actorId: string }) {
  const [users, departments] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        failedLogins: true,
        lockedUntil: true,
        mfaEnabled: true,
        mustChangePassword: true,
        departmentId: true,
      },
    }),
    db.department.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const now = new Date();
  const rows: UserRow[] = users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    isActive: u.isActive,
    failedLogins: u.failedLogins,
    locked: Boolean(u.lockedUntil && u.lockedUntil > now),
    mfaEnabled: u.mfaEnabled,
    mustChangePassword: u.mustChangePassword,
    departmentId: u.departmentId,
  }));

  return (
    <div className="space-y-5">
      <CreateUserForm
        action={createUserAction}
        roles={USER_ROLES}
        departments={departments}
      />

      <Card>
        <CardHeader title="Accounts" subtitle={`${users.length} total`} />
        <UsersTable
          users={rows}
          departments={departments}
          actorId={actorId}
          roles={USER_ROLES}
          actions={{
            setUserRoleAction,
            setUserDepartmentAction,
            adminResetPasswordAction,
            adminResetMfaAction,
            revokeUserSessionsAction,
            setUserActiveAction,
            unlockUserAction,
          }}
        />
      </Card>
    </div>
  );
}

async function SessionsSection({ actorId }: { actorId: string }) {
  const now = new Date();
  const sessions = await db.session.findMany({
    where: { revokedAt: null, absoluteExpiresAt: { gt: now } },
    orderBy: { lastSeenAt: "desc" },
    take: 100,
    select: {
      id: true,
      userId: true,
      createdAt: true,
      lastSeenAt: true,
      ip: true,
      userAgent: true,
      mfaPending: true,
      user: { select: { email: true, name: true } },
    },
  });

  return (
    <Card>
      <CardHeader
        title="Active sessions"
        subtitle={`${sessions.length} shown (most recent 100)`}
      />
      {sessions.length === 0 ? (
        <EmptyState title="No active sessions" />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[760px]">
            <thead>
              <tr>
                <th>User</th>
                <th>Device</th>
                <th>IP</th>
                <th>Last seen</th>
                <th>State</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={s.user.name} />
                      <div className="min-w-0">
                        <p className="font-medium">{s.user.name}</p>
                        <p className="text-xs text-[var(--muted)]">{s.user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <p className="text-sm" title={s.userAgent ?? undefined}>
                      {deviceLabel(s.userAgent)}
                    </p>
                  </td>
                  <td className="font-mono text-xs">{s.ip ?? "—"}</td>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(s.lastSeenAt)}</td>
                  <td>
                    {s.mfaPending ? (
                      <Badge tone="amber">MFA pending</Badge>
                    ) : (
                      <Badge tone="green">Active</Badge>
                    )}
                  </td>
                  <td className="text-right">
                    {s.userId === actorId ? (
                      <span className="text-xs text-[var(--muted)]">Your session</span>
                    ) : (
                      <RowAction
                        action={revokeSessionAction}
                        fields={{ userId: s.id }}
                        variant="danger"
                        confirmText={`Revoke this session for ${s.user.email}?`}
                        inline
                      >
                        Revoke
                      </RowAction>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

async function AuditSection({
  page,
  actionFilter,
}: {
  page?: string;
  actionFilter?: string;
}) {
  const pageNum = Math.max(parseInt(page ?? "1", 10) || 1, 1);
  const filter = actionFilter && /^[A-Z0-9_]{1,64}$/.test(actionFilter) ? actionFilter : undefined;

  const where = filter ? { action: filter } : undefined;

  const [entries, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (pageNum - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: {
        id: true,
        createdAt: true,
        actorEmail: true,
        action: true,
        targetType: true,
        targetId: true,
        result: true,
        ip: true,
        meta: true,
      },
    }),
    db.auditLog.count({ where }),
  ]);

  const totalPages = Math.max(Math.ceil(total / AUDIT_PAGE_SIZE), 1);
  const knownActions = await db.auditLog.findMany({
    distinct: ["action"],
    orderBy: { action: "asc" },
    select: { action: true },
  });

  const rows: AuditEntry[] = entries.map((e) => ({
    id: e.id,
    time: formatDateTime(e.createdAt),
    action: e.action,
    actionLabel: humanizeAction(e.action),
    result: e.result,
    actor: e.actorEmail,
    target: e.targetType
      ? `${e.targetType}:${e.targetId ? shortId(e.targetId) : "—"}`
      : null,
    ip: e.ip,
    meta: formatMeta(e.meta),
  }));

  return (
    <Card>
      <CardHeader
        title="Audit log"
        subtitle={`${total.toLocaleString("en-PH")} entries${filter ? ` filtered by ${filter}` : ""}`}
        action={
          <form method="GET" className="flex items-center gap-2">
            <input type="hidden" name="tab" value="audit" />
            <select
              name="action"
              defaultValue={filter ?? ""}
              aria-label="Filter by action"
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs focus:border-[var(--brand)] focus:outline-none"
            >
              <option value="">All actions</option>
              {knownActions.map((a) => (
                <option key={a.action} value={a.action}>
                  {a.action}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              Filter
            </button>
          </form>
        }
      />
      {entries.length === 0 ? (
        <EmptyState title="No audit entries" hint="Security-relevant events will appear here." />
      ) : (
        <AuditTable entries={rows} />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3 text-sm">
          <Link
            href={`/admin/security?tab=audit&page=${Math.max(pageNum - 1, 1)}${filter ? `&action=${filter}` : ""}`}
            className={
              pageNum > 1
                ? "inline-flex items-center gap-1 font-medium text-[var(--brand)] hover:underline"
                : "pointer-events-none inline-flex items-center gap-1 text-[var(--muted)] opacity-50"
            }
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Link>
          <span className="text-xs text-[var(--muted)]">
            Page {pageNum} of {totalPages}
          </span>
          <Link
            href={`/admin/security?tab=audit&page=${Math.min(pageNum + 1, totalPages)}${filter ? `&action=${filter}` : ""}`}
            className={
              pageNum < totalPages
                ? "inline-flex items-center gap-1 font-medium text-[var(--brand)] hover:underline"
                : "pointer-events-none inline-flex items-center gap-1 text-[var(--muted)] opacity-50"
            }
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </Card>
  );
}
