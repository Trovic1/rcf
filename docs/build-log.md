# Build log

One entry per change or build, newest first. Each entry says what changed, why, how it was checked
(CI run numbers, Vercel status, test results), whether an app release was published, and any follow-ups.
For longer history before this log started, see [PROGRESS.md](../PROGRESS.md) and `docs/superpowers/plans/`.

---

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
