# The phone apps

[Follow the Edity UX/UI plan](UX_UI_Phone_plan.md) for current milestones, platform checks, sign-in and notification setup, and the handoff log. This document describes the product requirements.

Two native apps with separate code: `edity_ios` (Swift, SwiftUI, iOS 18 and up) and `edity_android` (Kotlin, Jetpack Compose, Android 8 / API 26 and up). They sit beside this repo and share nothing but this plan, the server, `DESIGN.md` and what three scripts of this repo write into both: `build-icons.mjs` (the Duo icons), `build-app-fonts.mjs` (Noto Sans Thai and the seven faces for text on a video) and `build-app-models.mjs` (data types, Thai labels, the editor's presets). Run the last one after changing a shared type. How each app is put together: `ARCHITECTURE.md` in its folder.

Everything a creator or an employer can do on the website can be done in the app, with the same rules, prices, limits and words. Only the admin console stays on the web. The app adds nothing the website does not have, except what the stores demand (deleting an account).

| Read | For |
|---|---|
| `DESIGN.md` | look, words, what never to do. "Apps" is the last section but one |
| `edity_backend/docs/MOBILE_API.md` | every call, by screen (section 3) and one by one (section 4); the AI cut step by step (5); Thai labels (A); JSON types (B) |
| `docs/EDITOR_FORMAT.md` | the project file, drawing, sound, export |
| the web source under `src/` | the truth when a document and the site differ: copy wording, order of fields, states and error handling from the page that does the same job |
| pictures of the reference, `App*.jpg` | layout and feel. First draft only: features it shows and the site lacks are left out, features it lacks are drawn in its style |

## Look in one paragraph

Sky blue top fading into the cool grey ground `desk`. White cards with 24pt corners, a white edge and one soft shadow, 16pt from the screen's sides, 14 to 16pt apart. Black (`ink`) for the one main action (56pt pill) and for what is picked. Round white 48pt buttons for back and for actions in the top bar. Chips are 44pt pills: white on the ground, `n-100` inside a card, ink when picked. Fields are white 16pt-rounded boxes (grey inside a card) with the label above. Segmented control: grey track, white knob. Duo icons name things; thin system icons only for back, close, chevron, plus, search. Alert red only for counts and the last step of deleting.

## Tab bar

A floating white capsule at the bottom, five places, the current one a black capsule with its name, the others round white buttons with a Duo icon. It hides on pushed screens (they have their own bottom action), in the editor and while a clip is being cut.

| Place | Duo icon | Root screen | Web routes it holds |
|---|---|---|---|
| หน้าแรก | `home` | greeting, mascot, ตัดคลิป / หางาน tiles, tool grid, next job from the planner, new jobs, services, templates | `/` |
| งาน | `briefcase` | segmented รับงาน / จ้างงาน | `/jobs*`, `/hire*`, `/for-creators`, `/for-brands` |
| น้อง Edity | the mascot's face picture | the sentence composer that starts a cut | `/studio` |
| แชท | `chat` | one row per order: other side, state tag, last event, unread count | `/orders/[id]`, `/hub/deals`, `/employer/orders` |
| ฉัน | `user` | profile, Safe Pay / credits card, open for work switch, creator tools, employer tools, settings | `/hub*`, `/employer*`, `/account*` |

"แชท" is the order room. The website has no free chat: messages belong to an order, so there is no "ทักแชท" on a profile; hiring starts an order.

Guests may look around (templates, jobs, services, editor, studio up to the first AI step), like on the web. A step that needs an account opens the sign-in sheet and continues afterwards.

## Screens, by owner

**A. Start and sign-in**: Welcome (first run only), sign in, sign up, email code, forgotten password, Google button (only when `/v1/app/config` gives a client id and the build has one), app config and forced update, offline notice.

**B. Home and making**: Home, เครื่องมือทั้งหมด, Studio (sentence composer → clips → settings → questions → cutting → result), style packs and reference clip, image studio, templates (list, detail, use, save, unlock, new), hooks / openings, Lemon8 pictures.

**C. Editor**: `docs/EDITOR_FORMAT.md`; see below.

**D. Market**: jobs (list, filters, detail, proposal, post a job), hire (services, creators, service detail, creator profile, media kit), checkout (PromptPay QR, slip), order room with its steps, review room, deal link.

**E. Hub and employer**: hub home, planner (calendar, board, script, reminders), videos (storage, versions, review links, clip window), portfolio, profile, services, deals and invites, media kit, finance (documents, tax, income), plan; employer home, find, saved, jobs, campaigns, packs, orders, plan, profile.

**F. Account**: credits and history, what the AI remembers, my templates, name, email, password, devices, connected Google, delete account, terms, privacy, support, sign out.

Every list has: skeleton while loading, an empty state that says what will be here and offers one action, an error with "ลองใหม่", pull to refresh. Sample items (`sample: true`) carry the tag ตัวอย่าง.

## Editor

Phone layout from `AppEditor.jpg`: round white back and undo, name in the middle, black ส่งออก; the picture with rounded corners; play, time, ratio, เซฟโซน; a white panel with the timeline (filmstrip, text cream, captions green, sound sky, stickers sand, effects lilac), the row of actions for the picked clip; a dock that scrolls through all tools, the open one black. A tool replaces the timeline panel with its own panel and เสร็จ.

Same tools and limits as the web editor. Beyond touch basics:
- the timeline zooms by pinch from 2 minutes a tick down to **0.000001 s a tick**; the clock shows as many digits as the tick; tapping the clock lets you type an exact time;
- the picture zooms by pinch (25 % to 1600 %) and moves with two fingers; one finger moves the picked layer; a pill shows the zoom and puts it back to พอดีจอ;
- times are kept in seconds as `Double`, rounded to whole microseconds.

Media stays on the device. Export is done on the device with the platform's encoder: 1080p or 720p, 24/30/60 fps, quality as in section 6 of the format document. The AI cut runs on the server in the steps of `MOBILE_API.md` 5, and the apps get the finished project from `POST /v1/edit/compile`; the apps never reimplement the compiler.

## Server

| Build | API | Sign-in and files |
|---|---|---|
| Release | `https://editybackend.vercel.app` | `https://www.edityaicreate.com` |
| Debug, iOS Simulator | `http://localhost:8787` | `http://localhost:3000` |
| Debug, Android emulator | `http://10.0.2.2:8787` | `http://10.0.2.2:3000` |

Hosts live in one file per app. `GET /v1/app/config` may move them. The new calls (`/v1/app/*`, `/v1/edit/*`, `/v1/me/*`) are not in production until the owner releases the backend: a 404 from `/v1/app/config` means "use the built-in defaults", never an error on screen.

Two strings from one sign-in: `apiToken` (the `token` in the body) goes to the API, `authToken` (header `set-auth-token`) goes to the sign-in host. Both in Keychain / Keystore. No cookies, no `Origin` header.

**Selling.** `features.payments` false hides every buy button. `features.digitalSales` false hides what the stores count as digital goods (credits, Pro, paid templates, style packs, boosts) and leaves paying a creator for an order. The stores ask for their own billing for digital goods, so the owner switches this off before a store release until store billing exists.

## Writing rules for both code bases

- One small file per screen or piece, named after what it shows. Shared look only from the design folder; no colour or size literals in features.
- Models decode forgivingly: unknown keys ignored, unknown enum values kept as text, missing optionals fine.
- All text in Thai, taken from the web page that does the same. No emoji in the interface, no " · " between facts, no invented numbers.
- Targets at least 44pt (iOS) or 48dp (Android), labels for VoiceOver / TalkBack, larger system text must not cut words off, reduced motion respected.
- Landscape and large screens (iPad, tablet, opened foldable) get at most 640pt of reading width in the middle, two columns where the web has them; the editor puts the player beside the timeline on a short, wide screen.
- The order room and the review room stand in two columns from 840 wide: the talk beside the agreement, the clip beside its comments.
- The largest text means accessibility5 on iOS and 2.0 on Android. Rows stack there, covers stand one to a row, and an amount, a due date or a status is never cut.
- Folding a phone must not lose what is being typed: one arrangement that changes its sizes, not two that replace each other.
- A clip that does not play by itself (reduced motion, autoplay off) shows its first picture, never a black box.
- No third-party library without the owner's yes.
