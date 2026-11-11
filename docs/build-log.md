# Build log

One entry per change or build, newest first. Each entry says what changed, why, how it was checked
(CI run numbers, Vercel status, test results), whether an app release was published, and any follow-ups.
For longer history before this log started, see [PROGRESS.md](../PROGRESS.md) and `docs/superpowers/plans/`.

---

## 2026-11-11 — OBS: connect by scanning the QR code

**Why:** owner asked to scan the OBS WebSocket connect QR instead of typing the laptop's IP, port and password.

**Changes**
- `@capacitor-mlkit/barcode-scanning@7.5.0` (Capacitor 7). Uses `scan()`, Google's code scanner from Play services:
  no CAMERA permission needed. `AndroidManifest.xml` gets `com.google.mlkit.vision.DEPENDENCIES = barcode_ui` so
  Play services downloads the scanner module at install; `npx cap sync android` added the plugin to
  `capacitor.build.gradle` / `capacitor.settings.gradle`.
- `src/features/obs/obsQr.ts`: `parseObsQr()` reads `obsws://IP:PORT/PASSWORD` (no password when OBS auth is off;
  password kept exactly; port defaults to 4455).
- `src/features/obs/scanQr.ts`: `scanQrCode()` → code / cancelled / preparing (module still downloading: starts the
  install and asks to try again) / unavailable (e.g. no Play services).
- OBS → Connect card: **Scan OBS QR code** button (Android app only) with a hint where the QR is in OBS; a good scan
  fills the fields, saves them and connects straight away; a non-OBS QR explains where to find the right one.

**Checks**
- `npm test`: 285 passed (9 new: QR parsing and the scan button flows). `npm run build`: OK. `npx cap sync android`: OK.
- The native scanner can only be tried on a phone: check after release (first scan may say "getting the scanner
  ready" while Play services downloads it).
- Android run #47 (faf3e6c) green, plugin present in the APK, but the APK grew 4.9 MB → 27 MB: ML Kit's bundled
  barcode model (`libbarhopper_v3.so` for 4 ABIs, ~20 MB). Fix: `android/build.gradle` substitutes
  `com.google.mlkit:barcode-scanning` with the same API from Play services
  (`com.google.android.gms:play-services-mlkit-barcode-scanning:18.3.1`). Android run #48 (efa8248, id 43009868231)
  green: APK 5.8 MB, no `libbarhopper`, scanner plugin + `GmsBarcodeScanning` + `barcode_ui` meta-data present.
  Vercel: success.

**App release:** needed (dark mode + OBS QR, run #48) — pending: `Remove-Item -Recurse -Force dist-apk`,
`gh run download 43009868231 -n oc-hub-apk -D dist-apk`,
`node scripts/publish-release.mjs dist-apk/app-release.apk 48 "Dark mode and OBS QR connect"`.

## 2026-11-11 — Dark mode

**Why:** picked from the feature list, for night-time use in the hostel.

**Changes**
- `src/lib/theme.ts`: preference `system | light | dark` in localStorage `rcf.theme` (System = removed), applied as
  `<html data-theme>`; follows the phone's dark-mode switch while on System. `index.html` sets it before the first
  paint (no light flash); `main.tsx` calls `initTheme()`.
- `src/index.css`: `:root[data-theme="dark"]` overrides the paper/text tokens (coupon #1c1742, stock #0b0918,
  rule, ink, ink-2, carbon, carbon-wash, void, ok) and sets `color-scheme: dark`; navy and yellow stay the same.
  Stamps drop `mix-blend-mode: multiply` in dark (it hid them); coupon shadow tuned.
- Hard-coded colours that wouldn't flip changed to tokens: `text-navy` on light chips → `text-ink` (Stamp navy
  tone, OBS mute, roster warnings, Power reason chips/log icons, Equipment +/−), `bg-white` → `bg-coupon`
  (Equipment filter, PeriodSwitcher hover, attendance options); offline bar fixed to its old #4a4766.
- `src/ui/ThemeSwitch.tsx`: Appearance row (System / Light / Dark) at the bottom of Home's Member pass.

**Checks**
- `npm test`: 276 passed (3 new theme tests). `npm run build`: OK.
- Looked at sign-in, Home, Roster (with a special service) and Power in light and dark in Chromium (Playwright,
  sample data): readable, brand colours intact, light mode unchanged.

**App release:** shipped together with the OBS QR scanner (run #48).

## 2026-11-11 — Add duty to calendar; newest APK kept in the project folder

**Why:** picked from the feature list: one tap to put a duty in your phone's calendar. The owner also asked to
always have the latest app in `code/rcf`.

**Changes**
- `src/lib/calendar.ts`: `googleCalendarUrl()`, `icsFile()` (one VEVENT, UID per event so re-adding updates it,
  alert 1 hour before, CRLF, escaped text), `addToCalendar()` (Android app → Google Calendar "new event" link via
  an outside link, which Capacitor hands to Android like the update banner's download; website → `.ics` download).
- `src/features/roster/dutyCalendar.ts`: `postLabel()` (shared with Home) and `dutyCalendarItem()`: title
  "Sunday Service · Sound" / "Thanksgiving Service · Power" / "Unit Meeting"; 3 hours long, 2 for the meeting.
- "Add to calendar" button on Home's next duty and on every upcoming service in Roster → My post.
- `scripts/publish-release.mjs`: after publishing, copies the APK to `oc-hub-latest.apk` and writes
  `oc-hub-latest.txt` (version, time, notes) in the project folder; both git-ignored. Rule added to `CLAUDE.md`.

**Checks**
- `npm test`: 273 passed (8 new: Google link, .ics, duty titles/posts/lengths, Home and Roster buttons).
- `npm run build`: OK. Not tried on a phone yet: the Android hand-off of the Google Calendar link and the iPhone
  .ics import should be checked on real devices after release.
- GitHub Actions Android run #43 (id 43004742537, commit 61b0da2): green, APK `1.0.43`. Vercel: success.

**App release:** published 1.0.43 (Android run #43) on 2026-11-11, notes "Add your duties to your calendar"; `latest.json` checked (versionCode 43). Copy saved on the PC as `oc-hub-latest.apk`.

## 2026-11-11 — Special services on any day

**Why:** some weeks have an extra service on a non-service day (e.g. a special Tuesday). Admins asked to add one
to the roster week; people should serve in the units they already have that week, like Monday and Wednesday.
Friday (unit meeting) and Saturday (set-up) stay "everyone comes" days, not rostered services.

**Changes**
- Migrations `20261111000001_special_service_kind.sql` (new `special_service` event kind; separate file because a
  new enum value can't be used in the transaction that adds it) and `20261111000002_special_services.sql`:
  `events.title` (optional, 1–60 chars), several specials per week allowed (regular kinds still once a week),
  a special must fall inside its Sunday–Saturday week (Lagos), reminder rule row (same day 14:00).
- Roster → Manage roster → **Special services** card (`src/features/roster/SpecialServices.tsx`): pick a day of
  the week (defaults to today), start time (defaults to the weekday service time), optional name; remove with a
  warning that its attendance and "can't make it" notes go too. Executives/admins only (existing RLS).
- Names show everywhere via `eventLabel()` (Home next duty, roster event rows, attendance). WhatsApp share lists
  specials ("✨ *Thanksgiving Service:* Tue 18:00 (same units)"); Northgate people show the days they serve in
  their unit, e.g. "(Mon, Tue, Wed)", on the Team card and in WhatsApp.
- Reminders (`supabase/functions/_shared/reminders.ts`, `send-reminders`): specials use their name; the
  reminder goes at the rule time or 3 hours before the start, whichever is earlier (so a morning special still
  gets one). Northgate is Sunday only, so on specials they're told their unit.

**Checks**
- `npm test`: 265 passed (8 new: reminder timing/messages, WhatsApp text, add/remove/show in the roster screen).
- `npm run build`: OK.
- Migrations: all 16 applied cleanly to a local Postgres 16 (with Supabase stand-ins); checked several specials
  per week OK, second Sunday service rejected, special outside its week rejected, blank name rejected,
  admin can insert a special and an organizer is refused by RLS.
- GitHub Actions Android run #39 (commit 92aa368): green, signed APK `1.0.39`. Vercel: success.

**Deploy (owner, on the PC, in this order)**
1. `npx supabase db push` against dev, then prod (adds the kind, column and rules).
2. `npx supabase functions deploy send-reminders --project-ref jmyhfaawqxeucbgdflnx` (reminders know specials).
3. `gh run download <run id of #39> -n oc-hub-apk -D dist-apk` then
   `node scripts/publish-release.mjs dist-apk/app-release.apk 39 "Special services on any day"` so phones get the update.
The website (Vercel) updates by itself; until step 1 is done, adding a special shows a database error and nothing
else changes.

**Deployed 2026-11-11 (owner's PC, supabase CLI 3.1.0, needs `--remote`):** both migrations applied to dev and
prod; `send-reminders` deployed to prod. Keep-alive afterwards: DEV and PROD HTTP 200.

**App release:** published 1.0.39 (Android run #39) on 2026-11-11, notes "Special services on any day". Checked: `latest.json` has versionCode 39 and `oc-hub-1.0.39.apk` downloads (4.9 MB).

## 2026-10-30 — Keep-alive fix: successful queries, 3 times a day

**Why:** `rcf-media-dev` was paused again on 29 Oct 09:11 although the keep-alive ran green on 25 and 28 Oct.
Supabase counts "sufficient user database activity" (a few requests a day); the old ping was refused by RLS
(HTTP 401, 42501), which evidently does not count, and every 3 days was too rare.

**Changes**
- `.github/workflows/supabase-keepalive.yml`: now `POST /rest/v1/rpc/is_approved` (anon may execute it; runs a
  real query on `members`, returns 200 `false`, no data exposed). Schedule `17 */8 * * *` (3 times a day).
  Only HTTP 200 counts as success; one failing project no longer stops the other from being pinged.
- `CLAUDE.md` project map updated.

**Checks:** keep-alive run 41052049603 stopped at DEV (curl exit 6: a paused project's host doesn't resolve) →
fixed so one unreachable project doesn't stop the other. Run 41052097501: PROD HTTP 200 `false` (new ping works);
DEV HTTP 000 because it is still paused (run marked failed on purpose). Dev restored by hand; run 41053119253: DEV and PROD both HTTP 200 `false` (green).

**App release:** none (workflow and docs only).

## 2026-10-22 — Push straight to main

- `CLAUDE.md`: new rule to push straight to `main` (no `claude/...` branches or PRs unless asked), running
  `npm test` and `npm run build` first when app code changed.
- Docs only; no app release.

## 2026-10-22 — Supabase keep-alive, commit rules, build log

**Why:** the free-tier dev project `rcf-media-dev` (ref `smucyepuvpoliieovixa`) was auto-paused after 7 idle days.
It was restored by hand from the Supabase dashboard (free).

**Changes**
- `.github/workflows/supabase-keepalive.yml` (PR #1, #2): every 3 days at 06:17 UTC (and on demand from the
  Actions tab) runs `GET /rest/v1/members?select=id&limit=1` against each project.
  - Secrets: `DEV_SUPABASE_URL`, `DEV_SUPABASE_ANON_KEY`, `PROD_SUPABASE_URL`, `PROD_SUPABASE_ANON_KEY`.
  - The URL secret may end in `/rest/v1/`; the workflow strips it.
  - Expected reply is HTTP 401 `42501 permission denied for table members` (RLS blocks anon). That still reaches
    Postgres, so it counts as activity and is treated as success. Fails only on no response, 5xx, or a `PGRST*` error.
  - Prod already has DB activity every 5 min from the `send-reminders` pg_cron job, so for prod this is a backup.
- `CLAUDE.md` (PR #3): commit rules (no Claude co-author/attribution, commit as Trovic1) and the build-log rule.
  Removed `CLAUDE.md` from `.gitignore` so cloud sessions can read it.
- Rewrote the three commits above on `main` to drop Claude co-author lines (force-push; file contents unchanged,
  tree identical to before).
- Added this log and a project map in `CLAUDE.md`.

**Checks**
- Keep-alive runs: #1–#3 failed while fixing (404 PGRST125 doubled `/rest/v1`, then 401 treated as failure);
  #4–#6 green. #6 pinged both DEV and PROD (both HTTP 401 42501, expected).
- Android APK runs #30, #31, #32 on `main`: all green (tests, web build, signed APK, signature check).
- Vercel status on `main` head: success.

**App release:** none needed. No app code changed (only workflow, docs and `.gitignore`), so no new APK was
published and installed apps show no update banner.
