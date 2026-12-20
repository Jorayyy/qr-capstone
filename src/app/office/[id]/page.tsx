import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Building2, Clock, Landmark, Mail, User } from "lucide-react";
import { db } from "@/lib/db";
import { PublicShell } from "@/components/public-shell";
import { DepartmentPhotoCarousel } from "@/components/department-photo-carousel";
import { departmentPhotoPaths } from "@/lib/photos";
import { buildingNames } from "@/lib/buildings";
import { buttonClass, Badge } from "@/components/ui";
import { SITE } from "@/lib/site-info";
import { getCampusClosingMinute } from "@/lib/auto-checkout";
import { isOfficeOpenNow } from "@/lib/closing-time";

type Props = { params: Promise<{ id: string }> };

async function loadDepartment(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return db.department.findFirst({
    where: { id, isActive: true },
    select: {
      id: true,
      name: true,
      contactPerson: true,
      contactEmail: true,
      photoPath: true,
      photos: { orderBy: { position: "asc" }, select: { path: true } },
      buildings: { select: { building: { select: { name: true } } } },
      officeOpen: true,
      headInOffice: true,
      closingMinute: true,
      statusUpdatedAt: true,
    },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const department = await loadDepartment((await params).id);
  if (!department) return { title: `Office not found · ${SITE.shortName}` };
  const building = buildingNames(department.buildings).join(" · ");
  return {
    title: `${department.name} · ${SITE.shortName} Visitor Management`,
    description: `${department.name}${building ? ` at ${building}` : ""} — office preview and visitor registration for ${SITE.university}.`,
  };
}

export default async function DepartmentPreviewPage({ params }: Props) {
  const { id } = await params;
  const department = await loadDepartment(id);
  if (!department) notFound();

  const photos = departmentPhotoPaths(department);
  const buildings = buildingNames(department.buildings);
  const campusClosing = await getCampusClosingMinute();
  const openNow = isOfficeOpenNow(department.officeOpen, department.closingMinute, campusClosing);

  return (
    <PublicShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
        <Link
          href="/#departments"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          All departments &amp; offices
        </Link>

        <div className="mt-4 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <div className="relative h-56 bg-[var(--brand-strong)] sm:h-72">
            {photos.length > 0 ? (
              <DepartmentPhotoCarousel
                photos={photos}
                alt={`${department.name} building`}
                focusable
              />
            ) : (
              <Landmark className="absolute inset-0 m-auto h-16 w-16 text-white/30" />
            )}
            <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded bg-[var(--surface)]/95 px-2.5 py-1 text-xs font-semibold text-[var(--brand)]">
              <Landmark className="h-3.5 w-3.5" />
              Office preview
            </span>
            <span
              className={`absolute right-4 top-4 inline-flex items-center rounded px-2.5 py-1 text-xs font-semibold text-white ${
                openNow ? "bg-[var(--success)]" : "bg-[var(--danger)]"
              }`}
            >
              {openNow ? "Office open" : "Office closed"}
            </span>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand)]">
                  {department.name}
                </h1>
                {buildings.length > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[var(--muted)]">
                    <Building2 className="h-4 w-4" />
                    {buildings.join(" · ")}
                  </p>
                )}
              </div>
              <Badge tone={department.headInOffice ? "brand" : "amber"}>
                {department.headInOffice ? "Head of office in" : "Head of office out"}
              </Badge>
            </div>

            {(!openNow || !department.headInOffice) && (
              <p className="mt-4 rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning-strong)]">
                <strong className="font-semibold">
                  {!openNow
                    ? "This office is currently closed."
                    : "The head of this office is currently out."}
                </strong>{" "}
                Please check with the Front Desk before visiting.
                {department.statusUpdatedAt
                  ? ` Updated ${department.statusUpdatedAt.toLocaleString("en-PH", {
                      timeZone: "Asia/Manila",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}.`
                  : ""}
              </p>
            )}

            <div className="mt-6 grid gap-6 border-t border-[var(--border)] pt-6 sm:grid-cols-2">
              <div>
                <h2 className="text-base font-semibold tracking-tight">Visiting this office?</h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                  Pre-register online and choose {department.name} as one of your stops. Your QR
                  pass covers every office on your itinerary.
                </p>
                <Link href="/register" className={buttonClass("primary", "mt-4")}>
                  Register to visit
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <dl className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-sm">
                {department.contactPerson && (
                  <div className="flex items-start gap-2.5">
                    <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Contact person</dt>
                      <dd className="font-semibold">{department.contactPerson}</dd>
                    </div>
                  </div>
                )}
                {department.contactEmail && (
                  <div className="flex items-start gap-2.5">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
                    <div>
                      <dt className="text-xs text-[var(--muted)]">Office email</dt>
                      <dd className="font-semibold break-all">{department.contactEmail}</dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--muted)]" />
                  <div>
                    <dt className="text-xs text-[var(--muted)]">Office hours</dt>
                    <dd className="font-semibold">
                      {SITE.officeHours[0].days}: {SITE.officeHours[0].hours}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-[var(--muted)]">
          Ask the Front Desk for directions · {SITE.contactPhone}
        </p>
      </div>
    </PublicShell>
  );
}
