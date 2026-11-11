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
- **home**: next duty, announcements feed with unread.
- **roster**: weekly roster (Sun/Mon/Wed + Friday meeting), shuffle, random Northgate team, publish/share,
  attendance register, "can't make it", reminder rules.
- **power**: generator start/stop (with reason), fuel (receipt photo), maintenance, monthly summary (WhatsApp + PDF),
  offline queue (`src/lib/offlineQueue.ts`).
- **announcements**: compose, target units, send now or schedule.
- **equipment**: counts per unit (working / needs repair / damaged) with history.
- **obs**: OBS remote over obs-websocket (Android app on church Wi-Fi only); `npm run mock-obs` for a local stand-in.
- **admin**: approve members, roles, units, generator settings.

Backend: migrations in `supabase/migrations/`; edge function `supabase/functions/send-reminders` (FCM pushes) called
every 5 min by pg_cron on prod (`supabase/scripts/schedule-reminders.sql`).

Projects: dev `rcf-media-dev` (ref `smucyepuvpoliieovixa`), prod `rcf-media` (ref `jmyhfaawqxeucbgdflnx`).
Never seed or test against prod.

Build and release:
- `npm test` (Vitest), `npm run build` (tsc + vite). DB RLS tests in `tests/db` need `.env.test.local` (dev project).
- Push to `main` → `.github/workflows/android.yml` builds a signed APK (`1.0.<run number>`, artifact `oc-hub-apk`).
  Vercel deploys the website from `main` automatically.
- In-app update banner: only after publishing with `node scripts/publish-release.mjs <apk> <run-number> "notes"`
  (writes `latest.json` to the prod `releases` bucket). Publish only when app code changed.
- The owner always wants the newest app in the project folder (`code/rcf` on the PC): `publish-release.mjs` copies
  the published APK to `oc-hub-latest.apk` (+ `oc-hub-latest.txt` with the version), both git-ignored. When giving
  release steps, always include the publish step so this copy is refreshed. Delete `dist-apk/` before
  `gh run download` (it refuses to overwrite, and a stale APK would be published).
- `.github/workflows/supabase-keepalive.yml` calls `rpc/is_approved` on both Supabase projects 3 times a day so free projects don't pause
  (only successful queries count as activity; refused 401 queries did not).
