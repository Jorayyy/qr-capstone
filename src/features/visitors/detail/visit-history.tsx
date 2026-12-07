"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, CardHeader, cx } from "@/components/ui";
import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

type HistoryItem = {
  id: string;
  date: string;
  shortRef: string;
  status: string;
  content: ReactNode;
};

const STATUS_TONE: Record<string, { tone: "brand" | "green" | "red" | "gray"; dot: string }> = {
  PENDING: { tone: "brand", dot: "bg-[var(--brand)]" },
  CHECKED_IN: { tone: "green", dot: "bg-[var(--success)]" },
  CHECKED_OUT: { tone: "gray", dot: "bg-[var(--muted)]" },
  CANCELLED: { tone: "red", dot: "bg-[var(--danger)]" },
};

function statusTone(status: string) {
  return STATUS_TONE[status] ?? { tone: "gray" as const, dot: "bg-[var(--muted)]" };
}

export function VisitHistory({ items }: { items: HistoryItem[] }) {
  const [selectedId, setSelectedId] = useState(items[0]?.id ?? "");
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const index = selected ? items.findIndex((item) => item.id === selected.id) : -1;

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!selected) return null;

  const select = (next: number) => {
    const item = items[next];
    if (item) setSelectedId(item.id);
  };

  const tone = statusTone(selected.status);

  return (
    <>
      <CardHeader title="Visit History" subtitle={`${items.length} visit(s)`} />
      {items.length > 1 && (
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-2.5">
          <button
            type="button"
            aria-label="Previous visit"
            onClick={() => select(index - 1)}
            disabled={index <= 0}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div ref={menuRef} className="relative min-w-0 flex-1">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
              className="flex w-full items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs transition-colors hover:bg-[var(--surface-muted)]"
            >
              <span className={cx("h-2 w-2 shrink-0 rounded-full", tone.dot)} />
              <span className="truncate font-medium">{selected.date}</span>
              <span className="shrink-0 font-mono text-[var(--muted)]">{selected.shortRef}</span>
              <Badge tone={tone.tone}>{selected.status.replace("_", " ")}</Badge>
              <ChevronDown
                className={cx(
                  "ml-auto h-4 w-4 shrink-0 text-[var(--muted)] transition-transform",
                  open && "rotate-180"
                )}
              />
            </button>

            {open && (
              <ul
                role="listbox"
                aria-label="Select visit"
                className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 shadow-[var(--shadow-pop)]"
              >
                {items.map((item) => {
                  const itemTone = statusTone(item.status);
                  const isSelected = item.id === selected.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSelectedId(item.id);
                          setOpen(false);
                        }}
                        className={cx(
                          "flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--surface-muted)]",
                          isSelected && "bg-[var(--brand-soft)] font-semibold text-[var(--brand)]"
                        )}
                      >
                        <span className={cx("h-2 w-2 shrink-0 rounded-full", itemTone.dot)} />
                        <span className="truncate">{item.date}</span>
                        <span className="shrink-0 font-mono text-[var(--muted)]">{item.shortRef}</span>
                        {isSelected && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            aria-label="Next visit"
            onClick={() => select(index + 1)}
            disabled={index >= items.length - 1}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
      {selected.content}
    </>
  );
}
