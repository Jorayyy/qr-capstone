import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { portalHome } from "@/lib/portal";
import { buttonClass } from "@/components/ui";
import { PublicShell, ACCENT_BUTTON } from "@/components/public-shell";
import CampusMap from "@/components/campus-map";
import { DepartmentPhotoCarousel } from "@/components/department-photo-carousel";
import { departmentPhotoPaths } from "@/lib/photos";
import { buildingNames } from "@/lib/buildings";
import {
  SITE,
  ABOUT,
  QUICK_LINKS,
  ENTRY_STEPS,
  ENTRY_REQUIREMENTS,
  PRIVACY_NOTICE,
} from "@/lib/site-info";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  DoorClosed,
  Landmark,
  LogIn,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  QrCode,
  ShieldCheck,
} from "lucide-react";

export const metadata: Metadata = {
  title: `Welcome · ${SITE.shortName} Visitor Management`,
  description:
    "Visitor entry, campus map, departments and visitor guidelines for Eastern Visayas State University.",
};

const SECTION = "scroll-mt-28 mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:py-20";

const H2 = "font-display text-3xl font-semibold tracking-tight text-[var(--brand)] sm:text-4xl";

const BAND = "border-y border-[var(--border)] bg-[var(--surface)]";

export default async function Home() {
  const user = await getSession();
  if (user) redirect(portalHome(user.role));

  const [departments, closedDepartments, notices] = await Promise.all([
    db.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        photoPath: true,
        officeOpen: true,
        photos: { orderBy: { position: "asc" }, select: { path: true } },
        buildings: { select: { building: { select: { name: true } } } },
      },
    }),
    db.department.findMany({
      where: { isActive: true, officeOpen: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, statusUpdatedAt: true },
    }),
    db.campusNotice.findMany({
      where: { isActive: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, text: true },
    }),
  ]);

  const closedUpdatedAt = closedDepartments
    .map((d) => d.statusUpdatedAt)
    .filter((d): d is Date => d != null)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const groupsByBuilding = new Map<string, typeof departments>();
  for (const department of departments) {
    const names = buildingNames(department.buildings);
    for (const name of names.length > 0 ? names : ["Other offices"]) {
      const list = groupsByBuilding.get(name);
      if (list) list.push(department);
      else groupsByBuilding.set(name, [department]);
    }
  }
  const buildingGroups = [...groupsByBuilding.entries()].sort(([a], [b]) =>
    a === "Other offices" ? 1 : b === "Other offices" ? -1 : a.localeCompare(b)
  );

  return (
    <PublicShell>
      {notices.length > 0 ? (
        <section
          aria-label="Campus notices"
          className="border-b border-[var(--accent)]/50 bg-[var(--brand-strong)]"
        >
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:gap-5">
            <p className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-strong)]">
              <Megaphone className="h-3.5 w-3.5" />
              Campus notices
            </p>
            <ul className="flex flex-1 flex-col gap-2 text-sm font-medium leading-snug text-white sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-1.5">
              {notices.map((notice) => (
                <li key={notice.id} className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className="mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                  />
                  <span>{notice.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className="relative isolate overflow-hidden bg-[var(--brand-strong)]">
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/bg.jpg')" }}
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-[var(--brand-strong)]/95 via-[var(--brand-strong)]/85 to-[var(--brand)]/65"
        />

        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-24">
          <div>
            <p className="text-sm font-semibold text-[var(--accent)]">{SITE.motto}</p>
            <h1 className="mt-3 max-w-2xl text-balance font-display text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
              EVSU Visitor Management
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
              Register once, get a QR pass by email, and check in at the Main Gate. Check which
              offices are open, find your destination on the campus map, and review visitor
              guidelines before you arrive.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register" className={ACCENT_BUTTON}>
                Register as visitor
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/checkin"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <QrCode className="h-4 w-4" />
                I have a pass
              </Link>
            </div>
            <dl className="mt-8 grid max-w-xl gap-3 border-t border-white/20 pt-5 text-sm text-white/80 sm:grid-cols-3">
              <div>
                <dt className="font-semibold text-white">No account needed</dt>
                <dd>Pre-register with your ID and email</dd>
              </div>
              <div>
                <dt className="font-semibold text-white">QR pass by email</dt>
                <dd>Show it with your physical ID</dd>
              </div>
              <div>
                <dt className="font-semibold text-white">Enter at the Main Gate</dt>
                <dd>{SITE.address}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-lg border border-white/20 bg-[var(--surface)] p-6 sm:p-7">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--brand)]">
              Visitor registration
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              Pre-register online, scan your ID, and receive your QR pass before you arrive on
              campus.
            </p>
            <ol className="mt-5 space-y-2.5 border-y border-[var(--border)] py-4 text-sm">
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                <span>Scan your valid ID and enter your visit details.</span>
              </li>
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                <span>Choose the offices you need to visit.</span>
              </li>
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                <span>Receive your QR pass and reference number by email.</span>
              </li>
            </ol>
            <Link href="/register" className={buttonClass("primary", "mt-5 w-full")}>
              Start registration
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/checkin"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              <LogIn className="h-4 w-4" />
              Already registered? Check in
            </Link>
          </div>
        </div>
      </section>

      <section id="map" className={SECTION}>
        <div className="grid gap-8 lg:grid-cols-[0.65fr_1.35fr] lg:items-center">
          <div>
            <h2 className={H2}>Campus map</h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--muted)]">
              Find your destination easily. Explore the university buildings, departments, and
              offices — the Main Gate is where visitors enter and register.
            </p>
            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <p className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--foreground)]">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
                <span>
                  <strong className="font-semibold">Main Gate</strong> — present your ID at the
                  Front Desk to register and receive your QR pass.
                </span>
              </p>
            </div>
            <CampusMap className={buttonClass("primary", "mt-6")}>
              <MapPin className="h-4 w-4" />
              View full map
            </CampusMap>
          </div>

          <CampusMap className="group block w-full text-left">
            <img
              src={SITE.campusMap}
              alt="EVSU campus map showing numbered buildings, roads and the main gate"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] transition-colors group-hover:border-[var(--brand)]/40"
            />
          </CampusMap>
        </div>
      </section>

      {closedDepartments.length > 0 ? (
        <section
          aria-label="Closed offices"
          className="border-y border-[var(--warning)]/25 bg-[var(--warning-soft)]"
        >
          <div className="mx-auto flex w-full max-w-7xl items-start gap-4 px-4 py-5 sm:px-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--warning)]/10 text-[var(--warning)]">
              <DoorClosed aria-hidden className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-[var(--warning-strong)]">
                {closedDepartments.length === 1
                  ? "1 office is currently closed"
                  : `${closedDepartments.length} offices are currently closed`}
              </p>
              <p className="mt-1 font-medium text-[var(--foreground)]">
                {closedDepartments.map((d) => d.name).join(", ")}
              </p>
              <p className="mt-1 text-xs text-[var(--warning-strong)]/85">
                Please check with the Front Desk before visiting.
                {closedUpdatedAt
                  ? ` Status updated ${closedUpdatedAt.toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}.`
                  : ""}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <div className={BAND}>
        <section id="departments" className={SECTION}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className={H2}>Departments &amp; offices</h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--muted)]">
                Explore our colleges, academic departments, and administrative offices. Status is
                updated by each office.
              </p>
            </div>
            <p className="text-sm text-[var(--muted)]">Ask the Front Desk for directions.</p>
          </div>

          {departments.length === 0 ? (
            <p className="mt-6 text-sm text-[var(--muted)]">
              The department directory is being updated. Please ask the Front Desk for assistance.
            </p>
          ) : (
            <div className="mt-8 space-y-10">
              {buildingGroups.map(([buildingName, list]) => (
                <div key={buildingName}>
                  <h3 className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
                    <Building2 className="h-5 w-5 shrink-0" aria-hidden />
                    {buildingName}
                    <span className="text-sm font-normal text-[var(--muted)]">
                      ({list.length} office{list.length === 1 ? "" : "s"})
                    </span>
                  </h3>
                  <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((d) => {
                      const photos = departmentPhotoPaths(d);
                      return (
                        <Link
                          key={`${buildingName}-${d.id}`}
                          href={`/office/${d.id}`}
                          className={`group flex flex-col overflow-hidden rounded-lg border bg-[var(--surface)] transition-colors ${
                            d.officeOpen
                              ? "border-[var(--border)] hover:border-[var(--brand)]/40"
                              : "border-[var(--danger)]/30 hover:border-[var(--danger)]/60"
                          }`}
                        >
                          <div className="relative h-44 overflow-hidden bg-[var(--brand-soft)]">
                            {photos.length > 0 ? (
                              <DepartmentPhotoCarousel photos={photos} alt={`${d.name} building`} />
                            ) : (
                              <Landmark
                                aria-hidden
                                className="absolute inset-0 m-auto h-10 w-10 text-[var(--brand)]/30"
                              />
                            )}
                            <span
                              className={`absolute left-3 top-3 inline-flex items-center rounded px-2 py-1 text-[11px] font-semibold text-white ${
                                d.officeOpen ? "bg-[var(--success)]" : "bg-[var(--danger)]"
                              }`}
                            >
                              {d.officeOpen ? "Office open" : "Office closed"}
                            </span>
                            {photos.length > 1 ? (
                              <span className="absolute right-3 top-3 inline-flex items-center rounded bg-[var(--surface)]/90 px-2 py-1 text-[11px] font-semibold text-[var(--brand)]">
                                {photos.length} photos
                              </span>
                            ) : null}
                          </div>
                          <div className="flex flex-1 flex-col px-5 py-4">
                            <h3 className="text-base font-semibold leading-snug tracking-tight">
                              {d.name}
                            </h3>
                            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand)]">
                              View office
                              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section id="steps" className={SECTION}>
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <div>
            <h2 className={H2}>How to enter</h2>
            <p className="mt-3 max-w-sm text-base leading-relaxed text-[var(--muted)]">
              Pre-register online for a QR pass, or register at the Front Desk when you arrive.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/register" className={buttonClass("primary")}>
                Register as a visitor
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/checkin" className={buttonClass("secondary")}>
                <LogIn className="h-4 w-4" />
                I already have a pass
              </Link>
            </div>
          </div>

          <ol className="divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {ENTRY_STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4 px-5 py-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand)]">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-base font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className={BAND}>
        <div className={SECTION}>
          <div className="grid gap-8 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[var(--border)]">
            <section className="lg:pr-8">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
                About EVSU
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{ABOUT}</p>
              <a
                href="https://evsu.edu.ph"
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
              >
                Learn more about EVSU
                <ArrowRight className="h-4 w-4" />
              </a>
            </section>

            <section id="guidelines" className="scroll-mt-28 lg:px-8">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
                Visitor guidelines
              </h2>
              <ul className="mt-3 space-y-2.5">
                {ENTRY_REQUIREMENTS.map((req) => (
                  <li key={req} className="flex gap-2.5 text-sm text-[var(--muted)]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]/70" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="lg:px-8">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
                Quick links
              </h2>
              <ul className="mt-3 space-y-2.5">
                {QUICK_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      {...(link.href.startsWith("http")
                        ? { target: "_blank", rel: "noreferrer" }
                        : {})}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--foreground)] hover:text-[var(--brand)] hover:underline"
                    >
                      {link.label}
                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--muted)]" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section className="lg:pl-8">
              <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
                Front Desk
              </h2>
              <ul className="mt-3 space-y-3 text-sm text-[var(--muted)]">
                <li className="flex gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]/70" />
                  <span>{SITE.address}</span>
                </li>
                <li className="flex gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]/70" />
                  <span>{SITE.contactPhone}</span>
                </li>
                <li className="flex gap-2.5">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]/70" />
                  <span className="break-all">{SITE.contactEmail}</span>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>

      <section className={SECTION}>
        <div className="grid gap-10 md:grid-cols-2 md:gap-0 md:divide-x md:divide-[var(--border)]">
          <section className="md:pr-10">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
              Office hours
            </h2>
            <ul className="mt-4 space-y-2.5">
              {SITE.officeHours.map((h) => (
                <li
                  key={h.days}
                  className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-2.5 text-sm last:border-0"
                >
                  <span className="text-[var(--muted)]">{h.days}</span>
                  <span className="font-semibold tabular-nums">{h.hours}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="md:pl-10">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
              <ShieldCheck className="h-5 w-5" />
              Privacy notice
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">{PRIVACY_NOTICE}</p>
            <Link
              href="/privacy"
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand)] hover:underline"
            >
              Read the full privacy notice
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        </div>

        <div className="mt-12 flex flex-col items-center gap-4 border-t border-[var(--border)] pt-8 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-[var(--brand)]">
              Ready to check in?
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Scan your pass at the entrance, or self check-in with your pass code. At the exit,
              the guard scans your pass to check you out.
            </p>
          </div>
          <Link href="/checkin" className={buttonClass("primary", "shrink-0")}>
            <LogIn className="h-4 w-4" />
            Check in
          </Link>
        </div>
      </section>
    </PublicShell>
  );
}
