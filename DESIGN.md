---
name: OC-HUB
description: RCF FUTA Organizing Unit app. The semester as a duty wallet of perforated coupons.
colors:
  navy: "#171032"
  navy-2: "#221a4a"
  navy-3: "#2e2560"
  yellow: "#fbdb01"
  yellow-press: "#e3c500"
  coupon: "#ffffff"
  stock: "#eef0f5"
  rule: "#d5d8e3"
  ink: "#171032"
  ink-2: "#4a4766"
  carbon: "#4b2e83"
  carbon-wash: "#ece7f6"
  void: "#d7263d"
  ok: "#1f8a5b"
  on-navy: "#f4f2ff"
  on-navy-2: "#b9b3dc"
  unit-sound: "#3b74e6"
  unit-stage: "#e8622c"
  unit-multimedia: "#8a4fe0"
  unit-power: "#1f9d6b"
typography:
  display:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "2.6rem"
    fontWeight: 900
    lineHeight: 0.95
    letterSpacing: "-0.02em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "1.65rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 90"
  title:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    fontVariation: "'wdth' 90"
  body:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 750
    letterSpacing: "0.06em"
    fontVariation: "'wdth' 75"
  carbon:
    fontFamily: "Martian Mono Variable, ui-monospace, monospace"
    fontSize: "0.92rem"
    letterSpacing: "-0.01em"
    fontFeature: "'tnum', 'zero'"
rounded:
  tab: "4px"
  control: "6px"
  coupon: "14px"
spacing:
  page-x: "16px"
  coupon-x: "20px"
  stack: "20px"
  target: "44px"
components:
  button-primary:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    height: "3.25rem"
    padding: "0 1.25rem"
  button-primary-hover:
    backgroundColor: "{colors.yellow-press}"
  button-navy:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy}"
    height: "3.25rem"
  button-ghost:
    textColor: "{colors.ink}"
    height: "3.25rem"
  button-sm:
    height: "2.75rem"
    padding: "0 0.9rem"
  field-input:
    backgroundColor: "{colors.coupon}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "3.25rem"
    padding: "0 0.95rem"
  coupon:
    backgroundColor: "{colors.coupon}"
    rounded: "{rounded.coupon}"
  coupon-head:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy-2}"
    padding: "10px 16px"
  tab-bar:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.on-navy-2}"
    height: "4rem"
  tab-bar-active:
    textColor: "{colors.yellow}"
---

# Design System: OC-HUB

## Overview

**Creative North Star: "The Duty Wallet"**

Every duty, log entry, announcement and approval is a perforated coupon: white stock on a cool grey ground, with a navy head carrying its condensed-caps field labels, a dashed perforation with half-circle notches, and an inked rubber stamp when its state changes. Nothing gets silently deleted. It gets stamped Void, Stopped or Approved. The look comes from a jet-age airline ticket wallet, redone in RCF FUTA navy and Organizing Unit yellow.

Screens are dense and built for the phone first: one column, at most 36rem wide (`max-w-xl`), inside a navy shell (header strip above, fixed tab bar below). Controls stay standard (buttons, inputs, selects, tabs). The world supplies type, palette, density and the stamp, never a costume. Everything is solid colour and transform/opacity motion, with no blur and no glass, because the target is low-end Android under indoor evening light.

**Key Characteristics:**
- Navy shell, cool stock ground, white coupons.
- Condensed heavy caps for labels, extended black italic for the brand, monospace carbon-violet for every data figure.
- Chamfered (clipped-corner) buttons; rounded coupons; tab-cap labels with slanted sides.
- State shown by rubber stamps that land on the coupon.
- One yellow action per screen.

## Colors

A two-colour brand (navy and yellow) on a cool paper system, with carbon violet for data and one red reserved for failure.

### Primary
- **RCF Navy** (navy): the shell (header, tab bar), coupon heads, the navy button, the app icon ground, and the ink colour itself (ink is the same navy). navy-2 and navy-3 are deeper surfaces on navy only.
- **Organizing Unit Yellow** (yellow, pressed to yellow-press): the primary action, the active tab and its 3px top bar, and "yours" marks (the You tab-cap, the New/unread marks, the on-air scene tile).

### Secondary
- **Carbon Violet** (carbon): every filled data figure (dates, times, hours, litres, naira, phone numbers, counts), the text caret, and the focus border on fields. Carbon Wash (carbon-wash) is its tint for focus halos, neutral placement tags and quiet hover fills.

### Tertiary
- **Void Red** (void): missed, void, live/on-air danger, destructive actions and field errors. Nothing else.
- **Ledger Green** (ok): positive stamps (Approved, Running, Sent, Today, Taken, Published) and healthy meters.
- **Unit ribbons** (unit-sound, unit-stage, unit-multimedia, unit-power): only on UnitRibbon tab-caps, where they mark a 400L member's fixed unit. Never use them as general accents.

### Neutral
- **Coupon White** (coupon): coupon stock and field backgrounds.
- **Cool Stock** (stock): the page ground, and the fill of the perforation notches.
- **Ruling Grey** (rule): perforation dashes, field borders, scrollbars.
- **Ink / Ink-2** (ink, ink-2): body text and secondary text/labels on white.
- **On-Navy / On-Navy-2** (on-navy, on-navy-2): text on navy, tinted toward the navy hue. on-navy-2 is the default for coupon-head labels and idle tabs.

### Named Rules
**The One Yellow Rule.** On white stock, yellow means only "act here" (the primary button) or "this is yours / new / active". Never use it as decoration or a status colour. On navy, yellow is the shell's single highlight: the active tab, or one figure or link in a coupon head's right slot.

**The Carbon Figure Rule.** If a value is a number, date or time, set it in carbon (mono, tabular, slashed zero, violet). Words stay in Archivo ink.

**The Red Means Failure Rule.** Use void red only for missed, void, live-danger, destructive and error states.

## Typography

**Display / Body Font:** Archivo Variable (width axis 75–125%, with system-ui)
**Data Font:** Martian Mono Variable (with ui-monospace)

**Character:** One variable family stretched three ways (condensed caps for labels, 90% width for headings, extended black italic for the brand), plus a mono for figures, like a ticket's printed numerals.

### Hierarchy
- **Display** (900 italic, 125% width, 2.6rem, 0.95): brand voice only, i.e. the "OC-HUB." mark on auth screens and the wordmark.
- **Headline** (800, 90% width, about 1.5–1.75rem, tight): one page h1 per screen, set at 1.65rem.
- **Title** (700–800, 90% width, 1.125–1.35rem): section h2s, coupon titles, names on the member pass.
- **Body** (400–600, 1rem, with 0.95rem for coupon footnotes): copy and coupon values (semibold).
- **Label** (750, 75% width, uppercase, 0.06em tracking, 0.75rem): tab labels, coupon-head labels, field labels, tab-caps. Buttons use the same caps at 0.95rem (0.8rem small) with 0.08em tracking.
- **Carbon** (mono, tabular, 0.75–1.05rem): data figures, sized to their context.

### Named Rules
**The 0.75 Floor Rule.** Never set caps text (labels, tab-caps, stamps, uppercase mono strings) below 0.75rem.

**The No Display Creep Rule.** Keep the extended black italic for the brand. Page titles use 90% width at 800, not display.

## Layout

There is a single column: `main` is 36rem max, centred, with 16px side padding, 20px top padding and 8rem bottom padding to clear the fixed tab bar. Safe-area insets pad the header and tab bar. Page sections stack at a 20px gap (`gap-5`). A coupon body uses 20px horizontal padding (16px top, 20px bottom). A coupon head uses 16px × 10px. The footer stub below a perforation uses 20px × 12–16px. Coupon fields sit in small grids (for example a 1.5fr/1fr/1fr Date-Time-Post row), and every grid column is `minmax(0, …)` so values can wrap. Auth screens use a 28rem column under a tall navy band, and the coupon rides up over the band by -4rem.

**The 44 Rule.** Every touch target is at least 44px: `min-h-11` / `size-11` / `h-11`, small buttons at 2.75rem, normal buttons and fields at 3.25rem, tabs at 4rem. A link in a coupon head gets `min-h-11` with a negative margin, so the head doesn't grow.

**The Wrap Not Clip Rule.** Coupon values wrap (`break-words`). Truncation is opt-in per field (`truncate`), only for values where a cut is harmless.

## Elevation & Depth

Depth here is paper lying on a table: coupons have a soft lift and everything else is flat. The navy shell and stock ground carry no shadow.

### Shadow Vocabulary
- **Coupon lift** (`0 1px 0 rgb(23 16 50 / 0.06), 0 8px 24px -12px rgb(23 16 50 / 0.28)`): every coupon, including coupon-styled tiles and the push banner.
- **Focus ring** (3px yellow outline, 2px offset, plus a 5px navy halo): every focusable element, so it reads on both white and navy.

### Named Rules
**The Paper Only Rule.** Only coupons cast shadows. No glows, no blur, no stacked elevations.

## Shapes

- **Coupons:** generously rounded (14px). The perforation is a 2px dashed rule inset 14px, with 22px half-circle notches cut in the ground colour at both edges (navy notches inside `.on-navy`).
- **Buttons:** square with chamfered corners, top-left and bottom-right clipped (10px, or 7px on small buttons), via clip-path.
- **Tab-caps:** trapezoids (6px slanted sides), 0.75rem caps.
- **Fields and small controls:** 6px rounded (`rounded-md`).
- **Stamps:** 6px rounded with a 3px border in the tone colour, rotated -8°, multiply blend and a mottled ink mask.
- **App icon:** a yellow ticket (32px radius on 1024) with notched sides, a dashed stub line and navy "OC" on a navy ground. It is the coupon silhouette at icon scale.

## Components

### Buttons
Chunky, chamfered and pressable.
- **Shape:** clipped corners (10px; 7px small). Caps label at 0.08em tracking. Never wrap.
- **Primary:** yellow on navy, 3.25rem tall. One per screen.
- **Navy:** navy with on-navy text for strong secondary actions.
- **Ghost:** transparent, with a 2px outline in currentColor. Two diagonal gradient strokes redraw the edge across the clipped corners, which clip-path would otherwise cut out of the inset border. Keep `--chamfer` in step with the clip size (10px, or 7px with small).
- **Small:** 2.75rem tall, 0.8rem label.
- **States:** hover darkens primary to yellow-press. Press nudges `translateY(1px) scale(0.99)` (120ms, expo-out). Disabled is 45% opacity. The browser's file-picker button is dressed as a small navy control (2.75rem).

### Hold-to-confirm
Stream and record start/stop use HoldButton: a full-width button that acts only after a 1.2s hold (pointer, Space or Enter). A fill sweeps across left to right while it's held (navy/20 on yellow, white/25 on navy or void), the label reads "Keep holding…", and releasing early cancels. Tones: primary, danger (void) and navy.

### Coupons (cards)
- **Structure:** CouponHead (navy, caps labels in on-navy-2, an optional right slot for one carbon figure, caps tag or link), then the body of CouponFields (0.75rem caps label in ink-2 over a 1rem semibold value), then an optional Perforation and footer stub (status line plus stamp).
- **Corner / Background / Shadow:** 14px, white, coupon lift.
- Use a coupon for anything that is issued (duty, log entry, member, announcement, report). Use plain h2 + list only for supporting lists.

### Stamps
The signature move. State lands on the coupon as a stamp, never as a coloured badge: Awaiting/Draft/Scheduled/Not yet issued (carbon), Void/Live (void), Approved/Running/Sent/Today/Taken/Published (ok), Stopped/Off air (navy). `press` plays a single 420ms press-in (scale 1.9 to 0.96 to 1) only for a change that just happened. Reduced motion skips it. Size is at least 0.75rem.

### Tab-caps and Unit ribbons
A trapezoid caps tag. A UnitRibbon is white on the unit colour for a fixed unit, or carbon on carbon-wash for rotating/anywhere placements. Yellow tab-caps mark You/New. A navy tab-cap with a yellow label marks Northgate.

### Inputs / Fields
- **Style:** white field, 2px rule border, 6px radius, 3.25rem tall, 1.05rem medium text. Field wraps it with a 0.75rem caps label above and an error/hint line below (wired to `aria-describedby`).
- **Focus:** the border turns carbon, with a 3px carbon-wash halo.
- **Error:** void border via `aria-invalid`, and void error text.
- **Select:** custom two-gradient chevron, 2.25rem right padding.

### Navigation
- **Header:** navy, 56px, wordmark left (28px tall), caps profile/sign-out control right (44px).
- **Tab bar:** fixed navy, equal-width tabs 64px tall, icon over a 0.75rem caps label. Idle tabs are on-navy-2. The active tab is yellow, with a 3px yellow bar on top. Tabs are Home, OBS, Power, Roster, plus Admin for executives.
- **PeriodSwitcher:** the one week/month stepper (Roster, Attendance, Power report). Two 44px chevron buttons around a carbon label. Don't build another.

### Banners
- **UpdateBanner:** a full-width yellow strip above the header. Text is semibold navy. Actions are 44px caps (Later, plus a navy Download link with yellow text).
- **PushBanner:** a coupon dropped from the top with a 2px yellow border and the stamp-press entrance. A navy icon tile with a yellow glyph sits beside the title and body.

## Do's and Don'ts

### Do:
- **Do** issue new content as a coupon: navy head, caps fields, perforation, stamp stub.
- **Do** set every number, date and time in carbon.
- **Do** keep every touch target at least 44px (`min-h-11`, `size-11`, `.btn-sm` 2.75rem).
- **Do** let coupon values wrap. Opt into `truncate` deliberately.
- **Do** show state with a Stamp (awaiting, stopped, live, approved, void), and press it only for the change that just happened.
- **Do** use HoldButton (1.2s) for anything that starts or stops a stream or recording.
- **Do** use PeriodSwitcher for every week/month step.
- **Do** keep motion to transform and opacity, and honour reduced motion.

### Don't:
- **Don't** use yellow on white stock for anything but the primary action or a yours/new/active mark. Don't put two yellow buttons on one screen.
- **Don't** set caps text below 0.75rem.
- **Don't** delete or hide a cancelled item. Stamp it Void.
- **Don't** use void red for anything but failure, missed, destructive or live-danger.
- **Don't** add blur, glass, gradients-as-decoration or shadows on anything that isn't a coupon.
- **Don't** use the extended black italic display for page titles or anything but the brand mark.
- **Don't** use unit colours outside UnitRibbon.
