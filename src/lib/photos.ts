/**
 * Department photos may be an uploaded blob path (`departments/<uuid>.jpg`) or
 * an external https image link pasted by an admin. Never proxies remote URLs.
 */
export function departmentPhotoSrc(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https:\/\//i.test(path)) return path;
  return `/api/department-photo?path=${encodeURIComponent(path)}`;
}

/** Ordered department photos, falling back to the legacy single photoPath. */
export function departmentPhotoPaths(department: {
  photoPath?: string | null;
  photos?: Array<{ path: string }>;
}): string[] {
  const paths = department.photos?.map((photo) => photo.path) ?? [];
  if (paths.length > 0) return paths;
  return department.photoPath ? [department.photoPath] : [];
}
