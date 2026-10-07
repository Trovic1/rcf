---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/features"]
---

# Surface: RCF Media app (all screens)

Mode: Operate. Audience: RCF FUTA Organizing Unit (media) members on Android phones, mostly at home/hostel in the evening under indoor light; executives approve, roster and log. Job: know my next duty in one glance, log power entries in seconds, run OBS on site, approve members.

## Direction contract

THESIS: The semester as a duty wallet. Every duty, log entry and approval is a perforated coupon that is issued, validated by a stamp, or voided, never silently deleted. It refuses the default greeting-plus-cards dashboard.

OWN-WORLD: RCF navy #171032 shell (header, tab bar, coupon heads); coupon white #FFFFFF on cool stock #EEF0F5 ground; carbon violet #4B2E83 for every filled data figure (dates, times, hours, naira); Organizing Unit yellow #FBDB01 for primary actions, the active tab and the "yours" mark; void red #D7263D only for missed/void/destructive. Archivo condensed heavy caps for tab labels and coupon heads, Archivo extended black italic for the brand display, carbon numerals in a monospace with tabular figures. Perforation dashes and half-circle notches; tab-cap field labels; rubber stamps for state.

STORY: The member opens the app and sees their next duty coupon (service, date, unit, time, team), sees what remains this semester, reads stamped announcements, and acts with one yellow control. Executives see a count of pending sign-ups and validate them like checking tickets.

FIRST VIEWPORT: Navy header strip with the RCF FUTA wordmark left, sign-out/profile right. Below on stock ground, the next-duty coupon fills the width: a navy coupon head (SERVICE · UNIT · TIME tab caps), carbon-violet date numerals at large scale, team line, a perforated stub on the right with the countdown. Under it, remaining-duty stubs stacked. Fixed navy tab bar at bottom (Home, OBS, Power, Roster, Admin), active tab yellow.

FORM: Jet-age airline ticket wallet (dealt challenger, chosen by user over the assigned direction), translated to RCF brand colours. Seed key a33f9777.

SIGNATURE MOVE: the stamp. State changes (approved, served, swapped, void) land as an inked rubber stamp onto the coupon with a single press-in animation; nothing disappears, it cancels.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints
- Controls stay standard (buttons, inputs, selects, tabs). The world gives type, palette, density and the stamp; never a costume.
- Low-end Android: no blur/glass, transform/opacity motion, solid colours.
- Must keep all existing behaviour and test-visible labels (headings, button names, aria labels, roles).
- The RCF crest image is unavailable at usable resolution; use a redrawn RCF FUTA wordmark SVG only.
