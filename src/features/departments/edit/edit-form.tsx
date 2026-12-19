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
import { ArrowLeft, CheckCircle } from "lucide-react";
import Link from "next/link";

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

  if (state.success) {
    return (
      <div className="mx-auto max-w-lg">
        <Card className="p-8 text-center">
          <div className="mb-4 flex justify-center">
            <div className="rounded-xl bg-[var(--success-soft)] p-3">
              <CheckCircle className="h-8 w-8 text-[var(--success)]" />
            </div>
          </div>
          <h2 className="text-lg font-semibold">Department Updated!</h2>
          <div className="mt-6">
            <Link href="/admin/departments">
              <Button>
                <ArrowLeft className="h-4 w-4" />
                Back to Departments
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-4">
        <Link href="/admin/departments" className="text-sm text-[var(--muted)] hover:text-[var(--brand)]">
          ← Back to Departments
        </Link>
      </div>

      <Card>
        <CardHeader title="Edit Department" subtitle={`Editing: ${department.name}`} />

        <form action={formAction} className="space-y-5 p-5">
          {state.message && !state.success && (
            <div className="rounded-lg border border-[var(--danger)]/20 bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">{state.message}</div>
          )}

          <div>
            <label className="label">Department Name *</label>
            <Input name="name" required defaultValue={department.name} />
          </div>

          <DepartmentBuildingPicker
            buildings={buildings}
            initialIds={department.buildings.map((row) => row.buildingId)}
          />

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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Contact Person (Optional)</label>
              <Input name="contactPerson" defaultValue={department.contactPerson ?? ""} />
            </div>
            <div>
              <label className="label">Contact Email (Optional)</label>
              <Input name="contactEmail" type="email" defaultValue={department.contactEmail ?? ""} />
            </div>
          </div>

          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Saving..." : "Save Changes"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
