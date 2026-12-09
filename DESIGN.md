---
name: Edity
description: Create more. Edit less. The creator's filming corner: phones on a white desk, the shot list on sticky notes.
colors:
  desk: "#ffffff"
  desk-2: "#f6f9fb"
  n-100: "#edf2f6"
  line: "#dfe6ec"
  n-300: "#c7d1da"
  n-400: "#9aa6b2"
  muted: "#6c7783"
  ink-2: "#525c67"
  n-700: "#3a424b"
  n-800: "#262b31"
  ink: "#16191d"
  sky: "#2eb6ff"
  sky-2: "#06cdff"
  sky-deep: "#0a6fa8"
  sky-ink: "#064a72"
  sky-tint: "#e6f5ff"
  lime: "#c2ec4b"
  lime-deep: "#6f9a00"
  lime-tint: "#f1fad6"
  lime-ink: "#3f5800"
  note-sky: "#d9f1ff"
  note-lime: "#ecf8c2"
  note-ink: "#1d2a33"
  good: "#1e8456"
  good-tint: "#e5f4ec"
  bad: "#c2391b"
  bad-tint: "#fcebe6"
  warn: "#8a5a0f"
  warn-tint: "#fbf1dc"
  star: "#c98a00"
  ed-bg: "#0e1114"
  ed-panel: "#161a1f"
  ed-panel-2: "#1d2228"
  ed-line: "#2a3038"
  ed-text: "#e9eef2"
  ed-muted: "#8c97a3"
typography:
  display:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.1rem"
    fontWeight: 700
    lineHeight: 1.24
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.4rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  title:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.4
  note:
    fontFamily: "Itim, IBM Plex Sans Thai, cursive"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  tag: "4px"
  field: "12px"
  panel: "16px"
  phone: "18px"
  pill: "9999px"
spacing:
  gutter: "16px"
  gutter-sm: "24px"
  section: "80px"
  section-tight: "64px"
  container: "1240px"
components:
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.desk}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
    typography: "{typography.label}"
  button-ink-hover:
    backgroundColor: "{colors.n-700}"
  button-line:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-quiet:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-quiet-hover:
    backgroundColor: "{colors.n-100}"
    textColor: "{colors.ink}"
  button-sky:
    backgroundColor: "{colors.sky-tint}"
    textColor: "{colors.sky-ink}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.bad}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "44px"
  input-text:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0 14px"
    height: "44px"
  sample-tag:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.tag}"
    padding: "0 6px"
    height: "20px"
  note-sky:
    backgroundColor: "{colors.note-sky}"
    textColor: "{colors.note-ink}"
    typography: "{typography.note}"
    padding: "14px 14px 12px"
  note-lime:
    backgroundColor: "{colors.note-lime}"
    textColor: "{colors.note-ink}"
    typography: "{typography.note}"
    padding: "14px 14px 12px"
  note-white:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.note-ink}"
    typography: "{typography.note}"
    padding: "14px 14px 12px"
  phone-frame:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.phone}"
---

# Design System: Edity

## Overview

**Creative North Star: "The Filming Corner"**

Edity is drawn as the creator's own filming corner seen straight on: a white desk, clips standing on it at true 9:16 phone proportion, and the things that carry meaning written on sticky notes in a Thai hand. The interface is the desk, not a dashboard laid over it. Depth comes from objects resting on the surface (a soft offset shadow under phones and cards, a lighter one under notes), never from tinted panels or glows.

The system is restrained by default and lets one device do the talking: the note. Notes carry style traits, remembered habits, brief lines, and the next step of an order. Everything else is ink type on white, separated by space and hairlines. Sky marks AI work and links; ink pills are the primary action; lime is the logo's dot, kept for "you are here". The home page persuades with this desk; every other light surface (studio, templates, hire, jobs, orders, account, login) operates in the same world with fewer notes. The editor is the one dark room, a workspace for judging footage.

Thai is the primary script, so type is set for tall vowels and tone marks: generous line height, balanced headings, and phrase units held together so a line never breaks inside a word group.

**Key Characteristics:**
- White desk ground; one sky-tinted neutral ramp (n-0 to n-900), no ad-hoc grays.
- Clips as real 9:16 frames with a hairline ink ring, never device bezels.
- Sticky notes (sky, lime, white paper) with matte tape and a tilt within ±2.5°, set in Itim.
- State drawn as marks (tick, strike, folded flag, dashed ring), not colour chips.
- Pill buttons, 12px fields, 16px panels; hairline borders over fills.
- A dark editor (ed-*) as the only exception to the white desk.

## Colors

One sky-tinted neutral ramp carries the whole light UI; sky, lime and the state colours are spent sparingly against it.

### Primary
- **Desk Ink** (ink): all type, primary pill buttons, phone frame rings, the done segments of an order path, and the 2px focus outline.
- **Signal Sky** (sky, sky-2): the v14 brand blue. Marks AI work: the read sweep over a phone, the avatar ring, the editor's selection colour.
- **Deep Sky** (sky-deep): links, text-field focus border, caret colour, range-input accent, the verified badge. The readable form of sky on white.
- **Sky Ink** (sky-ink) on **Sky Wash** (sky-tint): the soft sky button and AI-status callouts in the studio.

### Secondary
- **Logo-dot Lime** (lime): the "you are here" colour. Appears as the 5px focus halo, the active-nav dot, the current step of an order path, the fill of the "now" flag mark, the hover outline that links a trait note to its region, and text selection. **Lime-deep** rings the nav dot; **lime-tint** backs the active item in the mobile bottom nav.

### Tertiary
- **Note Paper** (note-sky, note-lime, desk for white notes) with **Note Ink** (note-ink): the three sticky-note papers. Paper tone is a note property, not a state signal; the full-strength lime above is what carries state.

### Neutral
- **Desk** (desk): the page ground everywhere, cards, inputs, line buttons.
- **Desk Shade** (desk-2): row hover on lists and the empty plate behind a sample cover. The footer sits on the white desk like every other section.
- **Wash** (n-100): quiet-button hover, image placeholders, skeletons.
- **Hairline** (line): card, field and button borders; the white note's inner edge. **line-2** (n-100) is the lighter section divider.
- **Ash** (n-400): hover border on line buttons, the SampleTag's dashed edge.
- **Muted** (muted): placeholders, meta lines, inactive bottom-nav labels.
- **Second Ink** (ink-2): body copy under headings, secondary labels, nav links at rest.
- **State**: good (with good-tint) colours a done tick; bad (with bad-tint) for errors and the danger button; warn (with warn-tint) for cautions; star for review stars only.
- **Editor dark** (ed-bg, ed-panel, ed-panel-2, ed-line, ed-text, ed-muted): the editor workspace only. In the editor, lime is the accent and sky is selection.

### Named Rules
**The One Ramp Rule.** Every gray is a step of the sky-tinted n-ramp. A new gray is a defect, not a token.

**The Logo Dot Rule.** Full-strength lime means "focus, active, or current". It never fills a button, a section, a badge, or a decoration on the light surfaces.

**The Untinted Desk Rule.** Content sections sit on white and are separated by space and a line-2 hairline. No section gets a tinted band.

## Typography

**Display Font:** IBM Plex Sans Thai (with ui-sans-serif, system-ui)
**Body Font:** IBM Plex Sans Thai (weights 400, 500, 600, 700)
**Note Font:** Itim (with IBM Plex Sans Thai, cursive)

**Character:** One sober Thai-Latin sans does all the speaking; the only second voice is a handwritten face that appears on sticky-note paper and nowhere else.

### Hierarchy
- **Display** (700, 2.05rem → 2.6rem → 3.1rem, 1.24, -0.015em): the home first-viewport headline only.
- **Headline** (700, about 1.7–1.9rem mobile → 2.1–2.4rem desktop, tight, -0.01em): page h1 on Operate screens and section h2 on home.
- **Title** (600, 1.125–1.25rem): sub-section h3 and panel headings; 15–17px semibold for in-panel h2.
- **Body** (400, 1rem, 1.65; 15–17px; 52–60ch): descriptive copy in ink-2. Lead paragraphs use relaxed leading at 16–17px.
- **Label** (500, 11–13px): meta lines, captions under phones (13px), form labels (14px), SampleTag (11px). Numbers in prices, durations and step counters use tabular numerals.
- **Note** (Itim 400, 15px, snug; 17–18px for brief fields written on note paper).

### Named Rules
**The Thai Line Rule.** Body line height is 1.65. Headings balance; paragraphs, list items and definitions wrap "pretty".

**The Phrase Unit Rule.** In display and headline text, each Thai phrase unit is wrapped so it cannot break internally (whitespace-nowrap spans, or inline-block spans in the home h1).

**The One Hand Rule.** Itim is used only on note paper: notes and the note-styled brief fields. Never for headings or UI labels.

## Layout

Pages sit in a centred container of 1240px on browse and home, narrowing to 1100px on detail pages and 560–760px on single-column forms. Gutters are 16px, 24px from the small breakpoint. Home sections stack vertically with 64–80px vertical padding and a line-2 top hairline between them; asymmetric two-column grids (for example 1.05fr / 1fr, or content / 360px rail on the order room) take over at the large breakpoint.

The signature layout is the desk row: reference phone, a column of trait notes, footage phone, dimmed result phone, read left to right. On small screens it becomes a horizontally scrolling row with a compact summary strip.

Navigation is a 64px sticky header (white at 90% with backdrop blur, line-2 bottom hairline) above the medium breakpoint, and a fixed four-item bottom nav with safe-area padding below it; the footer adds bottom padding so content clears that bar. Breakpoints are Tailwind defaults (sm 640, md 768, lg 1024).

## Elevation & Depth

Depth is physical: things rest on the desk. Three shadows, all an offset plus a soft negative-spread blur in ink, give phones and cards weight without glow. Surfaces at rest are otherwise flat with hairline borders; a card gains the object shadow on hover.

### Shadow Vocabulary
- **Object** (`0 1px 1px rgb(22 25 29 / 0.06), 0 10px 24px -14px rgb(22 25 29 / 0.32)`): phones, hovered cards, small floating chips on covers.
- **Note** (`0 1px 0 rgb(22 25 29 / 0.05), 0 7px 14px -9px rgb(22 25 29 / 0.38)`): every sticky note at rest.
- **Lift** (`0 2px 3px rgb(22 25 29 / 0.08), 0 22px 40px -18px rgb(22 25 29 / 0.38)`): a note in mid-peel during the stick animation.

### Named Rules
**The Resting Object Rule.** Shadows describe an object on a desk, never a glow or a hard offset block. Panels without a physical reading stay flat with a hairline.

## Shapes

Interactive controls are pills (buttons, nav items, avatars, chips). Fields and option tiles round at 12px, info panels at 14px, cards and list frames at 16px, phone frames at 18px. The SampleTag and platform icons are near-square at 4px. Sticky notes break the system on purpose: an asymmetric corner (2px top corners, a curled 14px/6px bottom-left), a tilt, and a strip of matte translucent tape across the top edge. Clips hold their footage aspect ratio (9:16 default) and clip their content inside the frame.

## Components

### Buttons
- **Shape:** full pill; heights 36 / 44 / 52px with 14 / 20 / 28px side padding and semibold 14 / 15 / 16px text.
- **Ink (primary):** ink fill, white text; hover steps to n-700. The one primary action per area.
- **Line:** white with hairline border, ink text; hover darkens the border to n-400.
- **Quiet:** text-only in ink-2; hover fills n-100.
- **Sky:** sky-tint fill, sky-ink text; hover deepens to note-sky. Soft AI-adjacent action.
- **Danger:** white with a 30% bad border and bad text; hover bad-tint.
- **All:** 150ms colour transition, press scales to 0.98, disabled at 40% opacity.

### Inputs / Fields
- **Style:** 44px tall, white, hairline border, 12px radius, 14px side padding, 15px text, muted placeholder.
- **Focus:** border shifts to sky-deep; keyboard focus adds the global ink outline and lime halo. Caret is sky-deep.
- **Error:** a bad-coloured line of text under the field (role alert); the field itself is not recoloured.
- **Option tiles (radio cards):** 12px radius; selected gets an ink border, unselected hairline.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** white on the white desk; covers sit on n-100 placeholders.
- **Shadow Strategy:** flat with hairline at rest, object shadow on hover.
- **Internal Padding:** 14px on gig cards; lists use 16–20px row padding with desk-2 row hover.

### Chips and Tags
- **SampleTag:** a 20px dashed n-400 chip reading ตัวอย่าง in 11px ink-2. Attached to every seeded or illustrative item.
- **Habit and style chips:** pills or 6px chips on n-50 with a hairline ring, 12–13px.

### Navigation
- **Desktop:** 15px medium links in ink-2, ink on hover and when active; the active link carries a 6px lime dot centred under it.
- **Mobile:** fixed bottom bar, four items, 11px labels; the active icon sits in a lime-tint pill with a heavier stroke.

### Sticky Note (signature)
Square-ish paper in sky, lime or white, Itim 15px, note shadow, optional tape strip, tilt within ±2.5°. Used only where a note means something: a style trait, a remembered habit, a brief line, the next step of an order, or the niche on a sample creator's cover. The peel-and-stick entrance lifts the note with the lift shadow and settles it at a fresh tilt (620ms, ease-settle); it is removed under reduced motion.

### Phone Frame (signature)
A clip at its real aspect ratio: n-900 inside, 18px radius, a hairline ink ring, object shadow, 13px ink-2 caption beneath. While the AI reads a clip, a strip of light sweeps down it (1.9s loop, removed under reduced motion).

### Marks
- **Tick:** something done (good colour when it confirms success). **Strike:** blocked or cancelled. **Now:** a folded flag with lime fill for where things stand. **Wait:** a dashed ring.
- **Dash:** a 10px soft ink bar for lists of includes and deliverables, which are not done yet.
- Explainer and process steps use numerals in a 28px ringed circle or tabular-number column.

### Sample Cover
Seeded creators have no face: their cover is a note on a desk-2 plate naming their niche and handle, in a tone picked from the category.

## Do's and Don'ts

### Do:
- **Do** keep every light surface on the white desk (#ffffff) and separate sections with space and a line-2 hairline.
- **Do** reserve full-strength lime for focus, active nav and the current step; focus is always a 2px ink outline plus a 5px lime halo.
- **Do** draw state with Marks: tick for done, strike for blocked, the flag for now, the dashed ring for waiting; use Dash for includes and deliverables and numerals for explainer steps.
- **Do** attach SampleTag to every seeded or illustrative item, and give sample creators a SampleCover note instead of a face.
- **Do** keep Thai phrase units unbroken in display and headline text, and body line height at 1.65.
- **Do** show clips as 9:16 Phone frames with a hairline ring, at real proportion.

### Don't:
- **Don't** introduce a gray outside the n-ramp or a tinted background band behind a content section.
- **Don't** use lime as a fill for buttons, badges, highlights or decoration.
- **Don't** put a tick on something that is not yet done.
- **Don't** display invented usage counts, earnings, testimonials or press.
- **Don't** use emoji in UI copy, eyebrow labels above headings, or gradient text.
- **Don't** show the mascot outside the home close, and never write its internal codename in the UI.
- **Don't** use Itim outside note paper, and don't tilt a note beyond ±2.5°.
- **Don't** wrap a clip in a device bezel or float it among decorative chips.
