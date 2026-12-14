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
  viz-1: "#257de0"
  viz-2: "#f47230"
  ed-bg: "#edf2f6"
  ed-panel: "#ffffff"
  ed-panel-2: "#f6f9fb"
  ed-line: "#dfe6ec"
  ed-text: "#16191d"
  ed-muted: "#525c67"
  ed-accent: "#0a6fa8"
  ed-select: "#0a6fa8"
typography:
  display:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.875rem"
    fontWeight: 700
    lineHeight: 1.22
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 700
    lineHeight: 1.26
    letterSpacing: "-0.01em"
  title:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "IBM Plex Sans Thai, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.6
  note:
    fontFamily: "Itim, IBM Plex Sans Thai, cursive"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  tag: "4px"
  tile: "8px"
  field: "12px"
  panel: "16px"
  phone: "16px"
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

The system is restrained by default and lets one device do the talking: the note. Notes carry style traits, remembered habits, brief lines, and the next step of an order. Everything else is ink type on white, separated by space and hairlines. Sky marks AI work and links; ink pills are the primary action; lime is the logo's dot, kept for "you are here". The home page persuades with this desk; every other light surface (studio, templates, hire, jobs, orders, account, login) operates in the same world with fewer notes. The editor is the same bright desk set up as a workbench: white panels on a desk-shade ground, with the footage and the dark video clips as the only dark objects, so the eye goes to the picture. Its layout follows the conventions editors already know (library upper left, player centre, inspector right, timeline with its own toolbar below); the colour, type, icons and wording are Edity's own. docs/EDITOR.md lists every tool and where it lives.

Thai is the primary script, so type is set for tall vowels and tone marks: generous line height, balanced headings, and phrase units held together so a line never breaks inside a word group.

**Key Characteristics:**
- White desk ground; one sky-tinted neutral ramp (n-0 to n-900), no ad-hoc grays.
- Clips as real 9:16 frames with a hairline ink ring, never device bezels.
- Sticky notes (sky, lime, white paper) with matte tape and a tilt within ±2.5°, set in Itim.
- State drawn as marks (tick, strike, folded flag, dashed ring), not colour chips.
- Pill buttons, 12px fields, 16px panels; hairline borders over fills.
- A bright editor (ed-*): white panels on the n-100 desk shade. Deep sky marks what is selected or switched on; ink is the one primary action (export); the lime dot marks the current tab, the current library category and the playhead.

## Colors

One sky-tinted neutral ramp carries the whole light UI; sky, lime and the state colours are spent sparingly against it.

### Primary
- **Desk Ink** (ink): all type, primary pill buttons, phone frame rings, the done segments of an order path, and the 2px focus outline.
- **Signal Sky** (sky, sky-2): the v14 brand blue. Marks AI work: the read sweep over a phone, the avatar ring. In the editor its readable form, deep sky, is the selection ring and the switched-on state of a tool.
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
- **Editor workbench** (ed-bg, ed-panel, ed-panel-2, ed-line, ed-text, ed-muted, ed-accent, ed-select): aliases of the same ramp for the editor only (ground n-100, panels white, wells n-50, lines n-200, text n-900, secondary text n-600, accent and selection deep sky). A switched-on tool is sky-ink on sky-tint; the current tab and library category carry the lime dot; the playhead is an ink line under a lime head. Timeline clips are told apart by tint and by icon together: video n-800 with a film icon, picture n-700, sound sky-tint with a note, text lime-tint, sticker warn-tint, effect lilac. The video canvas and the full-screen backdrop stay dark, because they are footage, not interface.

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
One scale, set in `@theme` in `globals.css` and used by its Tailwind names. Nothing on a page uses a size in between, and no interface text is smaller than 12px.

| Step | Size / line height | Used for |
|---|---|---|
| `text-4xl` | 46 / 1.22 | the home headline from `lg`, and nothing else |
| `text-3xl` | 34 / 1.26 | page h1 on public pages, big section h2 on the home page |
| `text-2xl` | 28 / 1.3 | page h1 on a phone and in the workspaces, section h2 |
| `text-xl` | 22 / 1.4 | section h2 inside a working page, prices |
| `text-lg` | 18 / 1.5 | lead paragraphs, h3, dialog titles |
| `text-base` | 16 / 1.65 | body, buttons, fields, names in a list |
| `text-sm` | 14 / 1.6 | help under a field, facts, meta lines |
| `text-xs` | 12 / 1.5 | tags, chart axes, the editor's dense labels |

- Body copy is ink-2 and at most 46 to 60 characters wide. Numbers in prices, durations and counts use tabular numerals.
- **Note** (Itim 400, 15px, snug; 17 to 18px for brief fields written on note paper) sits outside the scale.
- A label is a step smaller in the body face, sentence case, untracked. Never tracked capitals, never a small line above a heading.

### Named Rules
**The Thai Line Rule.** Body line height is 1.65. Headings balance; paragraphs, list items and definitions wrap "pretty".

**The Phrase Unit Rule.** In display and headline text, each Thai phrase unit is wrapped so it cannot break internally (whitespace-nowrap spans, or inline-block spans in the home h1).

**The One Hand Rule.** Itim is used only on note paper: notes and the note-styled brief fields. Never for headings or UI labels.

## Layout

Pages sit in a centred container of 1240px on browse and home, narrowing to 1100px on detail pages and 560 to 760px on single-column forms. Gutters are 16px, 24px from the small breakpoint. Sections are separated by space first and a line-2 hairline second; no section gets a band.

**Rows before cards.** A list of people, services, jobs, orders or log entries is a hairline list (`divide-y divide-line-2 border-y border-line-2`), one row per thing, with the price or the action at the right. Cards are kept for things that really are separate objects: a template with its clip, the order summary, a dialog. Never a card inside a card, and never a grid of icon + heading + sentence.

The signature layout is the desk row: reference phone, a column of trait notes, footage phone, dimmed result phone, read left to right. On a phone the clips stand side by side and the notes follow.

### Screens
The layout answers to the room it has, not to the name of a device.

| Name | Condition | What changes |
|---|---|---|
| `sm`, `md` | 640, 768px | Tailwind defaults |
| `lg` | **896px** (56rem), not 1024 | header menu, workspace side rail, two columns. An opened iPhone Duo held sideways is 951px wide and gets them |
| `low` | height up to 44rem | the side rail drops its group titles; sticky side panels stop sticking |
| `short` | height up to 30rem | any phone held sideways. Bars scroll away instead of staying fixed, and the editor puts the player on the left with its panels and the chat beside it |
| `beside` / `stacked` | wide, or sideways phone / everything else | a clip and its notes side by side / one above the other |
| `dock` | `lg` and taller than 30rem | the editor's three-panel desk |
| `mouse` | `lg` with a fine pointer | handles and timeline headers sized for a mouse |
| `fold` | `horizontal-viewport-segments: 2` | a screen bent down the middle: each column keeps to its own side, and a dialog opens on the right half instead of across the crease |

- `low` is declared before `short`, so `short` wins where both match. Don't put `not-` in front of a variant with more than one condition: Tailwind writes invalid CSS for it.
- Workspace and admin pages are containers (`@container` on `Page` and `AdminPage`): inside them use `@lg`, `@2xl`, `@3xl`, `@4xl`, because the side rail takes part of the window.
- `fold` is an extra. Browsers report the two halves only where they support Viewport Segments, so every page must already work without it.
- A table becomes a list of rows on a narrow page. Nothing scrolls sideways except the tab rows, the editor's timeline and a calendar month.
- Touch: every control that stands alone is 44px on a coarse pointer (`pointer-coarse:`), whatever its size for a mouse.
- A one-column grid is written `grid grid-cols-1`. A bare `grid` sizes its column to the longest line and pushes past a narrow dialog.
- Page backgrounds run to the screen edge (`viewport-fit=cover`); text and fixed bars keep inside `env(safe-area-inset-*)`.

## Elevation & Depth

Depth is physical: things rest on the desk. Three shadows, all an offset plus a soft negative-spread blur in ink, give phones and cards weight without glow. Surfaces at rest are otherwise flat with hairline borders; a card gains the object shadow on hover.

### Shadow Vocabulary
- **Object** (`0 1px 1px rgb(22 25 29 / 0.06), 0 10px 24px -14px rgb(22 25 29 / 0.32)`): phones, hovered cards, small floating chips on covers.
- **Note** (`0 1px 0 rgb(22 25 29 / 0.05), 0 7px 14px -9px rgb(22 25 29 / 0.38)`): every sticky note at rest.
- **Lift** (`0 2px 3px rgb(22 25 29 / 0.08), 0 22px 40px -18px rgb(22 25 29 / 0.38)`): a note in mid-peel during the stick animation.

### Named Rules
**The Resting Object Rule.** Shadows describe an object on a desk, never a glow or a hard offset block. Panels without a physical reading stay flat with a hairline.

## Shapes

Interactive controls are pills (buttons, nav items, avatars, chips). Fields and option tiles round at 12px, small tiles and thumbnails at 8px, cards, dialogs and phone frames at 16px. The SampleTag and platform icons are near-square at 4px. Sticky notes break the system on purpose: an asymmetric corner (2px top corners, a curled 14px/6px bottom-left), a tilt, and a strip of matte translucent tape across the top edge. Clips hold their footage aspect ratio (9:16 default) and clip their content inside the frame.

## Components

### Buttons
- **Shape:** full pill; heights 36 / 44 / 52px with 14 / 20 / 28px side padding and semibold 14 / 16 / 16px text. The 36px size is 44px on a touch screen.
- **Ink (primary):** ink fill, white text; hover steps to n-700. The one primary action per area.
- **Line:** white with hairline border, ink text; hover darkens the border to n-400.
- **Quiet:** text-only in ink-2; hover fills n-100.
- **Sky:** sky-tint fill, sky-ink text; hover deepens to note-sky. Soft AI-adjacent action.
- **Danger:** white with a 30% bad border and bad text; hover bad-tint.
- **All:** 150ms colour transition, press scales to 0.98, disabled at 40% opacity.

### Inputs / Fields
- **Style:** 44px tall, white, hairline border, 12px radius, 14px side padding, 16px text (smaller makes iOS zoom the page), muted placeholder.
- **Focus:** border shifts to sky-deep; keyboard focus adds the global ink outline and lime halo. Caret is sky-deep.
- **Error:** a bad-coloured line of text under the field (role alert); the field itself is not recoloured.
- **Option tiles (radio cards):** 12px radius; selected gets an ink border, unselected hairline.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** white on the white desk; covers sit on n-100 placeholders.
- **Shadow Strategy:** flat with hairline at rest, object shadow on hover.
- **Internal Padding:** 14px on gig cards; lists use 16–20px row padding with desk-2 row hover.

### Chips and Tags
- **SampleTag:** a 20px dashed n-400 chip reading ตัวอย่าง in 12px ink-2. Attached to every seeded or illustrative item.
- **Habit and style chips:** pills or 6px chips on n-50 with a hairline ring, 12–13px.

### Navigation
- **Desktop:** 16px medium links in ink-2, ink on hover and when active; the active link carries a 6px lime dot centred under it.
- **Desktop:** the top links show from 896px (`lg`). The last one, Creator Hub, sits after a hairline divider because it leaves the site for a workspace.
- **Phone and tablet (below 896px):** fixed bottom bar, five items, 12px labels; on a `short` screen it scrolls with the page; the active icon sits in a lime-tint pill with a heavier stroke.
- **Workspace shell** (`/hub`, `/employer`; `src/components/workspace/`): no site header or footer. From 896px a 236px side rail holds the logo, “กลับไป Edity”, the workspace name, its menu (current page on n-100 with a lime dot at the right), a link to the other workspace, and the account row. Below that, a top bar with the workspace name and a horizontally scrolling tab row. Pages sit in a 1080px column (780px for forms) and open with one h1, one line of help, and at most one primary action.
- **Workspace forms** (`workspace/form.tsx`): groups are separated by space and one hairline, each under its own h2; no card around a group. The save row (`ui/SaveBar.tsx`) sticks to the bottom of the screen only while there is something to save, and never on a `short` screen. A locked feature stays visible with its price and what it gives in one sentence; no modal upsell.

### Shared pieces
Use these before drawing a new one:
- **Facts** (`ui/Facts.tsx`): short facts about one thing, parted by hairlines. A missing fact leaves no gap. In plain text use commas. Never a middle dot.
- **Walk** (`ui/Walk.tsx`): a way of working told in order, as lines beside their heading. No numbered badges.
- **ServiceRows**, **CreatorRows**, **RowsSkeleton** (`market/`): the lists of services and creators, and their loading state.
- **Lost** (`shell/Lost.tsx`): a page that cannot be shown (404, error): what happened, whether work is safe, the ways on.
- **Empty states** are plain text, left-aligned, between two hairlines: what will be here, and one action. No picture, no icon in a circle.
- **Edity's own notes** (a tip, a reason, a limit) sit on desk-2 without a border, so they don't read as the user's content.

### Admin
The same desk, denser. Figures sit in a ruled strip (`Stats`, `Stat`): label, number, one line of context, no boxes and no icons. A `Panel` is a hairline, a heading and its content. Charts use viz-1 and viz-2 with a legend, a table view and text in ink. With nothing to show a chart says so instead of drawing an empty axis.

### Sticky Note (signature)
Square-ish paper in sky, lime or white, Itim 15px, note shadow, optional tape strip, tilt within ±2.5°. Used only where a note means something: a style trait, a remembered habit, a brief line, the next step of an order, or the niche on a sample creator's cover. The peel-and-stick entrance lifts the note with the lift shadow and settles it at a fresh tilt (620ms, ease-settle); it is removed under reduced motion.

### Phone Frame (signature)
A clip at its real aspect ratio: n-900 inside, 16px radius, a hairline ink ring, object shadow, 14px ink-2 caption beneath. While the AI reads a clip, a strip of light sweeps down it (1.9s loop, removed under reduced motion).

### Marks
- **Tick:** something done (good colour when it confirms success). **Strike:** blocked or cancelled. **Now:** a folded flag with lime fill for where things stand. **Wait:** a dashed ring.
- **Dash:** a 10px soft ink bar for lists of includes and deliverables, which are not done yet.
- Explainer and process steps use numerals in a 28px ringed circle or tabular-number column.

### Sample Cover
Seeded creators have no face: their cover is a note on a desk-2 plate naming their niche and handle, in a tone picked from the category.

### Waiting Count
A number in an 18px ink circle on a Creator Hub or employer entry (header, bottom bar, workspace rail, account picture, the first row of the account page): how many things there wait for this person. It is read when a page opens, never on a timer, is never drawn at zero, stops at "9+", and is spoken as part of the link's name ("มี 2 เรื่องรอคุณ"). It is the only count allowed in navigation. Lime stays for focus and the current page.

### Skip Link and Tap Targets
Every shell (site, Creator Hub, employer) starts with "ข้ามไปที่เนื้อหา", invisible until it has focus, landing on `<main id="main">`. A link or control that stands on its own (footer link, breadcrumb, text link under a list, checkbox row) gets a row at least 40px tall below 768px and 32px above. Links inside a sentence keep the line height. The 36px small pill stays 36px.

### Legal Pages
`/terms` and `/privacy` are one 760px reading column: h1, a lead, sections split by line-2 hairlines, lists drawn with Dash. Owner facts come only from `src/lib/site/legal.ts`; an empty value removes its line, so no placeholder is ever shown.

### Mascot (น้อง Edity)
One figure, `src/components/mascot/Mascot.tsx`, drawn as vector parts traced from `public/brand/mascot.png` so it can blink, walk and hold things; nothing else draws the mascot. It appears in four places only:
- **Home close:** the brand picture, still.
- **A page that cannot be shown** (404, error): the same still picture, dropped on a `short` screen.
- **Editor helper:** 68px, strolls a short stretch near where the user left it, can be dragged anywhere, put away with its own close button and called back from the top bar. Clicking it opens the AI chat as a floating window (not a modal; a bottom sheet under 640px, and the column beside the player on a `short` screen). Its three buttons are plain icons at the right: fold, enlarge, close. It stops while the video plays, during export and while anything is being dragged, and hides while a phone sheet is open. Tips are rare: the first after a calm moment, then minutes apart; closing two in a row ends them for the visit.
- **Waiting screen:** while Edity cuts a clip the page shows one heading, one progress bar, a short looping story played by the figure with flat SVG props in the brand palette, and a rotating tip. It never names a step of the work.
With reduced motion the figure stands still and a story is one still frame.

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
- **Don't** show the mascot anywhere but its four places (the home close, the 404 and error pages, the editor helper, the waiting screen), and never write its internal codename in the UI.
- **Don't** mark an AI feature with a sparkle or a wand. Say what Edity does; the sparkle belongs to the editor's visual effects only.
- **Don't** join facts with middle dots, glue an arrow to a link, or add a dot that means nothing.
- **Don't** animate width, height, left or top, and never `transition: all`. Everything that moves has a still version under reduced motion.
- **Don't** blur what is behind a dialog. The backdrop is plain ink at 40 to 45%.
- **Don't** use Itim outside note paper, and don't tilt a note beyond ±2.5°.
- **Don't** wrap a clip in a device bezel or float it among decorative chips.
