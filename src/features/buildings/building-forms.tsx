"use client";

import { useActionState } from "react";
import { Button, Input, iconActionClass } from "@/components/ui";
import {
  createBuildingAction,
  updateBuildingAction,
  deleteBuildingAction,
  type BuildingActionState,
} from "@/lib/actions/buildings";
import { Trash2 } from "lucide-react";

const INITIAL: BuildingActionState = { success: false, message: "" };

function Message({ state }: { state: BuildingActionState }) {
  if (!state.message) return null;
  return (
    <p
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
    <form action={formAction} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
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
        <Button type="submit" disabled={pending}>
          {pending ? "Adding..." : "Add building"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function RenameBuildingForm({ id, name }: { id: string; name: string }) {
  const rename = updateBuildingAction.bind(null, id);
  const [state, formAction, pending] = useActionState<BuildingActionState, FormData>(
    rename,
    INITIAL
  );

  return (
    <form action={formAction} className="space-y-1">
      <div className="flex max-w-md items-center gap-2">
        <Input name="name" required maxLength={100} defaultValue={name} />
        <Button type="submit" variant="secondary" disabled={pending} className="shrink-0">
          {pending ? "Saving..." : "Save"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function DeleteBuildingForm({ id, departmentCount }: { id: string; departmentCount: number }) {
  const [state, formAction, pending] = useActionState<BuildingActionState, FormData>(
    () => deleteBuildingAction(id),
    INITIAL
  );

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <span
        className="inline-flex"
        title={
          departmentCount > 0
            ? `Delete building — removes it from ${departmentCount} department(s)`
            : "Delete building"
        }
      >
        <button
          type="submit"
          disabled={pending}
          className={iconActionClass("red")}
          aria-label="Delete building"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </span>
      <Message state={state} />
    </form>
  );
}
