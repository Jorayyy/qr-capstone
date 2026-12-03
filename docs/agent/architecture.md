# qr-capstone architecture

## Project

EVSU visitor management system. Public pre-registration, QR visitor passes, self check-in/out, staff scanner, per-office building stops, reports, and audit logging.

## Stack

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS v4 via PostCSS; no `tailwind.config.js`
- Prisma 7 + PostgreSQL through `@prisma/adapter-pg`; generated client in `src/generated/prisma`
- Auth: opaque session cookie `vms-session`, Argon2id passwords, optional TOTP MFA
- RBAC: `src/lib/rbac.ts` (`ADMIN`, `STAFF`, `SECURITY`, `RECEPTIONIST`)
- Uploads: Vercel Blob; email: SMTP first, then Resend (`src/lib/email.ts`)
- OCR: tesseract.js in the browser; strict parser in `src/lib/registration.ts`
- Tests: Vitest (`tests/*.test.ts`); CI runs lint + typecheck + test + build

## Routes

Public:

- `/` - public entry page
- `/register` - pre-registration; creates Visitor + Visit + planned VisitStops
- `/pass/[code]` - visitor pass with QR
- `/checkin` - public self check-in by pass code (check-out is scanner-only)
- `/office/[id]` - public office preview
- `/privacy` - privacy notice

Role portals (page code lives in `src/features/**`, routes are thin re-exports):

- Admin (`src/app/admin/`): `/admin/dashboard`, `/admin/visitors`, `/admin/visitors/register`, `/admin/visitors/[id]`, `/admin/scanner`, `/admin/departments/*`, `/admin/reports`, `/admin/security`
- Staff (`src/app/staff/`; STAFF + RECEPTIONIST): `/staff/dashboard`, `/staff/visitors`, `/staff/visitors/register`, `/staff/visitors/[id]`, `/staff/scanner`, `/staff/reports`
- Guard (`src/app/guard/`; SECURITY): `/guard/dashboard`, `/guard` (scanner), `/guard/visitors` (on-site today), `/guard/visitors/register`

- `src/app/(app)/` keeps only role-aware redirects from the old `/dashboard`, `/visitors`, `/scanner`, `/departments`, `/reports`, `/security` URLs plus `/reports/export`.
- Admin keeps full access to every portal; other roles are bounced to their own home by `requirePortal()` (`src/lib/portal-server.ts`).
- `/account/password`, `/account/security` stay outside the portals.

API:

- `GET /api/visits/lookup?qr=` - authenticated, rate-limited staff projection with stops
- `POST /api/visits/self-checkin` - public, same-origin, rate-limited; pass code only
- `/api/departments`, `/api/uploads`, `/api/register/uploads`
- photo proxies: `/api/visitor-photo`, `/api/pass-photo`, `/api/department-photo`

## Data model

Core Prisma models: `User`, `Session`, `AuditLog`, `RateLimit`, `Department`, `Visitor`, `Visit`, `VisitStop`, `QRTemplate`.

- `VisitStatus`: `PENDING`, `CHECKED_IN`, `CHECKED_OUT`, `CANCELLED`
- `UserRole`: `ADMIN`, `STAFF`, `SECURITY`, `RECEPTIONIST`
- `Visit` holds the pass QR, reference code, visitor, primary department, purpose, and actual arrival/departure.
- `VisitStop` is one office on the trip. Registration pre-creates planned rows with no queue or check-in timestamps.
- Office queue lives on `VisitStop`: `queueNumber` + `queueDay` (Manila calendar date, unique per office/day), `queuedAt` (gate check-in), `calledAt` (staff called/served), `checkedInAt` (serving started), `checkedOutAt` (served).
- `Department` carries live office status: `officeOpen` and `headInOffice`, with `statusUpdatedAt`/`statusUpdatedBy` for the last reporter.
- Migrations live in `prisma/migrations`; use `npx prisma migrate deploy`, not `db push`, for this repo.

## Visit and stop flow

1. Public `/register` creates the Visitor, a `PENDING` Visit, and one planned `VisitStop` per selected office.
2. Visitor gets `/pass/[code]` with the QR.
3. Gate check-in (`/checkin` self-service or guard scanner) sets the Visit to `CHECKED_IN` and issues a numbered ticket to every planned stop via `enqueueVisitStops` (`src/lib/queue.ts`). The visitor is now *in that office's queue*; no stop is checked in yet.
4. Office staff work the queue on `/staff/dashboard` (`OfficeQueue`):
   - **Call next** / **Serve** sets `calledAt` + `checkedInAt` on the lowest waiting ticket, moving it to *Current transactions* with the visitor's purpose and host.
   - **Complete** sets `checkedOutAt` on that office's stop only; the visit stays open.
   - unplanned offices use the scanner dropdown; `addVisitStopAction` updates a matching planned stop instead of duplicating.
5. Staff scanning at `/scanner` only serves a visitor who already checked in at the gate (`CHECKED_IN`). A `PENDING` visitor must be checked in at the gate first. Visit Check Out requires the scanned QR credential and closes the visit and any active stops.
6. `/visitors/[id]` shows queue tickets and stop statuses; its controls are visit-level only.

Closing times: `Department.closingMinute` overrides the campus default stored in `settings` (`campus_closing_minute`, minutes from Manila midnight). Admin manages both on `/admin/departments`. Dashboard loads run `autoCheckOutOverdueVisits()` (`src/lib/auto-checkout.ts`), which closes overdue stops and visits at their scheduled closing instant (never the sweep time), writes `VISIT_AUTO_CHECKED_OUT` audits, and `AutoCheckoutNotice` shows the last 24 hours. Set times with `npx prisma migrate deploy`; there is no cron.

Server actions are in `src/lib/actions/visitors.ts` (`checkInAction`, `checkOutAction`, `cancelVisitAction`, `addVisitStopAction`, `checkInStopAction`, `checkOutStopAction`, `revokeQrAction`). Public registration is `src/lib/actions/public-registration.ts`.

## Auth and RBAC

- `src/lib/auth.ts`: `getSession`, `requireSession`, `requirePermission`, session revoke helpers.
- Every server action/API route enforces its own permission; the UI is not the authority.
- `visit:transition` covers scanner, visit transitions, and stop actions. Visit check-out additionally requires the visit's QR code.
- `department:status` lets admin, staff, and receptionist report office open/closed and head-in/out; non-admins can only change their own office.
- `visitor:delete`, `department:manage`, `users:manage`, `sessions:manage` are admin-only.
- `report:read`: admin, staff, receptionist (read-only export); not security.
- `visit:revoke-qr` and `audit:read`: admin/security.
- Portal access: `src/lib/portal.ts` maps roles to portals (`ADMIN` -> admin, `SECURITY` -> guard, others -> staff); `requirePortal()` enforces it per layout.
- The lookup API requires a logged-in session plus rate limits; it is not public.

## Time

The app runs on Vercel in UTC. All displayed dates/times must use `Asia/Manila`.

- `src/lib/ph-time.ts`: `PH_TZ`, `PH_OFFSET_MS`, `manilaParts`, `manilaMidnight`
- `src/lib/registration.ts`: `manilaDayBounds`, `resolveVisitWindow`, `todayIso`
- Use en-PH locale. For date-only DB values, format them as calendar dates to avoid UTC midnight shifts.

Known gap: `src/app/checkin/checkin-form.tsx` formats the confirmation time with `en-PH` but no explicit `timeZone`; add `timeZone: PH_TZ` when touching it.

## Registration and OCR

- `src/lib/registration.ts` exports `parseIdCardText` and `filterOcrTextByConfidence`.
- Parser is intentionally strict: name headers, free-order/anchor name detection, date rejection, ID type detection (incl. student/LRN), PhilSys/UMID/passport/LTO/PRC/Postal/SSS/TIN/company handling, generic ID fallback, OCR digit corrections.
- `tests/registration.test.ts` covers the parser and OCR confidence filtering. Keep tests green; do not loosen extraction without new cases.
- IDs and photos are PII; never log raw values.

## Ops and data safety

- `npm run seed`: upserts initial admin/security users and departments, then creates sample visitors/visits. Not idempotent for sample data; do not run against client/production data unless the user asks.
- `npm run purge`: deletes old audits/sessions/visits/visitors/orphan Blob photos. Never run without explicit confirmation.
- `SESSION_SECRET` and `DATABASE_URL` are required; production fails fast without a secret.
- CI: `.github/workflows/ci.yml` runs lint, typecheck, test, build. Dependabot is weekly.

## Gotchas

- The README's `/kiosk/*` section is stale; those routes are not in `src/app`. Current public entry is `/checkin`; staff tool is `/scanner`.
- `/checkin` page copy mentions entering an ID number, but `selfCheckinSchema` only accepts the pass code (`qr`). Confirm the intended flow before changing either side.
- Stop ordering uses `checkedInAt asc` (nulls last), so marking a planned stop moves it in the list.
- `next dev` re-adds the `nextjs-agent-rules` block in `AGENTS.md`; keep it committed.
