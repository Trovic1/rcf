# Instructions for Claude

## Git commits and pull requests

- Never add Claude as a co-author or collaborator. Do not put `Co-Authored-By: Claude ...` (or any Claude co-author line) in commit messages.
- Do not add "Generated with Claude Code" or similar attribution lines to commits or pull request descriptions.
- Do not add Claude as a repository collaborator.
- Make commits under the repo owner's identity, not as "Claude": before committing, run
  `git config user.name "Trovic1"` and `git config user.email "157713531+Trovic1@users.noreply.github.com"`.
- Push straight to `main`. Do not create `claude/...` (or other) branches or pull requests unless the owner asks.
  Before pushing, run `npm test` and `npm run build` when app code changed, so `main` stays green.

## Build log (always)

- Every time you build, change or release anything, add an entry at the top of [docs/build-log.md](docs/build-log.md)
  in the same change: what changed and why, how it was checked (test results, GitHub Actions run numbers,
  Vercel status), whether an app release was published, and any follow-ups.
- Read `docs/build-log.md` and `PROGRESS.md` first when you need history or context.

## Project map

OC-HUB: app for the RCF FUTA media / organizing unit. React 19 + Vite + Tailwind web app, wrapped as an Android APK
with Capacitor (`org.rcf.mediahub`); iPhone/laptop users use the website. Backend is Supabase with row-level security.
Product context: `PRODUCT.md`; design system: `DESIGN.md`; history and stage table: `PROGRESS.md`;
original spec: `docs/superpowers/specs/2026-10-06-media-hub-design.md`; pilot guide: `docs/pilot.md`.

Features (`src/features/*`, routes in `src/features/shell/ShellRoutes.tsx`):
- **auth**: phone + password sign-up/in (synthetic email `234XXXXXXXXXX@phone.rcfmedia.app`), admin approval gate (`src/lib/auth/gate.ts`).
  No SMS/email, so forgotten passwords are reset by an admin (Admin → Password; executives only for organizers) via
  `send-reminders` mode `reset-password` → temporary password + `user_metadata.must_change_password` → the app forces
  "Choose a new password". Anyone can change theirs on the Member pass.
- **home**: next duty (+ add to calendar), announcements feed with unread (+ New for executives), birthdays (today + 7 days),
  bio-data on the Member pass (department, date of birth → birthday, lodge + gate) and the team directory (`/team`,
  everyone can see it), approvers' can't-make-it requests, Appearance (dark mode). Members without bio-data must fill
  it in once (`BiodataPage` gate in `App.tsx`).
- **roster**: weekly roster (Sun/Mon/Wed services, Friday unit meeting, Saturday setup at 15:00; meeting and setup are
  for everyone; executives can remove/add back any of them, move the meeting to another day, or add special services in
  "This week's services"), shuffle, random Northgate team (3: one 500L + two 200–400L), publish/share, attendance
  register, "can't make it" (needs an approver's accept/deny: members with `approves_absences`, switched on in Admin;
  only accepted ones are excused), reminder rules (morning time + optional second reminder N hours before).
- **power**: generator start/stop (with reason), fuel (receipt photo), maintenance, monthly summary (WhatsApp + PDF),
  offline queue (`src/lib/offlineQueue.ts`).
- **announcements**: compose, target units, send now or schedule; executives see read receipts and can nudge unread (1/hour).
- **equipment**: counts per unit (working / needs repair / damaged) with history; fault reports (any member, photo in private `faults` bucket; executives/admins mark fixed).
- **obs**: OBS remote over obs-websocket (Android app on church Wi-Fi only); `npm run mock-obs` for a local stand-in.
- **admin**: approve members, roles, units, generator settings.

Backend: migrations in `supabase/migrations/`; edge function `supabase/functions/send-reminders` called every 5 min by
pg_cron on prod (`supabase/scripts/schedule-reminders.sql`): reminders, "starts now", 12h generator alert, scheduled
announcements, birthdays (07:00), generator service due (10 h to go / overdue, to executives+admins), monthly power
report (1st, 08:00). Pushes go via FCM (Android app) or Web Push (website/iPhone; VAPID keys are prod secrets set by
`node scripts/make-vapid-keys.mjs`, copy in git-ignored `vapid-keys.local.json` — never regenerate casually).
Pure logic lives in `supabase/functions/_shared/*.ts` with Vitest tests; check the function with `deno check`.
Deploy order when a function needs new columns: migrations first (dev, then prod), then `functions deploy`.

Projects: dev `rcf-media-dev` (ref `smucyepuvpoliieovixa`), prod `rcf-media` (ref `jmyhfaawqxeucbgdflnx`).
Never seed or test against prod.

Build and release:
- `npm test` (Vitest), `npm run build` (tsc + vite). DB RLS tests in `tests/db` need `.env.test.local` (dev project).
- Push to `main` → `.github/workflows/android.yml` builds a signed APK (version 2: `2.0.<run number>`, versionCode = run
  number, artifact `oc-hub-apk`). The website updates on push too, so ship DB migrations BEFORE pushing app code that
  needs them.
  Vercel deploys the website from `main` automatically.
- In-app update banner (Android downloads the APK itself and opens the installer: `src/lib/inAppUpdate.ts`,
  file-opener plugin, REQUEST_INSTALL_PACKAGES; falls back to the browser link): only after publishing with `node scripts/publish-release.mjs <apk> <run-number> "notes"`
  (writes `latest.json` to the prod `releases` bucket). Publish only when app code changed.
- The owner always wants the newest app in the project folder (`code/rcf` on the PC): `publish-release.mjs` copies
  the published APK to `oc-hub-latest.apk` (+ `oc-hub-latest.txt` with the version), both git-ignored. When giving
  release steps, always include the publish step so this copy is refreshed. Delete `dist-apk/` before
  `gh run download` (it refuses to overwrite, and a stale APK would be published).
- `.github/workflows/supabase-keepalive.yml` calls `rpc/is_approved` on both Supabase projects 3 times a day so free projects don't pause
  (only successful queries count as activity; refused 401 queries did not).

## Phone Cleaner (separate app)

`storage-cleaner/` is the owner's personal Android storage cleaner (native Java, `com.trovic.phonecleaner`), not part
of OC-HUB: biggest files, hidden files, duplicates, folder sizes, per-app storage, real deletion.
`.github/workflows/storage-cleaner.yml` builds its APK (artifact `phone-cleaner-apk`) when that folder changes.
Build locally with `./gradlew assembleDebug` inside the folder (needs an Android SDK).
