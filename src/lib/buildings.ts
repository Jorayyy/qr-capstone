/** Case-insensitive key so "Tech Building" and "TECH BUILDING" cannot both exist. */
export function buildingNameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Building names linked to a department, sorted for a stable display. */
export function buildingNames(
  rows: Array<{ building: { name: string } }> | undefined
): string[] {
  return (rows ?? []).map((row) => row.building.name).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

/** Display label for a department's buildings, e.g. "Engineering Hall · Tech Building". */
export function buildingLabel(
  rows: Array<{ building: { name: string } }> | undefined
): string | null {
  const names = buildingNames(rows);
  return names.length > 0 ? names.join(" · ") : null;
}
