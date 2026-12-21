"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Check, ChevronDown, Search, User } from "lucide-react";
import { cx } from "@/components/ui";

export type DepartmentOption = {
  id: string;
  name: string;
  building: string | null;
  head: string | null;
};

export function DepartmentPicker({
  departments,
  selectedId,
}: {
  departments: DepartmentOption[];
  selectedId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = departments.find((department) => department.id === selectedId) ?? departments[0];
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (department) =>
        department.name.toLowerCase().includes(q) ||
        (department.head ?? "").toLowerCase().includes(q) ||
        (department.building ?? "").toLowerCase().includes(q)
    );
  }, [departments, query]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(id: string) {
    setOpen(false);
    setQuery("");
    if (id !== selectedId) router.push(`/availability?dept=${id}`);
  }

  if (!selected) return null;

  return (
    <div ref={rootRef} className="relative">
      <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
        Head of office
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] focus-visible:border-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/25"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{selected.name}</span>
          {selected.head ? (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{selected.head}</span>
            </span>
          ) : selected.building ? (
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{selected.building}</span>
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cx(
            "h-4 w-4 shrink-0 text-[var(--muted)] transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-pop)]">
          <div className="relative border-b border-[var(--border)]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by office, head, or building"
              aria-label="Search heads of office"
              className="w-full bg-transparent py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-[var(--muted)]"
            />
          </div>
          <ul role="listbox" aria-label="Head of office" className="max-h-72 overflow-y-auto py-1">
            {results.length === 0 ? (
              <li className="px-3.5 py-3 text-sm text-[var(--muted)]">No offices match “{query}”.</li>
            ) : (
              results.map((department) => {
                const isSelected = department.id === selected.id;
                return (
                  <li key={department.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => choose(department.id)}
                      className={cx(
                        "flex w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-[var(--surface-muted)]",
                        isSelected && "bg-[var(--brand-soft)]"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className={cx("block truncate text-sm", isSelected ? "font-semibold text-[var(--brand)]" : "font-medium")}>
                          {department.name}
                        </span>
                        {department.head ? (
                          <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--muted)]">
                            <User className="h-3 w-3 shrink-0" />
                            <span className="truncate">{department.head}</span>
                          </span>
                        ) : department.building ? (
                          <span className="mt-0.5 block truncate text-[11px] text-[var(--muted)]">
                            {department.building}
                          </span>
                        ) : null}
                      </span>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[var(--brand)]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
