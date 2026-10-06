# RCF Media Hub — Progress

Spec: [docs/superpowers/specs/2026-10-06-media-hub-design.md](docs/superpowers/specs/2026-10-06-media-hub-design.md)

## Stages

| # | Stage | What you get | Plan | Status |
|---|---|---|---|---|
| 1 | Foundation | Sign-up / sign-in with phone, executive approval, members admin, tab shell, Android APK built by GitHub Actions | [plan](docs/superpowers/plans/2026-10-06-stage-1-foundation.md) | Planned |
| 2 | Power | Generator start/stop, fuel purchases (with receipt photo), maintenance, service-due indicator, monthly summary (WhatsApp + PDF), offline queue | To write | — |
| 3 | Roster + reminders | Semesters, weekly pattern → duties, "I'm unavailable", executive reassign, WhatsApp roster share, push notifications (FCM), editable reminder rules (Sat 20:00 / Mon 14:00 / Wed 14:00) | To write | — |
| 4 | Announcements | Compose, target units, send now or schedule, Home feed with unread, WhatsApp share | To write | — |
| 5 | OBS remote | Mock OBS server, connect/reconnect, scenes, stream/record with safe confirms, mute + meters, health strip | To write | — |
| 6 | Polish + launch | Visual polish pass, Vercel deploy for iPhone users, signed release APK, pilot on a midweek service | To write | — |

## Setup checklist (Aniekan)

- [ ] Supabase projects `rcf-media-dev` and `rcf-media` created, "Confirm email" off
- [ ] `.env.local` (prod) and `.env.test.local` (dev) filled in
- [ ] GitHub repo created (private) + Actions secrets added
- [ ] Firebase project for push notifications (Stage 3)
- [ ] OBS laptop: WebSocket server enabled + fixed IP in router (Stage 5)

## Notes / decisions

- Login = phone + password via synthetic email `234XXXXXXXXXX@phone.rcfmedia.app` (no SMS costs).
- APK built in GitHub Actions, so the PC needs no Android SDK.
- Stage plans are written one at a time so each reflects what was learned in the previous stage.
