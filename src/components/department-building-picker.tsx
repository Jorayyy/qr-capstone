import Link from "next/link";

export type BuildingOption = { id: string; name: string };

export function DepartmentBuildingPicker({
  buildings,
  initialIds = [],
}: {
  buildings: BuildingOption[];
  initialIds?: string[];
}) {
  const selected = new Set(initialIds);

  return (
    <div>
      <label className="label">Buildings (Optional)</label>
      {buildings.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)]">
          No buildings yet.{" "}
          <Link href="/admin/buildings" className="font-semibold text-[var(--brand)] hover:underline">
            Add buildings
          </Link>{" "}
          first, then come back to assign them.
        </p>
      ) : (
        <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-[var(--border)] p-2.5 sm:grid-cols-2">
          {buildings.map((building) => (
            <label key={building.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="buildingIds"
                value={building.id}
                defaultChecked={selected.has(building.id)}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              <span className="truncate">{building.name}</span>
            </label>
          ))}
        </div>
      )}
      <p className="mt-1 text-xs text-[var(--muted)]">
        Check every building this department occupies. Leave all unchecked if none.
      </p>
    </div>
  );
}
