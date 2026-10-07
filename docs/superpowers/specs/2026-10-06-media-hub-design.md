# RCF Media Hub — Design Spec

Date: 2026-10-06
Status: Draft, awaiting review

## 1. Purpose

One installable app for the church media department (Sound, Stage, Multimedia, Power) that:

1. Lets organizers control OBS (the streaming software) from their phones during service.
2. Tracks generator run hours, fuel purchases and maintenance, so fuel spending can be reported to leadership.
3. Puts the semester duty roster online and reminds people before their duty, so nobody misses it.
4. Lets executives write and send their own announcements to the team.

### Success criteria

- An organizer can switch OBS scenes, mute sources and start/stop the stream from their phone on the church Wi-Fi.
- A monthly report of generator hours, fuel used and money spent can be produced in one tap.
- Everyone on duty receives a push reminder before their service (at times executives set), and the roster can be shared to the media WhatsApp group in one tap.
- Executives can compose an announcement and push it to the whole team or specific units.

### Out of scope

- Order-of-service / run-sheet tools (the media team does not control the order of service).
- Equipment inventory.
- Lyrics and scripture display (EasyWorship already covers this).
- Controlling OBS from outside the church network (possible phase 2, see §9).
- Automatic posting into WhatsApp groups (needs the paid WhatsApp Business API).

## 2. Users and roles

| Role | Who | Permissions |
|---|---|---|
| Organizer | Every approved media team member | View roster and announcements, receive reminders, use OBS remote, mark "I'm unavailable" on own duty. Log generator runs / fuel / maintenance **only while on Power duty that week** (edit own entries within 24 hours) |
| Executive | The two 500L executives | Everything above, plus compose and send announcements and roster reminders to the group, create and edit the roster, adjust the weekly shuffle, handle swaps and removals |
| Admin | Aniekan (the media admin) plus anyone an admin promotes | Everything above, plus approve/reject sign-ups, deactivate members, change units and levels, promote/demote organizers, executives and admins, log power entries at any time, edit or delete any log entry, set reminder schedules and settings |

_Revised 2026-10-07: three levels replace the original two; power logging restricted to admins + that week's Power unit._

- Anyone can sign up with name, phone number, password and level. **Only 400L members choose a unit** (their fixed place: Sound, Stage, Multimedia or Power). 100–300L members have no fixed unit (they rotate weekly, see §6); 500L members are not on the roster.
- New accounts are **Pending** and cannot use the app until an admin approves them. At least one approved admin must always exist.
- Login is phone number + password. No SMS codes, to avoid per-message costs.
- The first admin account is Aniekan Victory, created during setup.
- Permissions are enforced in the database (row-level security), not only in the UI.

## 3. Platform and architecture

- **Frontend:** React + TypeScript web app (Vite), mobile-first.
- **Android:** the same web app packaged as an APK with Capacitor.
- **Web:** the same build deployed to Vercel for iPhone and laptop users.
- **Backend:** Supabase (Postgres database, auth, storage for receipt photos, scheduled jobs, edge functions). Free tier.
- **Push notifications:** Firebase Cloud Messaging via the Capacitor push-notifications plugin (Android APK). Web push is not required for v1.
- **OBS control:** `obs-websocket-js` talking directly to OBS WebSocket v5 on the local network.

### OBS and secure-origin constraint

Browsers block a secure (https) page from opening an unsecured `ws://` connection to a local-network device. Therefore:

- **OBS remote works in the Android APK** (Capacitor configured to allow the local `ws://` connection).
- On the Vercel web version, the OBS tab shows a short note that OBS control is only available in the Android app.

## 4. Screens

Bottom tab bar: **Home · OBS · Power · Roster**. Executives also see **Admin**.

### 4.1 Home
- Today's and tomorrow's duties for each unit; the signed-in user's own duties highlighted.
- Generator status: running or stopped (and since when), hours since last service, latest fuel purchase.
- Announcements feed: latest announcements, newest first, with unread ones highlighted.
- "Share to WhatsApp" button: builds the next service's roster message and opens the WhatsApp share sheet.

### 4.2 OBS
- Connection setup: OBS laptop IP, port (default 4455) and password, saved on the device. One-tap reconnect.
- Scene buttons, loaded live from OBS; the active scene is highlighted.
- Start/stop stream and start/stop recording. Starting asks for confirmation; ending the stream requires press-and-hold.
- Mute/unmute for each audio input, with live level meters.
- Health strip: live/offline, live duration, dropped frames.

### 4.3 Power
- Generator **Start** / **Stop** buttons. Records the time and who tapped it; run hours are calculated automatically.
- Fuel purchase form: date, litres, cost, bought by (defaults to the current user), optional receipt photo.
- Maintenance form: date, type (oil change / servicing / repair), cost, notes. Generator hours at that time are filled in automatically.
- "Next service due in X hours" indicator, based on the service interval in settings.
- Monthly summary: total run hours, fuel litres, fuel cost, maintenance cost. Share as WhatsApp text or PDF.
- History list of runs, purchases and maintenance, filterable by month.

### 4.4 Roster
- This week's duties, plus a full semester view.
- Filters: by unit, or "Just me".
- Organizers: "I'm unavailable" on their own upcoming duty, with an optional reason. This notifies executives.
- Executives: create a semester, define a weekly pattern, edit any duty, reassign or remove people.

### 4.5 Admin (executives only)
- Pending sign-ups: approve or reject.
- Members: change unit or level, promote to or demote from executive, deactivate.
- Announcements: compose (title, message, audience = everyone or selected units), send now or schedule for a date/time, optionally share to WhatsApp. Edit or delete; scheduled ones can be cancelled before they go out.
- Reminder schedule: for each service day, when the duty reminder goes out (see §7). Each rule can be switched on or off.
- Settings: generator service interval in hours, default fuel price per litre.

## 5. Data model

| Table | Key fields |
|---|---|
| `members` | id (= auth user id), full_name, phone (unique), unit (sound / stage / multimedia / power; required for 400L, empty otherwise), level (100–500), role (organizer / executive / admin), status (pending / approved / deactivated), created_at |
| `semesters` | id, name, start_date, end_date, is_current |
| `roster_patterns` | id, semester_id, weekday (sun / mon / wed), service_name, unit, member_id |
| `duties` | id, semester_id, date, service_name, unit, member_id, unavailable (bool), unavailable_reason, updated_by |
| `generator_runs` | id, started_at, stopped_at (nullable), started_by, stopped_by, notes, client_id |
| `fuel_purchases` | id, purchased_at, litres, cost, bought_by, receipt_path, created_by, client_id |
| `maintenance` | id, done_at, type, cost, notes, generator_hours, created_by, client_id |
| `reminder_rules` | id, service_weekday (sun / mon / wed), send_offset_days (0 = same day, 1 = day before), send_time, enabled, last_sent_date |
| `announcements` | id, title, body, audience (all or list of units), send_at, sent_at (nullable), created_by, created_at |
| `announcement_reads` | announcement_id, member_id, read_at |
| `settings` | single row: service_interval_hours, fuel_price_per_litre |
| `device_tokens` | id, member_id, fcm_token, platform, updated_at |

Rules:
- Run hours are calculated from started_at and stopped_at.
- Only one generator run may be open (stopped_at is null) at a time. This is enforced by a partial unique index.
- `client_id` is a UUID generated on the phone, so entries queued offline are not inserted twice when they sync.
- Organizers may update or delete their own log rows only within 24 hours of creation. Executives may change any row.

## 6. Roster workflow

1. An executive creates a semester (name, start and end dates).
2. The executive defines a weekly pattern: for each service day (Sunday, Monday, Wednesday) and unit, who is on duty.
3. "Generate duties" copies the pattern onto every matching date in the semester. Re-generating only fills dates that have no duties yet; manual edits are never overwritten.
4. One-off services (special programmes) are added as individual dated duties with a custom service name.
5. Swaps and removals are executive-only. Organizers flag "I'm unavailable" and executives reassign.
6. **Who is rostered:** 400L members always serve in their fixed unit. 500L members are not rostered. 100–300L members are **shuffled weekly**: each week the app spreads them randomly and evenly across the four units; a member keeps the same unit for that week's Sunday, Monday and Wednesday services. An executive or admin can adjust the shuffle before publishing the week.

## 7. Reminders

- Reminders follow **reminder rules** that executives edit. Defaults (all times Africa/Lagos; services start 18:00 on weekdays):

| Service day | Default send time |
|---|---|
| Sunday | Saturday 20:00 (day before) |
| Monday | Monday 14:00 (same day) |
| Wednesday | Wednesday 14:00 (same day) |

- Executives can change the time, switch between same day and day before, or turn a rule off (e.g. until the roster goes live for the semester).
- A Supabase scheduled job runs every 15 minutes. For each enabled rule whose send time has passed today and whose `last_sent_date` is not today, it sends that rule's reminder and stamps `last_sent_date`, so nothing is sent twice.
- Each reminder:
  - sends a push notification to each member on duty for that service, e.g. "You're on Sound for Wednesday Service, 6pm today";
  - sends executives a summary, e.g. "Wednesday Service: 8 on duty across 4 units", plus any unfilled or "unavailable" duties.
- One-off special programmes do not get automatic reminders in v1; executives send an announcement instead.
- **Announcements:** the same scheduled job sends any announcement whose `send_at` has passed and `sent_at` is empty, as a push to its audience, then stamps `sent_at`. "Send now" sends immediately.
- When an organizer marks a duty unavailable, executives get an immediate push.
- A generator run that has been open for more than 12 hours triggers an executive alert.
- WhatsApp: the Home and Roster screens build a formatted message and open the system share sheet, for example:

```
📋 Media Roster – Sun 11 Oct (Sunday Service)
🔊 Sound: Tunde, Ada
🎥 Multimedia: Chidi
🎤 Stage: Grace
⚡ Power: Emeka
```

## 8. Error handling

- **OBS disconnects:** red "Disconnected" banner, automatic retry with backoff, and controls disabled until reconnected.
- **Accidental stream end:** confirm dialog on start; press-and-hold to end.
- **Offline logging:** generator start/stop, fuel and maintenance entries are saved locally with their real timestamp and synced automatically when the connection returns. The UI shows a "pending sync" badge.
- **Double generator start:** the second user sees "Already started by <name> at <time>".
- **Forgotten generator stop:** executive alert after 12 hours open; an executive can set the correct stop time.
- **Pending or deactivated accounts:** they can sign in but only see a "waiting for approval" or "account deactivated" screen. Database rules block all data access.

## 9. Possible phase 2 (not in v1)

- Remote OBS control from off-site via a small relay app on the OBS laptop.
- Web push for iPhone users who add the web app to their home screen.
- iOS app build.

## 10. Testing

- **Unit tests (Vitest):** run-hour and monthly totals, service-due calculation, pattern-to-duties generation (including not overwriting manual edits), WhatsApp message formatting, reminder rule matching (same day vs day before, no double-send), announcement audience filtering and scheduled sending.
- **Database rule tests:** organizer vs executive vs pending permissions, the 24-hour edit window, the single-open-run constraint.
- **OBS without a local OBS install:** the developer PC cannot run OBS for testing, so development uses a **mock OBS WebSocket server** (a small script that mimics scenes, inputs, mute and stream status). Unit tests also run against it. Final OBS verification happens on the church OBS laptop over the church Wi-Fi.
- **APK:** installed on Aniekan's Android phone to verify push notifications, announcements and the OBS connection (the OBS connection is first tested against the mock server running on the developer PC over the same Wi-Fi).
- **Pilot:** 2–3 organizers trial the app on a midweek service before full rollout.

## 11. Setup notes for the church

- On the OBS laptop: OBS 28 or newer, then Tools → WebSocket Server Settings → enable, and set a password.
- In the router: reserve a fixed IP for the OBS laptop.
- Install the APK on organizers' Android phones (sideloaded; "install unknown apps" must be allowed once).
