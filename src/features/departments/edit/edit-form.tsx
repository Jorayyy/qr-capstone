"use client";

import { useActionState } from "react";
import { Card, CardHeader, Input, Button } from "@/components/ui";
import { DepartmentPhotoField } from "@/components/department-photo-field";
import {
  DepartmentBuildingPicker,
  type BuildingOption,
} from "@/components/department-building-picker";
import { updateDepartmentAction, type DepartmentActionState } from "@/lib/actions/departments";
import { formatClosingTime } from "@/lib/closing-time";
import { AlertCircle, CheckCircle } from "lucide-react";

type Department = {
  id: string;
  name: string;
  contactPerson: string | null;
  contactEmail: string | null;
  photoPath: string | null;
  photos: { path: string }[];
  buildings: { buildingId: string }[];
  closingMinute: number | null;
};

export default function EditDepartmentForm({
  department,
  buildings,
}: {
  department: Department;
  buildings: BuildingOption[];
}) {
  const updateWithId = updateDepartmentAction.bind(null, department.id);
  const [state, formAction, pending] = useActionState<DepartmentActionState, FormData>(
    updateWithId,
    { success: false, message: "" }
  );

  return (
    <Card>
      <CardHeader title="Department details" subtitle="Name, location, hours, and head of office" />

      <form action={formAction} className="space-y-5 p-5">
        {state.message && (
          <div
            role="status"
            aria-live="polite"
            className={
              state.success
                ? "flex items-start gap-2.5 rounded-lg border border-[var(--success)]/20 bg-[var(--success-soft)] p-3 text-sm text-[var(--success)]"
                : "flex items-start gap-2.5 rounded-lg border border-[var(--danger)]/20 bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]"
            }
          >
            {state.success ? (
              <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{state.message}</span>
          </div>
        )}

        <div>
          <label className="label">Department Name *</label>
          <Input name="name" required defaultValue={department.name} />
        </div>

        <DepartmentBuildingPicker
          buildings={buildings}
          initialIds={department.buildings.map((row) => row.buildingId)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Head of Office (Optional)</label>
            <Input
              name="contactPerson"
              defaultValue={department.contactPerson ?? ""}
              placeholder="e.g. Prof. Dela Cruz"
            />
            <p className="mt-1 text-xs text-[var(--muted)]">
              Shown in the public head availability dropdown.
            </p>
          </div>
          <div>
            <label className="label">Contact Email (Optional)</label>
            <Input name="contactEmail" type="email" defaultValue={department.contactEmail ?? ""} />
          </div>
        </div>

        <div>
          <label className="label">Closing time (Optional)</label>
          <Input
            name="closingTime"
            type="time"
            defaultValue={department.closingMinute != null ? formatClosingTime(department.closingMinute) : ""}
          />
          <p className="mt-1 text-xs text-[var(--muted)]">
            Visitors are auto-checked out after this time. Leave blank to use the campus closing time.
          </p>
        </div>

        <DepartmentPhotoField
          initialPaths={
            department.photos.length > 0
              ? department.photos.map((photo) => photo.path)
              : department.photoPath
                ? [department.photoPath]
                : []
          }
        />

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Saving..." : "Save Changes"}
        </Button>
      </form>
    </Card>
  );
}
