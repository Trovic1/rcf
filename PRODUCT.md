# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(React web app, shipped to Android as a Capacitor APK and to iPhone/laptop users as a website. One custom design language across both; not native Material or iOS styling.)

## Users

The media department of Redeemed Christian Fellowship (RCF), a university church fellowship in Nigeria. Members are students (100L–500L) serving across four units: Sound, Stage, Multimedia and Power.

- **Organizers:** every media team member. They check their duties, use the OBS remote, and log generator runs and fuel when they are on Power duty that week.
- **Executives:** the two 500L executives. They send announcements and reminders to the group and manage the roster.
- **Admins:** Aniekan (media admin) and anyone an admin promotes. They approve members, assign roles and units, and handle all logs and settings.
- **Units:** 400L members have a fixed unit (Sound, Stage, Multimedia, Power). 100–300L members rotate weekly between units. 500L members are not on the roster.

The app is used mostly **at home or in the hostel**, e.g. checking tomorrow's roster or reading an announcement the evening before service. Some use happens on site: the OBS remote during service, and generator or fuel logging.

## Product Purpose

One app for the whole media department that replaces scattered WhatsApp messages and paper:

1. Tells each member when they are on duty, with reminders before Sunday (Saturday night) and before Monday/Wednesday services (2pm; services start at 6pm).
2. Tracks generator run hours, fuel purchases and maintenance, so fuel spending can be reported to church leadership.
3. Lets executives send announcements to the whole team or specific units.
4. Lets organizers control OBS (scenes, stream, mute) from their phones on the church Wi-Fi.

Success means nobody misses a duty, fuel spending can be accounted for in one tap, and the stream can be run from a phone.

## Positioning

Built by and for this specific media team: their four units, three service days, generator, and approval chain. It is not a generic church-management or rota product.

## Operating Context

- Semester roster, set at the start of each semester; services on Sunday, Monday and Wednesday, plus special programmes.
- The team already coordinates in a WhatsApp group; the app shares rosters and announcements into it rather than replacing it.
- EasyWorship handles lyrics and scripture (out of scope). OBS on a church laptop handles streaming.
- Power often goes out; a generator is run for services. Internet can drop when the router loses power.

## Capabilities and Constraints

- Phone number + password login (no SMS); new sign-ups wait for executive approval.
- Supabase backend with row-level security; organizer edits to logs allowed for 24 hours only.
- Push notifications on Android; WhatsApp share for rosters and announcements.
- OBS control works only in the Android APK on the church Wi-Fi.
- Stages: 1 Foundation (built), 2 Power, 3 Roster + reminders, 4 Announcements, 5 OBS remote, 6 Polish + launch.

## Brand Commitments

- Name: **Redeemed Christian Fellowship (RCF)**; on-screen name **RCF Media**.
- RCF has an official **logo and colours** that the app must use. Files are still to be provided by Aniekan; until then the visual world must leave room for them, not invent a competing brand.

## Evidence on Hand

- No logo or colour files in the repo yet.
- No real member data beyond the first executive account. Do not fabricate testimonials, member counts or statistics.

## Product Principles

1. **The next duty is the headline.** Every member should know when they next serve within a second of opening the app.
2. **Accountability without friction.** Logging fuel or a generator run must take seconds, but every entry records who and when.
3. **Fits the WhatsApp habit.** Share into the group the team already reads instead of competing with it.
4. **Executives steer, organizers act.** Admin power is visible only to those who hold it.
