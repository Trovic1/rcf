# Stage 7 — Pilot feedback (Aniekan, 8 Oct 2026)

Branch `stage-7-feedback`. Each item: failing test first, then the change. DB changes as one new migration, dev first, then prod.

| # | Ask | Change | Test |
|---|---|---|---|
| 1 | PROGRESS links a missing plan | Point the stage-4 row at the spec/progress note instead | — |
| 2 | APK download hangs at ~4.9 MB | Links use `?download=oc-hub.apk` (Supabase adds `Content-Disposition: attachment`, which Android's downloader expects) in `APK_URL` and `latest.json` | appUpdate.test |
| 3 | Every executive is an admin (not every admin is an executive) | `is_admin()` covers role admin or executive; last-admin guard counts both; client `isAdmin(role)` everywhere `role === 'admin'` was used; promote script makes an admin | members.rls + unit |
| 4 | "Can't make it" pushes to every 500L | `send-reminders` mode `unavailable` (caller's JWT, checks their unavailability row) → all approved 500L except the caller; app calls it after marking | functions test (message) + db |
| 5 | 12+ hour generator alert to everyone | `generator_runs.long_run_alerted_at`; cron sends once per run to all approved members | functions test |
| 6 | Reminder at the moment each service starts | cron every 5 min; "starts now" push at `starts_at` (Sun 06:40, Mon/Wed 18:00, Friday meeting time) to the same people as the advance reminder; logged per event separately | functions test |
| 7 | Same announcement twice | DB refuses an identical title + body + audience within 10 minutes; app says "This announcement was already sent a few minutes ago."; "send now" uses the server clock | db + unit |
| 8 | Delete / reshuffle a published week | Confirm text says posts change and recorded attendance is removed | unit |
| 9 | OBS drop must be obvious | A request that takes > 5 s means the link is dead: drop it, reconnect, and show a red "Lost connection to OBS" banner | integration (mock freeze) + unit |
| 10 | Offline must be obvious | Offline banner under the header; Home says "You're offline"; buttons that need the internet grey out (Power logging and the OBS remote keep working) | unit |

Not doing (Aniekan's call): duty summary for executives; receipt size limit; reading versionCode from the APK.
