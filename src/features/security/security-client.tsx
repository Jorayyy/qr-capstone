"use client";

import {
  useEffect,
  useRef,
  useState,
  useActionState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ChevronDown, Plus, Search, X } from "lucide-react";
import type { AdminUserState } from "@/lib/actions/admin";
import { Avatar, Badge, buttonClass, EmptyState } from "@/components/ui";

type RowActionFn = (prev: AdminUserState, formData: FormData) => Promise<AdminUserState>;

const SELECT_CLASS =
  "rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs focus:border-[var(--brand)] focus:outline-none disabled:opacity-50";
const SMALL_BUTTON =
  "rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-50";
const DANGER_BUTTON =
  "rounded-md border border-[var(--danger)]/20 bg-[var(--surface)] px-2 py-1.5 text-xs font-semibold text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)] disabled:opacity-50";

/** Small form button that runs a state-returning admin server action. */
export function RowAction({
  action,
  fields,
  children,
  variant = "secondary",
  confirmText,
  inline = false,
  menuItem = false,
}: {
  action: RowActionFn;
  fields: Record<string, string>;
  children: ReactNode;
  variant?: "secondary" | "danger";
  confirmText?: string;
  inline?: boolean;
  menuItem?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [dismissed, setDismissed] = useState(false);

  const visible = Boolean((state?.error || state?.success || state?.tempPassword) && !dismissed);

  return (
    <div className={menuItem ? "block" : inline ? "inline-block" : "block"}>
      <form
        action={formAction}
        onSubmit={(e: FormEvent) => {
          if (confirmText && !window.confirm(confirmText)) {
            e.preventDefault();
            return;
          }
        }}
      >
        {Object.entries(fields).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <button
          type="submit"
          disabled={pending}
          className={
            menuItem
              ? `flex w-full items-center justify-start rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors disabled:opacity-50 ${
                  variant === "danger"
                    ? "text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                }`
              : variant === "danger"
                ? DANGER_BUTTON
                : SMALL_BUTTON
          }
        >
          {pending ? "Working…" : children}
        </button>
      </form>
      {visible && (
        <div className="m-1 rounded-md border border-[var(--border)] bg-[var(--surface-muted)] p-2.5 text-xs">
          {state?.error && <p className="font-medium text-[var(--danger)]">{state.error}</p>}
          {state?.success && <p className="font-medium text-[var(--success)]">{state.success}</p>}
          {state?.tempPassword && (
            <div className="mt-2">
              <p className="font-semibold text-[var(--foreground)]">
                One-time password — copy now:
              </p>
              <code className="mt-1 block break-all rounded bg-[var(--surface)] px-2 py-1 font-mono text-[13px] text-[var(--foreground)]">
                {state.tempPassword}
              </code>
            </div>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="mt-2 text-[var(--muted)] underline hover:text-[var(--foreground)]"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

/** Row overflow menu rendered fixed so the table's scroll container cannot clip it. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function close() {
      setOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (!(event.target as HTMLElement).closest("[data-row-menu]")) close();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({
      top: Math.min(rect.bottom + 4, window.innerHeight - 240),
      left: Math.max(8, Math.min(rect.right - 192, window.innerWidth - 200)),
    });
    setOpen(true);
  }

  return (
    <div className="inline-block" data-row-menu>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${SMALL_BUTTON} inline-flex items-center gap-1`}
      >
        More
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && pos && (
        <div
          role="menu"
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 w-48 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-pop)]"
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Per-row role selector (ADMIN only, never on your own account). */
export function RoleSelect({
  action,
  userId,
  currentRole,
  roles,
  disabled,
}: {
  action: RowActionFn;
  userId: string;
  currentRole: string;
  roles: readonly string[];
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="role"
        defaultValue={currentRole}
        disabled={disabled || pending}
        className={SELECT_CLASS}
      >
        {roles.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </select>
      <button type="submit" disabled={disabled || pending} className={SMALL_BUTTON}>
        {pending ? "…" : "Set"}
      </button>
      {state?.error && <span className="text-xs text-[var(--danger)]">{state.error}</span>}
      {state?.success && <span className="text-xs text-[var(--success)]">{state.success}</span>}
    </form>
  );
}

/** Per-row office selector for staff/reception accounts. */
export function DepartmentSelect({
  action,
  userId,
  currentDepartmentId,
  departments,
}: {
  action: RowActionFn;
  userId: string;
  currentDepartmentId: string | null;
  departments: readonly { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="userId" value={userId} />
      <select
        name="departmentId"
        defaultValue={currentDepartmentId ?? ""}
        disabled={pending}
        className={`${SELECT_CLASS} max-w-44`}
      >
        <option value="">No office</option>
        {departments.map((department) => (
          <option key={department.id} value={department.id}>
            {department.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={SMALL_BUTTON}>
        {pending ? "…" : "Set"}
      </button>
      {state?.error && <span className="text-xs text-[var(--danger)]">{state.error}</span>}
      {state?.success && <span className="text-xs text-[var(--success)]">{state.success}</span>}
    </form>
  );
}

/** Admin create-user form with one-time password display. */
export function CreateUserForm({
  action,
  roles,
  departments,
}: {
  action: RowActionFn;
  roles: readonly string[];
  departments: readonly { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">Create staff account</h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Add a login for staff, guards, or receptionists.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className={buttonClass(open ? "secondary" : "primary", "min-h-9 px-3 py-1.5 text-xs")}
        >
          {open ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {open ? "Close" : "Add user"}
        </button>
      </div>

      {open && (
        <form action={formAction} className="space-y-4 border-t border-[var(--border)] p-5">
          {state?.error && !dismissed && (
            <div className="rounded-lg border border-[var(--danger)]/20 bg-[var(--danger-soft)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
              {state.error}
            </div>
          )}
          {state?.success && !dismissed && (
            <div className="rounded-lg border border-[var(--success)]/20 bg-[var(--success-soft)] px-3 py-2 text-xs text-[var(--success)]">
              <p className="font-medium">{state.success}</p>
              {state.tempPassword && (
                <code className="mt-1 block break-all rounded-md bg-[var(--surface)] px-2 py-1 font-mono text-[13px]">
                  {state.tempPassword}
                </code>
              )}
              <button type="button" onClick={() => setDismissed(true)} className="mt-1 underline">
                Dismiss
              </button>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="label">Email</span>
              <input
                name="email"
                type="email"
                required
                placeholder="email@university.edu"
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">Full name</span>
              <input
                name="name"
                type="text"
                required
                maxLength={120}
                placeholder="Full name"
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">Role</span>
              <select name="role" defaultValue="STAFF" className="field">
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Office</span>
              <select name="departmentId" defaultValue="" className="field">
                <option value="">No office</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="label">Initial password</span>
            <input
              name="password"
              type="text"
              maxLength={128}
              placeholder="Leave blank to auto-generate"
              className="field"
            />
          </label>
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {pending ? "Creating…" : "Create account"}
          </button>
        </form>
      )}
    </div>
  );
}

export type UserRow = {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  failedLogins: number;
  locked: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
  departmentId: string | null;
};

export type UserTableActions = {
  setUserRoleAction: RowActionFn;
  setUserDepartmentAction: RowActionFn;
  adminResetPasswordAction: RowActionFn;
  adminResetMfaAction: RowActionFn;
  revokeUserSessionsAction: RowActionFn;
  setUserActiveAction: RowActionFn;
  unlockUserAction: RowActionFn;
};

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "disabled", label: "Disabled" },
  { value: "locked", label: "Locked" },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]["value"];

/** Accounts table with search, status filter and grouped row actions. */
export function UsersTable({
  users,
  departments,
  actorId,
  actions,
  roles,
}: {
  users: UserRow[];
  departments: readonly { id: string; name: string }[];
  actorId: string;
  actions: UserTableActions;
  roles: readonly string[];
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  const needle = query.trim().toLowerCase();
  const filtered = users.filter((user) => {
    const matchesQuery =
      !needle ||
      user.name.toLowerCase().includes(needle) ||
      user.email.toLowerCase().includes(needle);
    const matchesStatus =
      status === "all"
        ? true
        : status === "active"
          ? user.isActive
          : status === "disabled"
            ? !user.isActive
            : user.locked;
    return matchesQuery && matchesStatus;
  });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or email"
            aria-label="Search accounts"
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 text-sm focus:border-[var(--brand)] focus:outline-none"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as StatusFilter)}
          aria-label="Filter by status"
          className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm focus:border-[var(--brand)] focus:outline-none"
        >
          {STATUS_FILTERS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="ml-auto text-xs text-[var(--muted)]">
          {filtered.length} of {users.length} accounts
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching accounts" hint="Try another search or status filter." />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[980px]">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Office</th>
                <th>Status</th>
                <th>MFA</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const isSelf = u.id === actorId;
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} />
                        <div className="min-w-0">
                          <p className="font-medium">
                            {u.name}
                            {isSelf ? " (you)" : ""}
                          </p>
                          <p className="text-xs text-[var(--muted)]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <RoleSelect
                        action={actions.setUserRoleAction}
                        userId={u.id}
                        currentRole={u.role}
                        roles={roles}
                        disabled={isSelf}
                      />
                    </td>
                    <td>
                      <DepartmentSelect
                        action={actions.setUserDepartmentAction}
                        userId={u.id}
                        currentDepartmentId={u.departmentId}
                        departments={departments}
                      />
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={u.isActive ? "green" : "red"}>
                          {u.isActive ? "Active" : "Disabled"}
                        </Badge>
                        {u.locked && <Badge tone="amber">Locked</Badge>}
                        {u.failedLogins > 0 && !u.locked && (
                          <Badge tone="amber">{u.failedLogins} fails</Badge>
                        )}
                        {u.mustChangePassword && <Badge tone="brand">Pwd reset</Badge>}
                      </div>
                    </td>
                    <td>
                      <Badge tone={u.mfaEnabled ? "green" : "gray"}>
                        {u.mfaEnabled ? "On" : "Off"}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {u.locked && (
                          <RowAction
                            action={actions.unlockUserAction}
                            fields={{ userId: u.id }}
                          >
                            Unlock
                          </RowAction>
                        )}
                        {!isSelf && (
                          <RowAction
                            action={actions.setUserActiveAction}
                            fields={{ userId: u.id, active: u.isActive ? "false" : "true" }}
                            variant={u.isActive ? "danger" : "secondary"}
                            confirmText={
                              u.isActive
                                ? `Deactivate ${u.email}?`
                                : `Activate ${u.email}?`
                            }
                          >
                            {u.isActive ? "Deactivate" : "Activate"}
                          </RowAction>
                        )}
                        <RowMenu label={`More actions for ${u.email}`}>
                          <RowAction
                            action={actions.adminResetPasswordAction}
                            fields={{ userId: u.id }}
                            confirmText={`Reset password for ${u.email}?`}
                            menuItem
                          >
                            Reset password
                          </RowAction>
                          {u.mfaEnabled && (
                            <RowAction
                              action={actions.adminResetMfaAction}
                              fields={{ userId: u.id }}
                              variant="danger"
                              confirmText={`Reset MFA for ${u.email}?`}
                              menuItem
                            >
                              Reset MFA
                            </RowAction>
                          )}
                          {!isSelf && (
                            <RowAction
                              action={actions.revokeUserSessionsAction}
                              fields={{ userId: u.id }}
                              confirmText={`Sign out ${u.email} everywhere?`}
                              menuItem
                            >
                              Sign out everywhere
                            </RowAction>
                          )}
                        </RowMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export type AuditEntry = {
  id: string;
  time: string;
  action: string;
  actionLabel: string;
  result: string;
  actor: string | null;
  target: string | null;
  ip: string | null;
  meta: string | null;
};

/** Audit rows with expandable details for target and metadata. */
export function AuditTable({ entries }: { entries: AuditEntry[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="overflow-x-auto">
      <table className="data-table min-w-[920px]">
        <thead>
          <tr>
            <th>Time</th>
            <th>Action</th>
            <th>Result</th>
            <th>Actor</th>
            <th>Target</th>
            <th>IP</th>
            <th className="text-right">Details</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const open = expandedId === entry.id;
            return [
              <tr key={entry.id}>
                <td className="whitespace-nowrap text-xs">{entry.time}</td>
                <td>
                  <p className="text-sm font-medium">{entry.actionLabel}</p>
                  <p className="font-mono text-[11px] text-[var(--muted)]">{entry.action}</p>
                </td>
                <td>
                  <Badge
                    tone={
                      entry.result === "SUCCESS"
                        ? "green"
                        : entry.result === "DENIED"
                          ? "amber"
                          : "red"
                    }
                  >
                    {entry.result}
                  </Badge>
                </td>
                <td className="text-xs">{entry.actor ?? "—"}</td>
                <td className="font-mono text-xs">{entry.target ?? "—"}</td>
                <td className="font-mono text-xs">{entry.ip ?? "—"}</td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : entry.id)}
                    aria-expanded={open}
                    aria-label={open ? "Hide audit details" : "Show audit details"}
                    className={`${SMALL_BUTTON} inline-flex items-center gap-1`}
                  >
                    {open ? "Hide" : "Details"}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                    />
                  </button>
                </td>
              </tr>,
              open ? (
                <tr key={`${entry.id}-details`} className="bg-[var(--surface-muted)]">
                  <td colSpan={7}>
                    <dl className="grid gap-4 py-1 text-xs sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <dt className="text-[var(--muted)]">Timestamp</dt>
                        <dd className="mt-0.5 font-medium">{entry.time}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">Target</dt>
                        <dd className="mt-0.5 break-all font-mono">{entry.target ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">IP address</dt>
                        <dd className="mt-0.5 font-mono">{entry.ip ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--muted)]">Actor</dt>
                        <dd className="mt-0.5 break-all">{entry.actor ?? "—"}</dd>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-4">
                        <dt className="text-[var(--muted)]">Metadata</dt>
                        <dd>
                          {entry.meta ? (
                            <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-[12px] leading-relaxed">
                              {entry.meta}
                            </pre>
                          ) : (
                            <span className="mt-0.5 block text-[var(--muted)]">None</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </td>
                </tr>
              ) : null,
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
