"use client";

import { useActionState } from "react";
import { Button, Input, iconActionClass } from "@/components/ui";
import {
  createNoticeAction,
  updateNoticeAction,
  toggleNoticeAction,
  deleteNoticeAction,
  type NoticeActionState,
} from "@/lib/actions/notices";
import { ToggleLeft, ToggleRight, Trash2 } from "lucide-react";

const INITIAL: NoticeActionState = { success: false, message: "" };

function Message({ state }: { state: NoticeActionState }) {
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

export function AddNoticeForm() {
  const [state, formAction, pending] = useActionState<NoticeActionState, FormData>(
    createNoticeAction,
    INITIAL
  );

  return (
    <form action={formAction} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <label className="label" htmlFor="new-notice-text">
            Notice text
          </label>
          <Input
            id="new-notice-text"
            name="text"
            required
            maxLength={200}
            placeholder="e.g. Campus offices are closed on holidays"
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Adding..." : "Add notice"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function EditNoticeForm({ id, text }: { id: string; text: string }) {
  const update = updateNoticeAction.bind(null, id);
  const [state, formAction, pending] = useActionState<NoticeActionState, FormData>(
    update,
    INITIAL
  );

  return (
    <form action={formAction} className="space-y-1">
      <div className="flex max-w-xl items-center gap-2">
        <Input name="text" required maxLength={200} defaultValue={text} />
        <Button type="submit" variant="secondary" disabled={pending} className="shrink-0">
          {pending ? "Saving..." : "Save"}
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function ToggleNoticeForm({ id, isActive }: { id: string; isActive: boolean }) {
  const [state, formAction, pending] = useActionState<NoticeActionState, FormData>(
    () => toggleNoticeAction(id),
    INITIAL
  );

  const label = isActive ? "Hide notice from homepage" : "Show notice on homepage";

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <button
        type="submit"
        disabled={pending}
        className={iconActionClass(isActive ? "amber" : "emerald")}
        title={label}
        aria-label={label}
      >
        {isActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
      </button>
      <Message state={state} />
    </form>
  );
}

export function DeleteNoticeForm({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<NoticeActionState, FormData>(
    () => deleteNoticeAction(id),
    INITIAL
  );

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <button
        type="submit"
        disabled={pending}
        className={iconActionClass("red")}
        title="Delete notice"
        aria-label="Delete notice"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      <Message state={state} />
    </form>
  );
}
