---
name: Edity
description: Under an open sky. White, softly rounded cards on a cool grey ground; the top of every page is sky blue.
colors:
  sky: "#86bbf5"
  sky-2: "#b9d7f9"
  sky-deep: "#2a66ad"
  sky-ink: "#1f4f87"
  sky-tint: "#e7f0fa"
  note-sky: "#dcebfb"
  desk: "#f2f4f7"
  card: "#ffffff"
  n-50: "#f6f8fa"
  n-100: "#eff2f5"
  n-200: "#e1e7ed"
  n-300: "#c7d1da"
  n-400: "#9aa6b2"
  muted: "#626c78"
  ink-2: "#555f6b"
  n-700: "#3a424b"
  n-800: "#262b31"
  ink: "#16191d"
  alert: "#d9264a"
  good: "#17734a"
  bad: "#c01d40"
  warn: "#8a5a0f"
  star: "#b97800"
  lime: "#c2ec4b"
  viz-1: "#257de0"
  viz-2: "#f47230"
typography:
  fontFamily: "Noto Sans Thai, ui-sans-serif, system-ui, sans-serif"
  weights: "400 body, 500 names and labels, 600 headings and prices. Nothing heavier."
  xs: "12 / 1.5"
  sm: "14 / 1.5"
  base: "16 / 1.55"
  lg: "18 / 1.5"
  xl: "20 / 1.5"
  2xl: "24 / 1.42"
  3xl: "30 / 1.4"
  4xl: "38 / 1.42"
  5xl: "50 / 1.36"
rounded:
  tag: "6px"
  tile: "10px"
  field: "16px"
  inner: "20px"
  card: "28px (24 on a phone)"
  pill: "9999px"
spacing:
  container: "1240px"
  gutter: "16px, 24px from 640"
  between-cards: "16px, 20px from 768"
  card-padding: "18px, 23px from 640"
---

# Edity design guide

Read this before drawing or changing a screen. The tokens live in `src/app/globals.css`, the shared pieces in `src/components/ui`, `src/components/shell` and `src/components/workspace`. The iPhone and Android apps follow the same guide with their own controls (last section).

## The idea

One light sky, white cards, black buttons. The top of every page is sky blue and fades into a cool grey ground. Everything the reader works with sits on white cards with large soft corners. Ink (near-black) does the choosing: the main button, the current page, the picked option. Strong colour is rare on purpose, so three things always stand out: น้อง Edity, a waiting count, and deleting.

## Colour

- **Ground** (`desk`): the page. **Card** (`card` utility): white to #f9fafc, a white edge, one soft shadow. **Fill** (`n-100`): a quiet plate inside a card.
- **Sky top** (`SkyTop`): `tall` on the home page and where a clip is cut; the short one everywhere else. `SiteFrame` and the workspaces draw it already.
- **Sky card** (`card-sky`): money, Safe Pay, or the one offer of a page. At most one on a screen.
- **Ink**: one filled button per page or dialog. Picked chips, the current tab, switches that are on.
- **Alert red** (`alert`): waiting counts and the final step of deleting. `bad` / `bad-tint` for errors and for actions that take something away.
- **Sky deep**: links.
- **Lime**: only the handles of the clip picked on the editor's timeline, and captions drawn on a video. Never in the interface.
- Text over the sky is ink or `n-700`; `ink-2` and `muted` are too light there.
- Every grey is a step of the n-ramp. No hex in a component except the avatar tints in `market/Cover`.
- `--raise`: the fill of a second-rank control. White on the ground, grey inside a card. Use `Button variant="line"`, `chipClass`, `inputClass`; the card switches them. Don't hand-pick white or grey for a control.

## Type

Noto Sans Thai alone. Headings 600, names and labels 500, the rest 400. No step between the sizes in the table above, nothing under 12px.

| Step | Used for |
|---|---|
| `text-5xl` | the home headline, from 640px |
| `text-3xl md:text-4xl` | a page's h1 (`PageHead`) |
| `text-2xl` | a wide card that argues something, big amounts |
| `text-xl` | a card's heading, a section's h2 |
| `text-lg` | prices in a list, dialog help |
| `text-base` | body, buttons, fields |
| `text-[0.9375rem]` | names in dense rows and tabs |
| `text-sm` | help, facts, meta |
| `text-xs` | tags, chart axes, the editor's dense labels |

Body lines stay under 66 characters. Numbers use `tnum`. Thai phrases in a headline don't break inside (inline-block spans). No eyebrow above a heading, no tracked capitals, no coloured word in a heading.

## Layout

- `wrap` is the one container: header, page and footer share its edges. `Page` gives the space under the header and the `@container`; `Page narrow` (860px) for forms and reading.
- A page opens with `PageHead`: what it is, one line of help, one action at the right. Then cards, 16 to 20px apart (`grid gap-4 md:gap-5`).
- The usual split is `lg:grid-cols-[minmax(0,1fr)_356px]`: the work on the left, the summary or next step on the right. The summary sticks (`lg:sticky lg:top-28`) and carries the main button; on a phone that button becomes a floating bar at the bottom (`SaveBar`).
- Filters: a 248px card at the left from `lg`, a row of chips above the list below it.
- **A card holds one subject.** Inside it, part things with a hairline (`divide-y divide-line-2`) or a fill (`rounded-2xl bg-n-100 p-4`). Never a card inside a card.
- A list is one card with rows, not a card per row. A grid of cards is for things that are separate objects: a template, a creator, a clip, an order in a board.
- Not every block needs a card: template covers, tabs, filters and section headings sit on the ground.
- Don't build a page from equal cards of icon, heading, sentence. The tool grid on the home page is the one icon grid.

### Screens

| Name | Condition | What changes |
|---|---|---|
| `sm`, `md` | 640, 768px | Tailwind defaults |
| `lg` | 896px (56rem) | two columns. An opened iPhone Duo held sideways is 951px wide and gets them |
| `nav` | 1136px (71rem) | the whole menu in the header; below it, a menu button |
| `low` | height up to 44rem | sticky side panels stop sticking |
| `short` | height up to 30rem | a phone held sideways: bars scroll away, headings are smaller |
| `beside` / `stacked` | wide or sideways phone / the rest | a clip and its notes side by side / one above the other |
| `dock` | `lg` and taller than 30rem | the editor's panels beside the player |
| `mouse` | `lg` with a fine pointer | handles sized for a mouse |
| `fold` | two viewport segments | each column keeps to its side of the crease |

`low` is declared before `short`, so `short` wins. Don't put `not-` before a variant with two conditions. Workspace pages use container steps (`@lg`, `@2xl`, `@3xl`, `@4xl`). Write one column as `grid-cols-[minmax(0,1fr)]`; a bare `grid` grows past the screen. A table becomes rows on a narrow page. Only tab rows, chip rows, template rows, the timeline, a board and a calendar month scroll sideways. Everything that stands alone is 44px tall on touch.

## Pieces

Use these before drawing a new one.

| Piece | For |
|---|---|
| `Button`, `ButtonLink`, `buttonClass` | `ink` main action (one), `line` second rank, `quiet` in passing, `sky` an offer from Edity, `danger` takes away, `delete` the last step of deleting. `lg` 54px for a page's main action, `md` 48px, `sm` 40px (44 on touch). `busy` and `done` come from `useSubmit().button`; `press` is the look of being pressed, for a control of your own |
| `HoldButton` | deletes by holding for 0.9 s; the keyboard and a screen reader get a dialog instead |
| `CopyButton`, `CopyText`, `ShareButton` | copy a link or a code, send a page on. Each says on the spot how it went |
| `useUndo`, `sayProblem` | the line at the bottom of the screen: five seconds to take something back, or why it did not work |
| `Count` | a waiting number; it bumps when it grows |
| `Card`, `CardHead`, `MoreLink` | a card, its first line, "ดูทั้งหมด" |
| `Row` in `divide-y divide-line-2` | one line of a list: icon tile or picture, name, help, value, chevron |
| `IconTile`, `Duo` | our 64 two-tone icons (`design/icons.mjs`, then `node scripts/build-icons.mjs`). They name a thing or a place. Lucide stays for plain controls: close, back, chevrons, plus, search, check |
| `Tag` | a state or a kind; `SampleTag` for every seeded item |
| `Pair` in a `dl` | name left, value right: prices, a summary |
| `Tabs`, `Segmented`, `chipClass`, `Options` | where you are, two to four modes, filters, a choice that needs a sentence |
| `Field`, `inputClass`, `areaClass`, `Switch`, `Chips`, `Group`, `NumberInput`, `PicturePicker` | forms. A `Group` is a card |
| `dropzone` | where a file is dropped or picked |
| `Dropdown`, `pop`, `menuRow`, `Modal` | menus and dialogs |
| `Empty` | nothing here yet: an icon, what will be here, one action |
| `Facts`, `Dash`, `Mark`, `Walk`, `Note` | short facts, includes, state marks, a way of working in order, a tinted slip for a tip or a remembered habit |
| `Photos` | the pictures of a post: one, two, one and two, two by two, and the whole screen on a press |
| `JobPostCard` | a job as a post: who, when, the text, the pictures, the facts, answer. The same card is the preview while it is written |
| `LoadMore` with `usePages`, `useRest` | the end of a list that comes in pages |
| `Removed`, `RemovedTag`, `SafetyMenu`, `Notices` | taken down by the team, report and block behind "⋯", what the team did |
| `Skeleton`, `ListSkeleton`, `Spinner` | waiting for content, waiting inside a control |
| `Star` | the 3D mascot picture |
| `Lost` | 404 and error pages |

States: a `Skeleton` in the shape of the content while loading, `Empty` with nothing to show, a sentence that says what happened and what to do for an error, the button itself for saving (a ring, and no second press) and saved (a tick for a second).

### How an action answers

| The action | The answer |
|---|---|
| Easy to take back | Do it at once, then five seconds of "เลิกทำ". No question first |
| Takes a file or work away for good | Hold to confirm. Where a row has room for an icon only, the icon opens a dialog that names the thing, and the hold is in there |
| Moves money, or somebody else sees it | Wait for the server, with the button busy. Never show it as done before it is |
| Deletes the account | Typing the words |
| A switch that saves by itself | Turns at once, says "บันทึกแล้ว" for 1.5 s, turns back with the reason when it could not be saved. Not inside a form with a save button |
| A small count | `−` and `+` on both sides of the number. Money is typed |

A form checks a field when it is left, then while it is typed in (`useChecks`). The words stand under the field. Pressing the main button shows every wrong field and goes to the first.

## Motion

150 to 250ms, only to show a change of state: a colour, a 2px lift on a linked picture, `pop-in` for menus and sheets, `bob` for the mascot where it waits, `bump` for a count that grew, `tilt` for the bell once. Never `transition-all`, never width, height, top or left. Everything that moves has a still version under reduced motion: globals.css stops the loops by name, and what moves by script asks `useReducedMotion`. No fade-in on scroll.

The one show is the headline of the home page (`home/Headline`): "วันนี้อะไรดี" is typed, scissors cut it, and "ตัดคลิป" is typed into the gap, five seconds in all. It plays once each time the site is opened, not when a reader comes back to the page, and is never repeated on another page. It is CSS only, so the line is whole without scripts and under reduced motion, and nothing under it moves or waits for it.

## น้อง Edity

Two drawings of one figure. The 3D star picture (`Star`) stands behind a card in the studio and the template feed, on 404 and error pages, and in an empty state that is about Edity itself. The vector figure (`components/mascot`) blinks, walks and tells the story while a clip is being cut, and helps in the editor.

On the home page of a signed-in person the vector figure walks on the top edge of the "งานถัดไป" card (`home/Walker`). The legs really step: the foot on the ground stays where it was put, and the body moves by what the leg pushed (`walkCycle`). It walks a stretch, stands, looks about, and turns before the edge. A press makes it stand still for good, another lets it walk again. It stops under reduced motion, and while nobody sees it. Only the website has the walk: on the home screen of both apps the star picture stands still behind the two tiles (behind the next-task card in a wide window).

The mascot never blocks a control and never repeats on one screen.

## Words

Thai, short and concrete, the way a person says it. Name what the button does. No emoji, no middle dots between facts, no sparkle or wand for AI, no arrows glued to links. Never an invented count, review, customer or earning: an example carries `SampleTag`. The internal codename of the mascot never appears. Terms, consent and fee wording is changed only by the owner.

## Editor

The editor follows CapCut's desk: tools and library at the left, player in the middle, settings at the right, the timeline across the bottom, export at the top right. It wears the same cards on the same ground: white rounded panels, ink for what is switched on, lime handles on the picked clip. Tracks are told apart by tint and icon: video by its frames, text cream, captions green, music and sound sky, stickers sand, effects lilac. The canvas and the full-screen backdrop stay dark: they are footage.

## Admin

The same pieces, denser: tables with sticky heads, figures in one card parted by hairlines, charts with a legend, a table view and text in ink.

## Apps

Same colours, icons, words and order of things; controls belong to the platform.

- **Both:** sky top, white cards, a floating bar with five places (หน้าแรก, งาน, น้อง Edity, แชท, ฉัน), the current one a black capsule with its name. Round 48px back button, centred title, the main action a black 56px pill at the bottom.
- **iPhone:** Noto Sans Thai (bundled, grows with Dynamic Type), sheets with detents, swipe back, context menus, system haptics.
- **Android:** Noto Sans Thai, predictive back, bottom sheets, ripple inside rounded shapes, edge to edge, system font scale.

## Never

- A second filled black button competing on one screen, a card inside a card, a band behind a section, a coloured stripe on one side of a card.
- A grey outside the ramp, lime outside the timeline, gradient text, glass or blur, glow.
- A grid of icon, heading and sentence as a page.
- A control under 44px on touch, focus removed, text under 12px or under 4.5:1.
- A made-up number.
