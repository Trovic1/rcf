# OC-HUB (RCF FUTA Organizing Unit app) — Progress

Spec: [docs/superpowers/specs/2026-10-06-media-hub-design.md](docs/superpowers/specs/2026-10-06-media-hub-design.md)

## Stages

| # | Stage | What you get | Plan | Status |
|---|---|---|---|---|
| 1 | Foundation | Sign-up / sign-in with phone, admin approval, three roles (admin / executive / organizer), 400L-only units, locked levels, members admin, tab shell, duty-wallet design, Android APK built by GitHub Actions | [plan](docs/superpowers/plans/2026-10-06-stage-1-foundation.md) | Done |
| 2 | Power | Generator start/stop, fuel purchases (with receipt photo), maintenance, service-due indicator, monthly summary (WhatsApp + PDF), offline queue, generator settings | [plan](docs/superpowers/plans/2026-10-07-stage-2-power.md) | Done, tested on phone |
| 3 | Roster + attendance + reminders | 3a weekly roster (Sun→Wed), even shuffle w/o repeats, Northgate (Sunday, ≤4), Friday meeting, publish/share, Home next duty, Power-duty logging · 3b attendance register (present/absent/excused), record page, can't-make-it · 3c push reminders | [plan](docs/superpowers/plans/2026-10-07-stage-3-roster.md) | Done (3c tables reached prod 2026-10-08; phones can now register) |
| 4 | Announcements | Compose, target units, send now or schedule, Home feed with unread, WhatsApp share | (planned in-session; see the spec and Stage 7 notes) | Done — full-app walkthrough passed on dev, tested on phone |
| 5 | OBS remote | Mock OBS server, connect/reconnect, scenes, stream/record with hold-to-confirm, mute + meters, health strip | [plan](docs/superpowers/plans/2026-10-08-stage-5-obs.md) | Done against mock OBS — awaiting real OBS laptop |
| 6 | Polish + launch | Renamed OC-HUB, app icon + splash, signed release APK with version numbers, in-app update banner + public APK download, web on Vercel, design finish review + DESIGN.md, whole-branch code review, merged to main | [plan](docs/superpowers/plans/2026-10-08-stage-6-launch.md) | Done — pilot pending ([pilot guide](docs/pilot.md)) |
| 7 | Pilot feedback | Executives are admins, "can't make it" push to 500L, 12h generator alert, "service starts now" reminder, no duplicate announcements, published-week warnings, OBS drop banner, offline banner, APK download fix | [plan](docs/superpowers/plans/2026-10-08-stage-7-feedback.md) | Done |
| 8 | Deep bug scan + equipment | 15 verified bugs and ~10 smaller ones fixed (foreground reload, silent generator stops, lost reminders, per-member offline queue, notification permission, wrong-week roster, register, dates, OBS address errors, …); Equipment tab (counts by unit: working / needs repair / damaged, history); reason for every generator start | — | Done |
| 9 | Random Northgate | Northgate team picked at random when a week is created: 4 a week, always one 500L, at most 2 per level, no 100L, whoever has gone least first; "New Northgate team" button; warning for >2 per level. Released as 1.0.26 | — | Done |
| 10 | Special services | Admins add an extra service on any day of a roster week (e.g. a special Tuesday), with an optional name; everyone serves in their unit for that week; reminders (rule time or 3h before at the latest), "starts now", attendance, "can't make it", Home and WhatsApp share all include it | — | Done — released as 1.0.39 |
| 11 | Add duty to calendar | "Add to calendar" on Home's next duty and each upcoming roster service: Google Calendar on Android, .ics download (with a 1-hour alert) on the website/iPhone; title names the service and your post | — | Done — released as 1.0.43 |
| 12 | Dark mode | Appearance switch (System / Light / Dark) on Home's Member pass, remembered per phone; follows the phone's setting by default; same navy + yellow brand on dark stock | — | Done — released as 1.0.48 |
| 13 | OBS QR connect | "Scan OBS QR code" on the OBS Connect card (Android app): scans OBS's Show Connect Info QR (`obsws://IP:PORT/PASSWORD`) with Google's code scanner (no camera permission), fills the details and connects | — | Done — released as 1.0.48 |
| 14 | Team features | Read receipts + nudge (executives), birthdays (sign-up / Home, push on the day), report a fault (photo, push to executives/admins, mark fixed), generator service-due push, monthly power report push, reminders on the website/iPhone (Web Push) | — | Done — released as 1.0.51 |
| 15 | Password reset | "Forgot password?" help on sign-in; Admin → Password gives a temporary password (WhatsApp share), member must choose a new one at next sign-in; Change password on the Member pass | — | Done — released as 1.0.54 |
| 16 | In-app updates + remove services | Android update downloads inside OC-HUB and opens the installer (no Chrome); executives remove a service/meeting from a week (and add it back) | — | Done — released as 1.0.57 |
| 17 | Version 2 | Saturday setup (15:00, everyone); two reminders (morning + N hours before); Northgate 3 (one 500L + two 200–400L); can't-make-it needs an approver (Admin switch) to accept/deny, member told; bio-data (department, DOB, lodge + gate) required + team directory; New announcement from Home; versionName 2.0.x | — | Built; needs deploy + release |

## Decided after the pilot (8 Oct)

- Done in Stage 7: executives are admins; "can't make it" → every 500L; 12h generator alert → everyone; "starts now" push at each service; no duplicate announcements within 10 min; published-week warnings; OBS drop banner; offline banner; APK download fix.
- Not doing: executive duty summary (reminders already name your unit), receipt size limit, reading versionCode from the APK.

## Setup checklist (Aniekan)

- [x] Supabase projects `rcf-media-dev` and `rcf-media` created, "Confirm email" off
- [x] `.env.local` (prod) and `.env.test.local` (dev) filled in
- [x] GitHub repo created (private) + Actions secrets added
- [x] Firebase project for push notifications (Stage 3)
- [ ] OBS laptop: WebSocket server enabled + fixed IP (Stage 5) — see docs/pilot.md §6
- [x] Back up `Documents/oc-hub-release-key/` (release signing key + password) to Google Drive (`oc-hub-release-key-backup.zip`, 15 Oct)

## Notes / decisions

- **Releasing an update:** push to `main` → GitHub Actions builds + signs `app-release.apk` (version `1.0.<run number>`, artifact `oc-hub-apk`) → `gh run download <run-id> -n oc-hub-apk -D dist-apk` → `node scripts/publish-release.mjs dist-apk/app-release.apk <run-number> "what's new"` (uploads to the prod `releases` bucket). Installed apps show "New version" on next open. Web: `vercel --prod`.
- **Links:** web https://oc-hub-futa.vercel.app · APK https://jmyhfaawqxeucbgdflnx.supabase.co/storage/v1/object/public/releases/oc-hub.apk?download=oc-hub.apk
- **Signing key:** `Documents/oc-hub-release-key/oc-hub-release.p12` (+ password.txt, alias.txt); also in GitHub secrets ANDROID_KEYSTORE_B64 / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS. Losing it = every phone must uninstall to update.
- **Icons:** edit `assets/icon.svg`, then `node scripts/make-icons.mjs`.

- OBS: `npm run mock-obs -- --password <pw>` runs a protocol-v5 stand-in on port 4455. App uses obs-websocket-js JSON build. APK allows cleartext ws:// for LAN.

- Dev walkthrough: `node scripts/seed-dev.mjs` seeds 10 dev members (writes git-ignored `.env.devtest.local`), then launch `rcf-devtest` (vite --mode devtest, port 5174). Never seed production.

- Reminders: `send-reminders` edge function (FCM HTTP v1) called every 5 min by pg_cron (advance reminders, "starts now", 12h generator alert, scheduled announcements; 60 s pg_net timeout; a job that reaches nobody is retried next run); secrets CRON_SECRET + FCM_SERVICE_ACCOUNT_B64 (Supabase), cron_secret + reminders_url (vault). Schedule script: `supabase/scripts/schedule-reminders.sql`.

- Power logging (interim): admins + 400L Power unit. Stage 3 adds whoever is on Power duty that week.
- Levels are locked after sign-up (DB-enforced). Units only exist for 400L; 100–300L rotate weekly; 500L not rostered.
- Design: "duty wallet" world (RCF navy #171032, Organizing Unit yellow #FBDB01, coupons and stamps). Contract in `.impeccable/surfaces/src-app-tsx.md`.

- Login = phone + password via synthetic email `234XXXXXXXXXX@phone.rcfmedia.app` (no SMS costs).
- APK built in GitHub Actions, so the PC needs no Android SDK.
- Stage plans are written one at a time so each reflects what was learned in the previous stage.
