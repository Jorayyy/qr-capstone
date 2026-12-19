"use client";

import { useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  Star,
  Upload,
  X,
} from "lucide-react";
import { buttonClass } from "@/components/ui";
import { departmentPhotoSrc } from "@/lib/photos";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS = 3;
const THUMB_BUTTON =
  "inline-flex size-7 items-center justify-center rounded-md bg-[var(--surface)]/90 text-[var(--brand)] shadow-xs transition-colors hover:bg-[var(--brand)] hover:text-white disabled:pointer-events-none disabled:opacity-40";

async function uploadOne(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("Image must be 5 MB or smaller.");

  let tooSmall = false;
  try {
    const bitmap = await createImageBitmap(file);
    tooSmall = bitmap.width < 1000 || bitmap.height < 600;
    bitmap.close();
  } catch {
    // Browsers without createImageBitmap still upload; the server validates type and size.
  }
  if (tooSmall) throw new Error("Use a sharper photo, at least 1000 × 600 px, so the preview stays clear.");

  const body = new FormData();
  body.append("file", file);
  body.append("kind", "department");
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed.");
  return data.pathname as string;
}

/** Uploads up to 3 department photos and keeps their ordered paths in hidden fields. */
export function DepartmentPhotoField({ initialPaths }: { initialPaths?: string[] }) {
  const [paths, setPaths] = useState<string[]>(initialPaths?.slice(0, MAX_PHOTOS) ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    const room = MAX_PHOTOS - paths.length;
    if (files.length > room) {
      setError(
        room === 0
          ? `You can add up to ${MAX_PHOTOS} photos.`
          : `You can add ${room} more photo${room === 1 ? "" : "s"} (up to ${MAX_PHOTOS}).`
      );
      return;
    }

    setBusy(true);
    setError("");
    const uploaded: string[] = [];
    try {
      for (const file of files) uploaded.push(await uploadOne(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      if (uploaded.length > 0) {
        setPaths((current) => [...current, ...uploaded].slice(0, MAX_PHOTOS));
      }
      setBusy(false);
    }
  }

  function useLink() {
    const value = link.trim();
    if (!/^https:\/\/[^\s]+$/i.test(value)) {
      setError("Paste a full https image link.");
      return;
    }
    if (paths.length >= MAX_PHOTOS) {
      setError(`You can add up to ${MAX_PHOTOS} photos.`);
      return;
    }
    setPaths((current) => [...current, value]);
    setLink("");
    setError("");
  }

  function move(index: number, delta: -1 | 1) {
    setPaths((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function setCover(index: number) {
    setPaths((current) => [current[index], ...current.filter((_, i) => i !== index)]);
  }

  return (
    <div>
      <label className="label">Department Photos (Optional)</label>
      <p className="mb-2 text-xs text-[var(--muted)]">
        Up to {MAX_PHOTOS} landscape photos, at least 1000 × 600 px. The first photo is the cover.
      </p>

      {paths.map((path, index) => (
        <input key={`${path}-${index}`} type="hidden" name="photoPaths" value={path} />
      ))}

      {paths.length === 0 ? (
        <div className="relative flex h-32 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-muted)] text-[var(--muted)]">
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
          ) : (
            <>
              <ImagePlus className="h-6 w-6" />
              <p className="text-xs">No photos yet</p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {paths.map((path, index) => (
            <div
              key={`${path}-${index}`}
              className="relative h-28 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]"
            >
              <img
                src={departmentPhotoSrc(path) ?? undefined}
                alt={`Department photo ${index + 1}`}
                className="h-full w-full object-cover"
              />
              {index === 0 ? (
                <span className="absolute left-1.5 top-1.5 rounded bg-[var(--brand)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Cover
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setPaths((current) => current.filter((_, i) => i !== index))}
                disabled={busy}
                aria-label={`Remove photo ${index + 1}`}
                title="Remove photo"
                className="absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-md bg-[var(--surface)]/90 text-[var(--danger)] shadow-xs transition-colors hover:bg-[var(--danger)] hover:text-white disabled:pointer-events-none disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-end gap-1">
                {index > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCover(index)}
                    disabled={busy}
                    aria-label={`Set photo ${index + 1} as cover`}
                    title="Set as cover"
                    className={THUMB_BUTTON}
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={busy || index === 0}
                  aria-label={`Move photo ${index + 1} earlier`}
                  title="Move earlier"
                  className={THUMB_BUTTON}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={busy || index === paths.length - 1}
                  aria-label={`Move photo ${index + 1} later`}
                  title="Move later"
                  className={THUMB_BUTTON}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
          {busy ? (
            <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--brand)]" />
            </div>
          ) : null}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy || paths.length >= MAX_PHOTOS}
          className={buttonClass("secondary", "min-h-9 px-3 py-1.5 text-xs")}
        >
          <Upload className="h-3.5 w-3.5" />
          {paths.length === 0 ? "Upload photos" : "Add photos"}
        </button>
        <span className="self-center text-xs text-[var(--muted)]">
          {paths.length}/{MAX_PHOTOS} added
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFiles}
        className="hidden"
      />

      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="or paste an image link (https://…)"
          className="field min-h-9 py-1.5 text-xs"
          aria-label="Department photo image link"
        />
        <button
          type="button"
          onClick={useLink}
          disabled={busy || !link.trim() || paths.length >= MAX_PHOTOS}
          className={buttonClass("secondary", "min-h-9 shrink-0 px-3 py-1.5 text-xs")}
        >
          <Link2 className="h-3.5 w-3.5" />
          Add link
        </button>
      </div>

      {error ? <p className="mt-1 text-xs text-[var(--danger)]">{error}</p> : null}
      <p className="mt-1 text-xs text-[var(--muted)]">
        Upload files or paste links. JPEG, PNG or WebP up to 5 MB; use at least 1000 × 600 px.
      </p>
    </div>
  );
}
