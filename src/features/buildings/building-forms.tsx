"use client";

import { useState, useTransition } from "react";
import { Button, Input, Badge, iconActionClass } from "@/components/ui";
import {
  createBuildingAction,
  updateBuildingAction,
  deleteBuildingAction,
  type BuildingActionState,
} from "@/lib/actions/buildings";
import { useActionState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";

const INITIAL: BuildingActionState = { success: false, message: "" };

function Message({ state }: { state: BuildingActionState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.success ? "status" : "alert"}
      className={
        state.success ? "text-xs text-[var(--success)]" : "text-xs text-[var(--danger)]"
      }
    >
      {state.message}
    </p>
  );
}

export function AddBuildingForm() {
  const [state, formAction, pending] = useActionState<BuildingActionState, FormData>(
    createBuildingAction,
    INITIAL
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <label className="label" htmlFor="new-building-name">
          Building name
        </label>
        <Input
          id="new-building-name"
          name="name"
          required
          maxLength={100}
          placeholder="e.g. Tech Building"
        />
      </div>
      <Button type="submit" disabled={pending} className="w-full">
        <Plus className="h-4 w-4" />
        {pending ? "Adding..." : "Add building"}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function BuildingRow({
  id,
  name,
  departmentCount,
}: {
  id: string;
  name: string;
  departmentCount: number;
}) {
  const [editing, setEditing] = useState(false);
  const [renameState, setRenameState] = useState<BuildingActionState>(INITIAL);
  const [renamePending, startRename] = useTransition();
  const [deleteState, setDeleteState] = useState<BuildingActionState>(INITIAL);
  const [deletePending, startDelete] = useTransition();

  function handleRename(formData: FormData) {
    startRename(async () => {
      const result = await updateBuildingAction(id, renameState, formData);
      setRenameState(result);
      if (result.success) setEditing(false);
    });
  }

  function handleDelete() {
    startDelete(async () => {
      setDeleteState(await deleteBuildingAction(id));
    });
  }

  return (
    <li className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-[var(--surface-muted)]/50 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">
          <Building2 className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          {editing ? (
            <form action={handleRename} className="flex flex-wrap items-center gap-2">
              <Input
                name="name"
                required
                maxLength={100}
                defaultValue={name}
                autoFocus
                aria-label="Building name"
                className="min-w-40 flex-1 sm:max-w-xs"
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={renamePending}
                className="min-h-9 px-3 py-1.5 text-xs"
              >
                {renamePending ? "Saving..." : "Save"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={renamePending}
                onClick={() => {
                  setEditing(false);
                  setRenameState(INITIAL);
                }}
                className="min-h-9 px-3 py-1.5 text-xs"
              >
                Cancel
              </Button>
            </form>
          ) : (
            <p className="truncate text-sm font-semibold">{name}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={departmentCount > 0 ? "brand" : "gray"}>
              {departmentCount === 0
                ? "Unassigned"
                : `${departmentCount} department${departmentCount === 1 ? "" : "s"}`}
            </Badge>
            {!editing && <Message state={renameState} />}
          </div>
          {editing && <Message state={renameState} />}
        </div>
      </div>

      <div className="flex items-center gap-1.5 self-end sm:self-auto">
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setRenameState(INITIAL);
              setEditing(true);
            }}
            className={iconActionClass("brand")}
            aria-label={`Rename ${name}`}
            title="Rename building"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={handleDelete}
          disabled={deletePending}
          className={iconActionClass("red")}
          aria-label={`Delete ${name}`}
          title={
            departmentCount > 0
              ? `Delete building — removes it from ${departmentCount} department(s)`
              : "Delete building"
          }
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      {deleteState.message && (
        <div className="w-full sm:basis-full">
          <Message state={deleteState} />
        </div>
      )}
    </li>
  );
}
