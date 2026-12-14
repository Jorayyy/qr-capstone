import { SITE } from "@/lib/site-info";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--paper)]">
      <div
        aria-hidden
        className="relative h-40 w-full bg-cover bg-[position:50%_45%] sm:h-56"
        style={{ backgroundImage: "url('/bg.jpg')" }}
      />
      <div aria-hidden className="h-0.5 w-full bg-[var(--accent)]" />

      <main className="flex flex-1 items-center justify-center px-6 pb-16 pt-10">
        <div className="w-full max-w-sm">
          <header className="text-center">
            <img
              src="/logo.png"
              alt={`${SITE.shortName} logo`}
              className="mx-auto h-16 w-16 object-contain"
            />
            <p className="mt-4 font-display text-lg font-semibold leading-tight tracking-tight text-[var(--brand)] sm:text-xl">
              {SITE.university}
            </p>
            <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--muted)]">
              {SITE.motto}
            </p>
            <span aria-hidden className="mx-auto mt-5 block h-px w-12 bg-[var(--accent)]" />
          </header>

          <div className="mt-7">{children}</div>

          <p className="mt-14 text-center text-[11px] text-[var(--muted)]">
            {SITE.university} · {new Date().getFullYear()}
          </p>
        </div>
      </main>
    </div>
  );
}
