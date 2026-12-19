"use client";

import { useState, type CSSProperties } from "react";
import { Megaphone, Pause, Play } from "lucide-react";

type Notice = { id: string; text: string };

export function NoticeTicker({ notices }: { notices: Notice[] }) {
  const [paused, setPaused] = useState(false);
  const duration = `${Math.max(28, notices.length * 15)}s`;

  return (
    <section
      aria-label="Campus notices"
      className="border-b border-[var(--accent)]/50 bg-[var(--brand-strong)]"
    >
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
        <p className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--accent)] px-2 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-strong)] sm:px-3">
          <Megaphone className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Campus notices</span>
        </p>

        <div
          className={`notice-ticker min-w-0 flex-1 overflow-hidden ${
            paused ? "notice-ticker-paused" : ""
          }`}
        >
          <div
            className="notice-ticker-track flex"
            style={{ "--notice-ticker-duration": duration } as CSSProperties}
          >
            {[0, 1].map((copy) => (
              <ul
                key={copy}
                aria-hidden={copy === 1 || undefined}
                className={`notice-ticker-group flex shrink-0 items-center gap-6 pr-6 text-sm font-medium text-white ${
                  copy === 1 ? "notice-ticker-clone" : ""
                }`}
              >
                {notices.map((notice) => (
                  <li key={notice.id} className="flex items-center gap-2 whitespace-nowrap">
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                    />
                    <span>{notice.text}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          aria-label={paused ? "Play announcements" : "Pause announcements"}
          aria-pressed={paused}
          className="notice-ticker-toggle inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
      </div>
    </section>
  );
}
