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
| 7 | Pilot feedback | Executives are admins, "can't make it" push to 500L, 12h generator alert, "service starts now" reminder, no duplicate announcements, published-week warnings, OBS drop banner, offline banner, APK download fix | [plan](docs/superpowers/plans/2026-10-08-stage-7-feedback.md) | In progress |

## After the pilot (from the pre-launch review)

- Decide on spec §7/§8 extras never built: push to executives when someone marks "can't make it", a duty summary for executives with reminders, an alert when the generator has run 12+ hours.
- Small fixes: duplicate announcement on a retried "Send now"; warn before deleting/reshuffling a published week (attendance goes with it); warn when a reminder time is after the event; receipts bucket size/type limit; OBS request timeout for half-open Wi-Fi; Home "offline" message instead of "Awaiting roster"; publish-release should read versionCode from the APK; promote script should make an admin.

## Setup checklist (Aniekan)

- [x] Supabase projects `rcf-media-dev` and `rcf-media` created, "Confirm email" off
- [x] `.env.local` (prod) and `.env.test.local` (dev) filled in
- [x] GitHub repo created (private) + Actions secrets added
- [x] Firebase project for push notifications (Stage 3)
- [ ] OBS laptop: WebSocket server enabled + fixed IP (Stage 5) — see docs/pilot.md §6
- [ ] Back up `Documents/oc-hub-release-key/` (release signing key + password) to Google Drive

## Notes / decisions

- **Releasing an update:** push to `main` → GitHub Actions builds + signs `app-release.apk` (version `1.0.<run number>`, artifact `oc-hub-apk`) → `gh run download <run-id> -n oc-hub-apk -D dist-apk` → `node scripts/publish-release.mjs dist-apk/app-release.apk <run-number> "what's new"` (uploads to the prod `releases` bucket). Installed apps show "New version" on next open. Web: `vercel --prod`.
- **Links:** web https://oc-hub-futa.vercel.app · APK https://jmyhfaawqxeucbgdflnx.supabase.co/storage/v1/object/public/releases/oc-hub.apk?download=oc-hub.apk
- **Signing key:** `Documents/oc-hub-release-key/oc-hub-release.p12` (+ password.txt, alias.txt); also in GitHub secrets ANDROID_KEYSTORE_B64 / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS. Losing it = every phone must uninstall to update.
- **Icons:** edit `assets/icon.svg`, then `node scripts/make-icons.mjs`.

- OBS: `npm run mock-obs -- --password <pw>` runs a protocol-v5 stand-in on port 4455. App uses obs-websocket-js JSON build. APK allows cleartext ws:// for LAN.

- Dev walkthrough: `node scripts/seed-dev.mjs` seeds 10 dev members (writes git-ignored `.env.devtest.local`), then launch `rcf-devtest` (vite --mode devtest, port 5174). Never seed production.

- Reminders: `send-reminders` edge function (FCM HTTP v1) called every 15 min by pg_cron; secrets CRON_SECRET + FCM_SERVICE_ACCOUNT_B64 (Supabase), cron_secret + reminders_url (vault). Schedule script: `supabase/scripts/schedule-reminders.sql`.

- Power logging (interim): admins + 400L Power unit. Stage 3 adds whoever is on Power duty that week.
- Levels are locked after sign-up (DB-enforced). Units only exist for 400L; 100–300L rotate weekly; 500L not rostered.
- Design: "duty wallet" world (RCF navy #171032, Organizing Unit yellow #FBDB01, coupons and stamps). Contract in `.impeccable/surfaces/src-app-tsx.md`.

- Login = phone + password via synthetic email `234XXXXXXXXXX@phone.rcfmedia.app` (no SMS costs).
- APK built in GitHub Actions, so the PC needs no Android SDK.
- Stage plans are written one at a time so each reflects what was learned in the previous stage.
