---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/studio","src/app/templates","src/app/hire","src/app/jobs","src/app/orders","src/app/account","src/app/login","src/app/editor"]
---

# Surface: Edity web app (home first; app screens inherit)

Scope: `/` is Persuade. `/studio`, `/templates*`, `/hire*`, `/jobs*`, `/orders/*`, `/login`, `/account` and `/editor` are Operate screens in the same world, Restrained.
Audience: Thai TikTok Shop affiliates and nano/micro KOLs (primary); brands hiring them (secondary).
Action: upload a clip you already edited plus new footage, and get the new clip cut the same way. Brief-only editing, templates and hiring sit one tap away.
Constraints: v14 CI is pinned (ink, sky, lime dot, IBM Plex Sans Thai, logo, mascot). Sample data is labelled ตัวอย่าง. No invented numbers. No emoji in UI copy.
Grounded list (resonance order):
1. script notebook with ballpoint and highlighter
2. sample-parcel thermal labels and tape
3. ring-light filming corner with a sticky-note shot list (assigned)
4. camera-roll selection grid
5. live-selling price overlays
6. vinyl price banners
7. convenience-store shelf talkers

## Direction contract

THESIS: The page is the creator's filming corner, seen straight on: phones standing on a white desk under a ring light, and the shot list on sticky notes. Edity is proved by reading your old clip into notes, then sticking those notes on the new footage. It refuses the category default: a centred headline over an AI chat box, with a phone mockup in floating chips.

OWN-WORLD:
- **Ground and surfaces.** White desk ground. Ink #16191D type. Neutrals come from one sky-tinted ramp, with no ad-hoc grays.
- **Clips.** Every clip is a real 9:16 frame with a hairline ink edge, standing at true phone scale.
- **Sticky notes.** Square notes in sky-tint, lime-tint or white. Each has a strip of matte tape and a 1–2° tilt, and is written in a Thai hand face (Itim). Notes carry only meaning: style traits, remembered habits, brief items, and the next step in an order.
- **Colour roles.** Sky marks AI work and links. Ink pills are the primary actions. Lime is reserved for the thing in focus, as on the logo's dot.
- **Marks, not colour chips.** Done is a tick, blocked is a strike, and where you stopped is a folded tab.

STORY: A creator sees their own kind of clip being read and repeated, and believes Edity learns how they edit. They drop two clips and press one button. Brands see real packages with Safe Pay terms, and post or hire.

FIRST VIEWPORT:
- **Headline, top-left across about 7 columns:** "ส่งคลิปที่เคยตัด 1 คลิป / คลิปใหม่ Edity ตัดให้แบบเดียวกัน".
- **The desk row, full width below.** It runs left to right:
  1. reference phone, which is a drop zone;
  2. a column of 4–5 trait notes;
  3. new-footage phone, which is a drop zone;
  4. a dimmed result phone.
- **Under the row:** an optional brief field and the ink button "ตัดตามสไตล์นี้". A mode switch sits above the row: ตัดตามคลิปตัวอย่าง | พิมพ์บอกเอง.
- **Sample state.** When no clips are dropped, real v14 footage is shown, marked ตัวอย่าง.

FORM: grounded candidate 3 of 7 (ring-light filming corner). seed:671a7fb5de4c41fa

RAISES:
- **Swatch-to-region (from character-sheet):** hovering a trait note outlines where that trait sits on the reference frame.
- **Marks not hues (from cutting-bench):** order and pipeline states are drawn as tick, strike and folded flag. The step where you stopped is persisted.
- **One tonal ramp (from exposure-record):** all neutrals come from one tinted ramp.
- **Reserved bloom (from luminescent-understory):** lime appears only on the focused or current element.

SIGNATURE: Notes peel off the reference phone and stick onto the new-footage phone. The motion is a lift with a growing shadow, then a settle with a fresh tilt. It plays once when a reference is read, and again in the studio as the AI's traits arrive.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
