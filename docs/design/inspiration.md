# RCF Media — UI inspiration notes (2026-10-07)

Gathered from documentation, store listings and curated sites (text only; Mobbin returned 403, no screenshots viewed).

## By app area

| Area | Reference | Pattern to borrow |
|---|---|---|
| Home | Flighty (Apple Design Award 2023) — developer.apple.com/news/?id=970ncww4 | One hero card with the single most important thing + countdown; "boringly obvious" signage clarity |
| Home (exec) | Deputy "Today" — help.deputy.com | Tappable counts row (e.g. "Sunday: 12/14 confirmed · 2 gaps") |
| Home | Connecteam — help.connecteam.com | Upcoming-duty widget on top of the feed |
| Roster | Planning Center Services (church volunteers) — help.planningcenter.com | Pending vs Confirmed sections; decline with replacement; blockout dates |
| Roster | Connecteam "Only Me" | Mine / Everyone segmented control; list grouped by date |
| Roster (exec) | Deputy schedule | Draft then "Publish" button only when drafts exist |
| Power | Fuelio — fuel.io | One merged timeline (runs, fuel, maintenance) with type icons; totals on top; monthly bar chart |
| OBS | OBS Blade (open source) — github.com/Kounex/obs_blade | Health strip on top, scene grid, audio meters with one-tap mute |
| OBS | Elgato Stream Deck Mobile | Big square keys; one oversized critical button |
| OBS | OBS Controller (iOS) | Hide risky scenes; hold-to-confirm |
| Announcements | Deputy / Connecteam feeds | Pinned post, unread dot, unit tag chips |
| Admin | Connecteam admin | Approval queue cards; count badge on Admin tab |

## Style sources
- styles.refero.design: Linear ("midnight precision instrument"), teenage engineering ("industrial catalogue").
- component.gallery: segmented control, badge, empty state, toast, list.

## Cross-cutting principles
1. One hero per screen.
2. 48dp+ touch targets; big hold-to-confirm controls for critical actions.
3. Date-grouped lists over grids on small screens.
4. Low-end Android: solid colours (no blur/glass), transform-only motion, cached data with "updated" stamp, skeletons, tiny SVG charts.
5. 16px+ body, tabular numbers for times / ₦ / litres, status as colour + label.
