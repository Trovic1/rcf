# Build log

One entry per change or build, newest first. Each entry says what changed, why, how it was checked
(CI run numbers, Vercel status, test results), whether an app release was published, and any follow-ups.
For longer history before this log started, see [PROGRESS.md](../PROGRESS.md) and `docs/superpowers/plans/`.

---

## 2026-11-17 — Downloaded APKs are named with their version

**Why:** the owner wants the installed file easy to find in Files; downloads were always saved as `oc-hub.apk`.

**Changes**
- `scripts/publish-release.mjs`: `latest.json` url ends `?download=OC-HUB-<version>.apk` (e.g. `OC-HUB-2.0.65.apk`).
- `src/ui/GetAppLink.tsx` (website "Get the Android app"): links to the newest version's own file from `latest.json`
  (so it downloads as `OC-HUB-2.0.65.apk`); falls back to the fixed `oc-hub.apk` link until that's loaded.
- Live `latest.json` for 2.0.65 re-uploaded with the versioned name (same APK); server answers
  `Content-Disposition: attachment; filename=OC-HUB-2.0.65.apk`.

**Checks:** `npm test` 364 passed (1 new: the link switches to the versioned file). `npm run build`: OK.

**App release:** none needed (website-only change; the in-app updater reads `latest.json`).

## 2026-11-17 — Version 2

**Why:** feedback from the team (owner's notes): Saturday setup, two reminders a day, Northgate of 3, approval for
"can't make it", members' bio-data, adding announcements from Home. The owner asked to call this version 2.

**Decisions (asked):** Northgate's two others may share a level (any 200–400L); approvers are chosen with an Admin
switch (owner turns it on for Arinze Gideon and Owolabi Gideon, not himself); bio-data is required (existing members
fill it in once); everyone can see bio-data.

**Changes**
- Migrations `20261117000001_setup_kind.sql` (enum `setup`) and `20261117000002_v2.sql`: `settings.setup_time` 15:00;
  `reminder_rules.hours_before` + `setup` rule (10:00, 3 h before) + new defaults where untouched (Mon/Wed/special 10:00
  + 5 h before, meeting 10:00 + 5 h, Sunday unchanged at Sat 20:00); `reminder2_log`; `members.approves_absences` +
  `is_absence_approver()`; `unavailability.status/decided_by/decided_at/decision_note` (old rows accepted; inserts must
  be pending; approvers can read); bio-data `members.department/dob/lodge/gate` (checks), DOB sets the birthday
  (trigger), `set_my_biodata()`, sign-up trigger stores bio-data.
- Reminders (`_shared/reminders.ts`): setup worded for everyone; `secondMoment`/`dueSecondReminders`/
  `secondReminderMessage` (not before 06:00 Lagos, not within an hour of the first); approver and decision messages.
- `send-reminders`: second-reminder part (`reminder2_log`); "can't make it" asks the approvers (not every 500L);
  mode `absence-decision` (approvers only, not their own, only pending; tells the member).
- App: Saturday setup in new weeks ("Add back Setup" for this week), time cards for meeting and setup (keep their
  day), Reminders page "And again N hours before"; Northgate 3; request status on roster rows (waiting / Excused ✓ /
  denied + note); approvers' "Can't make it: requests" card on Home (Accept / Deny with note); Admin switch
  "Approves can't make it" (admins); register pre-fills Excused only for accepted requests; bio-data at sign-up
  (replaces the birthday picker), `BiodataPage` once for existing members, Member pass bio-data + Edit, Team directory
  `/team`; "+ New" announcement on Home for executives; versionName `2.0.<run>` (build.gradle, publish script).

**Checks**
- `npm test`: 363 passed (new/updated: Northgate 3, five-event week, setup + second reminders incl. night and gap
  rules, approver/decision messages, approval flow UI, Admin switch, bio-data validation/screens/directory).
  `npm run build`: OK. `deno check`: clean.
- Migrations: all 19 applied to a fresh local Postgres 16; checked new reminder defaults, sign-up with bio-data (bad
  gate refused), DOB → birthday incl. 29 Feb, `set_my_biodata` (missing field / bad gate refused), one setup per week,
  requests start pending and can't be self-accepted or updated by members, approvers (non-executive) can read them.

**Deploy order (the website updates on push and needs the new columns):** migrations dev → prod, then
`send-reminders`, then push to `main`, then publish the APK as 2.0.<run>.

**Deployed 2026-11-17 from this cloud session at the owner's request ("deploy version 2"):**
1. Migrations via the Supabase Management API SQL endpoint (`POST /v1/projects/<ref>/database/query`; the CLI's
   `db push` can't reach port 5432 from the cloud sandbox), dev then prod, each recorded in
   `supabase_migrations.schema_migrations` (version, name, statements) so `db push` from the PC skips them. Checked
   rules, member columns and functions on both.
2. Prod reminder rules had been changed by hand (Mon/Wed 16:00, meeting 14:00, Sunday 22:00): set Mon/Wed/meeting to
   10:00 so the morning + "5 h before" pair works as asked; Sunday left at 22:00 the night before.
3. `send-reminders` deployed (`--use-api`); new `absence-decision` mode answers; the 20:05 pg_cron run returned 200
   with the new `remindedAgain` part and no problems (`net._http_response`).
4. Pushed 346b9f7 → Android run #65 (id 44164861547) green; Vercel success; website bundle has the v2 screens.
5. **App release:** published **2.0.65** (run #65), same three uploads as `publish-release.mjs`; `latest.json`
   versionCode 65 and both APKs 5,790,199 bytes. PC copy `oc-hub-latest.apk` stays older until a release from the PC.

**Follow-ups:** owner turns on "Approves can't make it" for Arinze Gideon and Owolabi Gideon (Admin); add Setup to the
current week (Roster → Manage roster → Add back Setup); members complete bio-data on next open.

## 2026-11-17 — Unit meeting on another day

**Why:** this week's unit meeting was on Tuesday, not Friday. The owner added it as a special service, so everyone got
"you're on <unit>" duty reminders for what was a meeting.

**Changes**
- Roster → This week's services → **Add a special service or meeting**: choose **Special service** or **Unit
  meeting**. A unit meeting has no name field and defaults to the meeting time; if the week already has a unit meeting
  it is moved to the chosen day/time (with a confirm), otherwise one is added (`kind = unit_meeting`). So reminders,
  "starts now", Home ("Everyone") and the roster word it as a meeting for all members. No migration (still one
  meeting a week).
- The meeting-time card now shows the meeting's own day ("Unit meeting · TUE 17 NOV") and keeps that day when the
  time is edited (before, it always wrote Friday, which would have moved a Tuesday meeting back to Friday).
- Reminders (`_shared/reminders.ts`): unit meetings, like special services, get their reminder at the rule time or 3 h
  before the start, whichever is earlier (a Friday 17:00 meeting is unchanged at 12:00).

**Checks**
- `npm test`: 346 passed (4 new: meeting moves this week's meeting / is added when none; Friday meeting reminder
  unchanged; Tuesday morning meeting reminded 3 h before, worded as a meeting). `npm run build`: OK. `deno check`: clean.
- GitHub Actions Android run #62 (7c8a993, id 44113528135): green. Vercel: success (the roster change is live on the
  website).

**Deployed / released 2026-11-17 from this cloud session at the owner's request:** `send-reminders` deployed to
prod (`--use-api`); 1.0.62 (run #62) published with the same three uploads as `publish-release.mjs`; checked
`latest.json` (versionCode 62) and both APKs 5,788,346 bytes. PC copy `oc-hub-latest.apk` stays older until the next
release from the PC.

## 2026-11-14 — Phone Cleaner (new, separate app in `storage-cleaner/`)

**Why:** the owner's phone is full (movies and other files from Telegram etc.) and asked for an app that shows the
largest files, hidden files and everything else on opening, and really deletes what is picked. It is a personal
tool, not part of OC-HUB; the owner chose to keep it as a folder in this repo.

**Changes**
- `storage-cleaner/`: a small native Android app (plain Java, one activity, `com.trovic.phonecleaner`, minSdk 26,
  target 34; only dependency `androidx.core` for FileProvider). Scans shared storage (and an SD card) when opened.
  Tabs with totals: Biggest files, Videos, Telegram, WhatsApp, Downloads, Hidden, Photos, Audio, Installers & zips,
  Duplicates (same size + same sampled content; the oldest copy is kept off the list), Folders (browser sorted by
  size; a whole folder can be ticked), Apps (app / data / cache per app via usage access; a tap opens Android's
  storage page for that app). Ticked items are deleted for good after one confirmation; "View" opens a file first.
- Needs "All files access" (asked on first open) and, for the Apps tab, "Usage access".
- Limit set by Android 11+: no app can read or delete other apps' private folders (`Android/data`, where Telegram
  keeps its cache). Those show up as sizes in Apps, and are cleared from Android's page or inside Telegram.
- `.github/workflows/storage-cleaner.yml`: builds a signed APK (artifact `phone-cleaner-apk`) only when
  `storage-cleaner/` changes. OC-HUB's code, workflow and release flow are untouched.

**Checks**
- `./gradlew assembleDebug` in the cloud session: builds (APK 2.0 MB). Not run on a phone or emulator yet (no
  emulator in the session): the first real test is on the owner's phone.
- No OC-HUB app code changed, so `npm test` / `npm run build` were not needed.
- GitHub Actions "Phone Cleaner APK" run #1 (f12f8ca, id 43537027694): green, signed APK in artifact
  `phone-cleaner-apk`.

**App release:** none for OC-HUB. The debug-signed Phone Cleaner APK from this session was sent to the owner.

**Follow-ups:** a CI-built APK is signed with the release key, so installing it over the debug-signed one needs an
uninstall first (the app stores nothing, so nothing is lost).

## 2026-11-13 — Update inside the app; remove a service or meeting from a week

**Why:** the owner asked (1) for updates to happen inside the app instead of through Chrome, and (2) to delete a
unit meeting or service that isn't happening (there was no unit meeting today and it couldn't be removed).

**Changes**
- In-app update: `@capawesome-team/capacitor-file-opener@7.0.1` (MIT) + `REQUEST_INSTALL_PACKAGES` in the manifest.
  `src/lib/inAppUpdate.ts` downloads the APK into the app cache (`Filesystem.downloadFile` with progress) and opens it
  with Android's installer through the app's existing FileProvider (`cache-path`). The update bar on Android now says
  **Update to 1.0.x**, shows "Downloading… 42%", then "Tap Update on the next screen"; if anything fails it shows the
  old **Download** link (browser). Android still asks to confirm the install, and once to allow OC-HUB to install
  updates; a sideloaded app can't update silently. Phones on 1.0.54 or older update to this version the old way.
- Roster: `SpecialServices` became `WeekServices` ("This week's services"): every event of the week with a remove
  button (warning when published: off everyone's roster, no reminders, its attendance/"can't make it" go too), "Add
  back <service>" for removed regular ones at their usual time, and "Add a special service" as before.
  `api.deleteEvent()` (any kind; checks a row was really deleted) replaces `deleteSpecialService()`; `restoreEvent()`.
  No migration: executives could already delete events (RLS), and reminder/attendance rows cascade.
- WhatsApp roster text leaves out removed services/meeting.

**Checks**
- `npm test`: 342 passed (7 new: in-app update + fallback, remove with warning / cancel, add back, organizers can't,
  WhatsApp without removed ones). `npm run build`: OK. `npx cap sync android`: plugin added.
- GitHub Actions Android run #57 (7f0a088, id 43522687060): green, APK 5.8 MB with the file-opener plugin and
  REQUEST_INSTALL_PACKAGES. Vercel: success (roster removal is live on the website).

**App release:** published 1.0.57 (run #57) on 2026-11-13 from this cloud session at the owner's request (owner
away from the PC), same three uploads as `publish-release.mjs`; checked `latest.json` (versionCode 57) and both APKs
5,788,056 bytes. The PC copy `oc-hub-latest.apk` stays older until the next release from the PC.

## 2026-11-13 — Password reset

**Why:** a member forgot their password. Sign-in is phone + password with no SMS or real email, so the usual
"email me a reset link" can't work; an admin has to reset it.

**Changes**
- `supabase/functions/_shared/accounts.ts`: `resetRefusal()` (admins reset anyone but themselves; executives only
  organizers, so they can't take over an admin; not deactivated members), `tempPassword()` (10 unbiased random chars
  without look-alikes, e.g. `k7mq2-9xtbe`).
- `send-reminders` mode `reset-password` {member_id}: checks the caller, then `auth.admin.updateUserById` with the
  temporary password and `user_metadata.must_change_password = true`. No database migration needed.
- App: sign-in "Forgot password?" explains to ask an admin; Admin → member card → **Password** (confirm) shows the
  temporary password + "Send on WhatsApp"; `App.tsx` shows **Choose a new password** (`SetNewPasswordPage`) until the
  member sets their own (`supabase.auth.updateUser`, clears the flag); Member pass → Password → **Change**.

**Checks**
- `npm test`: 335 passed (9 new: reset rules, temporary passwords incl. unbiased sampling, forced new-password screen,
  Member pass change, Admin reset for admin vs executive, sign-in help). `npm run build`: OK. `deno check`: clean.

**Deploy:** `git pull`, `npx supabase functions deploy send-reminders --remote=jmyhfaawqxeucbgdflnx`, then publish the
APK. Until the APK is out, admins can reset from the website (Admin tab), which updates by itself.

- GitHub Actions Android run #54 (8f2e816, id 43518973222): green. Vercel: success.

**Deployed 2026-11-13 from this cloud session** (owner away from the PC): a Supabase access token was saved as a
network secret for api.supabase.com on the owner's personal cloud environment (owner may revoke it at
supabase.com/dashboard/account/tokens). `supabase functions deploy send-reminders --remote=jmyhfaawqxeucbgdflnx
--use-api --yes` (live function answers the new `reset-password` mode). **App release:** published 1.0.54 (run #54) by
the same three uploads as `publish-release.mjs` (versioned APK, `latest.json`, `oc-hub.apk`); checked versionCode 54
and both APKs 5,786,421 bytes. Follow-up: the PC copy `oc-hub-latest.apk` is still 1.0.51 until the next release
from the PC (or download the APK link).

## 2026-11-11 — Read receipts, birthdays, fault reports, service/monthly pushes, iPhone reminders

**Why:** the owner picked all six remaining features from the list, to ship together ("no mistakes").

**Changes**
- Migration `20261111000003_receipts_birthdays_faults_alerts_webpush.sql`:
  - read receipts: executives may read `announcement_reads` and `announcement_recipients`; `announcements.nudged_at`.
  - birthdays: `members.birth_month/birth_day` (both or neither, real dates, 29 Feb allowed), `set_my_birthday()`
    (members can't update their own row), sign-up trigger stores it, `birthday_log` (one push per member per year).
  - faults: `fault_reports` (+ trigger stamping fixed_by/fixed_at and freezing the report text), RLS (approved read +
    report as themselves; executives/admins update/delete), private `faults` bucket (own folder uploads).
  - `service_alert_log` (cycle = last oil change/servicing, stage soon/overdue), `monthly_report_log` (YYYY-MM).
  - web push: `device_tokens.web_p256dh/web_auth` (+ check), `claim_web_push()`.
- `supabase/functions/_shared/alerts.ts`: birthdays (Lagos day, 29 Feb → 28 Feb in other years, from 07:00), service
  due (same maths as the Power screen; warn at ≤10 h, then overdue), monthly report (1st from 08:00, previous month,
  same totals as the Power screen), nudge/fault messages.
- `supabase/functions/_shared/webpush.ts`: Web Push sender (RFC 8291 aes128gcm + RFC 8292 VAPID, Web Crypto only).
- `send-reminders`: sends to `web` tokens via Web Push (skipped until VAPID keys are set); new modes `vapid-key`,
  `nudge` (executives; claim 1/hour; gives the hour back if nobody could be reached), `fault` (reporter only; once);
  cron parts `birthdays`, `service`, `report` (each claimed in its log, released if nothing got through).
- App: Announcements → "Read by X of Y", names not read yet, "Remind N"; sign-up birthday + Home "Birthdays" card +
  Member pass "Birthday" (`src/lib/birthday.ts`, `src/ui/BirthdayPicker.tsx`); Equipment → "Fault" button, report
  form (`/equipment/fault`, photo), Faults list (Mark fixed / Reopen, photo link); website: `public/sw.js` (shows
  pushes, opens the right page on tap, no caching), `src/lib/webPush.ts`, `WebPushPrompt` (Turn on reminders /
  iPhone "Add to Home Screen" hint; "Not now" hides it a week); sign-out unlinks the browser.
- `scripts/make-vapid-keys.mjs`: makes the VAPID keys, sets them as prod secrets, keeps a git-ignored copy; refuses to
  run twice (new keys would switch off every subscribed phone) unless `--force`.
- `src/lib/photo.ts`: photo downscale shared by receipts and fault photos.
- Dev dependency `http_ece` (Mozilla's reference Web Push encryption) — tests only.

**Checks**
- `npm test`: 326 passed (53 new): alerts incl. parity with `src/features/power/calc.ts` for service and monthly
  totals; Web Push decrypted with `http_ece` and the VAPID JWT verified with Node crypto; birthday, read-receipt,
  fault and website-reminder screens. `npm run build`: OK. `deno check` of `send-reminders`: clean.
- Migrations: all 17 applied to a fresh local Postgres 16; checked sign-up birthdays (29 Feb ok, 30 Feb refused),
  `set_my_birthday` (valid/invalid/half/anon), receipts visibility (executive vs organizer), faults (report, can't
  report as fixed / for someone else / while pending, organizer can't fix, admin fix stamps and can't rewrite text,
  reopen clears), `claim_web_push` (https only, approved only, keys required), fault photo folder rule.
- Looked at Home (birthdays, reminders prompt), Announcements (receipts), Equipment (faults) and the fault form in
  light and dark (Playwright, sample data).
- Not possible here: a live run of the function against Supabase (PostgREST download blocked), real pushes to an
  iPhone. Check after deploy (below).

**Deploy (owner, on the PC, in this order — the function reads the new columns)**
1. `git pull origin main`
2. `npx supabase db push --remote` (dev), then `npx supabase link --project-ref jmyhfaawqxeucbgdflnx`,
   `npx supabase db push --remote` (prod), `npx supabase link --project-ref smucyepuvpoliieovixa`.
3. `node scripts/make-vapid-keys.mjs` (once; back up `vapid-keys.local.json`).
4. `npx supabase functions deploy send-reminders --remote=jmyhfaawqxeucbgdflnx`
5. Publish the APK (steps below once CI is green).

- GitHub Actions Android run #51 (5677e52, id 43014358544): green, APK 5.8 MB. Vercel: success.

**Deployed 2026-11-11:** migration applied to dev and prod; VAPID secrets set on prod by `make-vapid-keys.mjs`
(owner backed up `vapid-keys.local.json`); `send-reminders` deployed (live `vapid-key` answers with the new key);
`/sw.js` served by Vercel. **App release:** published 1.0.51 (run #51); `latest.json` checked (versionCode 51).
Follow-ups: try on phones (birthday, fault push, nudge, iPhone Home Screen reminders). Note: npm echoes the
`secrets set` command, so the private key shows in the terminal; harmless alone, don't share screenshots of it.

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

**App release:** published 1.0.48 (run #48) on 2026-11-11, notes "Dark mode and OBS QR connect"; `latest.json` checked (versionCode 48), APK downloads (5.8 MB); copy saved on the PC as `oc-hub-latest.apk`.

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
