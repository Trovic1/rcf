# Stage 3 — Roster, attendance, reminders

Executed inline, TDD per task. Supersedes spec §6 (semester pattern) with the weekly model below; confirmed with Aniekan 2026-10-07.

## Rules (confirmed)
- A roster week runs **Sunday → Wednesday**, keyed by the Sunday date. Events: Sunday service 06:40, Monday 18:00, Wednesday 18:00 (Lagos), and the **Friday unit meeting** (time set per week by an executive/admin; default in settings).
- **Everyone serves every service.** Each approved member except 500L gets a unit for the week: 400L their fixed unit; 100–300L shuffled **evenly across the four units, avoiding last week's unit**. Executives/admins can edit any assignment.
- **Northgate:** some weeks up to 4 members (usually one 500L + others, not 100L) serve at Northgate on **Sunday only**; back in their unit Mon/Wed. Picked by executives/admins. UI warns when no 500L is picked or more than 4.
- A week is a **draft** (visible to executives/admins only) until **published**; published weeks are visible to all and shareable to WhatsApp.
- **Attendance** for every event (Sun/Mon/Wed services + Friday meeting): executives/admins mark each approved member Present / Absent / Excused. Members who marked "I'm unavailable" start as Excused with their reason. Tally of absences per member.
- **Power duty:** members assigned Power in the current published week can log power entries (adds to admins + 400L Power).
- Executive powers = executives and admins (`is_executive()`).

## 3a — Roster
1. **DB** (`20261007000005_roster.sql`): settings `sunday_service_time`, `weekday_service_time`, `meeting_time`; `roster_weeks(week_start pk Sunday, status draft|published, created_by, published_by, published_at)`; `roster_assignments(week_start, member_id, unit null, northgate bool)`; `events(id, week_start, kind sunday_service|monday_service|wednesday_service|unit_meeting, starts_at)`; RLS (drafts executives-only, writes executives-only); `can_log_power()` extended with this week's Power assignment. Tests `tests/db/roster.rls.test.ts`.
2. **Shuffle + week maths** (`src/features/roster/shuffle.ts`, `weeks.ts`): `weekStartFor(date)`, `weekEvents(weekStart, times, meetingTime)`, `shuffleWeek(members, previous, rng)`, `northgateWarnings(...)`, `rosterWhatsapp(...)`. Tests.
3. **API** (`src/features/roster/api.ts`): load week (week, assignments, events), create draft week (assignments + events), update assignment, set meeting time, publish, delete draft.
4. **Roster tab UI**: week navigation; member view (my post this week + the week's events + team by unit + Northgate); executive manage mode (create/reshuffle draft, edit units, Northgate picks with warnings, Friday time, publish, share). Tests.
5. **Home next duty**: next upcoming event with my post. Tests.

## 3b — Attendance & unavailability
6. **DB**: `attendance(event_id, member_id, status absent|excused, note, marked_by, marked_at)`, `events.attendance_taken_at/by`, `unavailability(event_id, member_id, reason)`; RLS. Tests.
7. **UI**: "I'm unavailable" on my upcoming events; attendance sheet per event (executives); absence tally (Admin/Roster). Tests.

## 3c — Push reminders
8. Firebase project + `google-services.json` CI secret; Capacitor push plugin; `device_tokens`; reminder rules (Sat 20:00 → Sunday, Mon 14:00, Wed 14:00, Friday meeting); Supabase scheduled edge function. Tests for rule matching.
