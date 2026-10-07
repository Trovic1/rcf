# Stage 2 — Power log Implementation Plan

> Executed inline (native), TDD per task. Spec: `docs/superpowers/specs/2026-10-06-media-hub-design.md` §4.3, §5, §8. Design contract: `.impeccable/surfaces/src-app-tsx.md` (duty-wallet world: coupons, carbon numerals, stamps).

**Goal:** Generator start/stop log, fuel purchases (with optional receipt photo), maintenance records, service-due indicator, monthly summary shared to WhatsApp or as PDF, offline-safe logging.

## Global constraints
- Who can log: admins, plus approved members whose fixed unit is Power (interim rule until the Stage 3 roster adds "Power duty this week"). Everyone approved can view.
- Organizers can edit/delete their own entries for 24 hours; admins can edit/delete anything.
- Only one generator run can be open at a time (DB-enforced). Second Start shows "Already started by <name> at <time>".
- Every entry carries a phone-generated `client_id` (UUID) so offline replays never duplicate.
- Times in Africa/Lagos. Money in naira (₦), litres to 2 dp, hours to 1 dp; tabular "carbon" numerals.
- Design: duty-wallet world. Status coupon with a stamp (RUNNING / STOPPED), timeline of stubs, chamfered yellow primary actions.
- No Claude attribution in commits.

## Data model (migration `20261007000004_power.sql`)
- `generator_runs(id, client_id unique, started_at, stopped_at null, started_by, stopped_by null, notes, created_at)`; check stopped_at >= started_at; partial unique index: one row where stopped_at is null.
- `fuel_purchases(id, client_id unique, purchased_at, litres > 0, cost_naira >= 0, bought_by, receipt_path null, created_by, created_at)`.
- `maintenance(id, client_id unique, done_at, kind enum oil_change|servicing|repair, cost_naira >= 0, notes, created_by, created_at)`.
- `settings(id = 1, service_interval_hours default 100, fuel_price_per_litre null)`; admins update, approved read.
- `can_log_power()`: admin, or approved with unit = power.
- RLS: approved select; insert when can_log_power() and actor = auth.uid(); update by admin, or by can_log_power() on own row within 24h; runs: any logger may stop an open run; delete admin or own-within-24h.
- Storage bucket `receipts` (private): insert by can_log_power(), read by approved.

## Tasks
1. **DB + RLS** — migration, grants, storage bucket/policies. Tests `tests/db/power.rls.test.ts`: organizer (non-power) cannot log; power-unit member can start/stop; second open run rejected; organizer cannot edit others' rows; own row editable <24h; admin edits anything; settings admin-only.
2. **Calculations** — `src/features/power/calc.ts`: `runHours`, `monthSummary`, `serviceStatus`, `formatNaira`, `formatHours`, `whatsappSummary`. Tests `calc.test.ts` (open runs count to "now", runs crossing month boundaries are clipped, service due after interval).
3. **Offline queue** — `src/lib/offlineQueue.ts`: localStorage-backed queue of ops with client_id + real timestamp; `flush()` on `online` and app start; duplicate client_id treated as success. Tests `offlineQueue.test.ts`.
4. **Power API** — `src/features/power/api.ts`: list month data, current open run, start/stop, add/edit fuel & maintenance, receipt upload (resize to ≤1280px JPEG), settings get/update; friendly error for the open-run conflict.
5. **Power tab UI** — `PowerPage` (status coupon + Start/Stop, month stats strip, service-due, merged timeline), `FuelForm`, `MaintenanceForm` routes (`/power/fuel`, `/power/maintenance`), read-only notice for non-loggers. Tests with mocked api.
6. **Monthly summary** — `/power/summary`: month picker, totals, share to WhatsApp (Capacitor Share, wa.me fallback), PDF (lazy-loaded jsPDF; Filesystem + Share on Android, download on web).
7. **Admin settings** — generator service interval + default fuel price in Admin.
8. **Ship** — prod migration, APK build, PROGRESS.md.
