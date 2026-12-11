# Product

<!-- impeccable:product-schema 1 -->

> Written from the owner's brief of 2026-12-09 without an interview round. Lines marked *(inferred)* are my reading of that brief; confirm or correct them.

## Platform

web

## Users

- **Creators who sell through clips:** TikTok Shop affiliates and nano/micro KOLs in Thailand (roughly 1K–100K followers). They film reviews on a phone, often several clips a day. They need clips that look edited by a human editor without paying one, and they want a steady flow of paid brand work.
- **Hirers:** Thai brands, shops and agencies looking for creators to review products. Many are small sellers on TikTok Shop and Shopee who have never run an influencer campaign. *(inferred)*
- **Template makers:** creators who are good at a style and want to sell it as a reusable template.

## Product Purpose

Edity puts three jobs in one place:

1. **Edit a clip with AI from a Thai brief.**
   - The creator types what they want, or uploads a clip they edited before.
   - Edity then cuts the new footage in that same style.
   - The creator can attach up to six of their own pictures; Edity reads them and places each one where the clip talks about it, for a small extra charge stated beside the control.
   - While Edity works, the page shows one progress bar, a short mascot story and tips for creators. It never names the steps of the work.
   - The result opens in a full editor for finishing. The editor follows the layout people know from desktop video editors (media left, player centre, inspector right, timeline below); its AI help is the mascot, which opens a floating chat.
2. **Hire or get hired.** A Fastwork-style marketplace connects creators and brands, with money held by Edity until the work is approved.
3. **Use, create and sell templates.**
   - It works the way CapCut templates do.
   - It adds one more route: AI builds a complete template from a prompt, with no footage needed.

Success means two things. A creator posts more clips per week with less editing time. And a hire closes safely without either side being cheated.

## Positioning

- **Creator Editing DNA.**
  - Edity learns a creator's own editing habits: from a reference clip, from the choices they make in the Q&A, and from the fixes they ask for.
  - Each clip then comes out closer to "how I edit."
  - A generic AI editor or a template app cannot copy what it has never seen of this creator.
- **Proof in one record.** The same account holds the creator's editing history and their paid-work record. *(inferred: the long-term moat named in the owner's switching-cost analysis)*

## Operating Context

- **Creators** work on phones and laptops, between shoots, often late at night. Footage is vertical 9:16, Thai speech, product in hand.
- **Brands** browse creators the way they browse Fastwork gigs:
  - compare packages, ratings, response time and past work;
  - chat;
  - pay into escrow.
- **Template makers** publish to a feed where others browse by category and popularity.
- **Two workspaces, one account.** A person can be a creator and an employer with the same sign-in:
  - **Creator Hub** (`/hub`): the profile employers see, services for sale, portfolio and a video library, a planner for work and income, and the plan.
  - **สำหรับนายจ้าง** (`/employer`): employer details, an AI match that turns a brief into up to five creators with reasons, search, a saved list, job posts and orders.
  - Each has its own side menu and a link back to Edity; neither shows the site header.

## Capabilities and Constraints

- **The editor runs in the browser.**
  - WebCodecs for decode and export; projects are stored in IndexedDB.
  - Footage leaves the device only to be analysed by Gemini.
- **Backend:** a separate service, `edity_backend` (Hono, Node).
  - It handles AI stages, demo sign-in, creator memory, templates and the marketplace.
  - The same API will serve a future mobile app.
- **Sign-in is real** (Better Auth: email and password, email code, Google). **Payments are simulated**, and that must be stated plainly wherever money appears.
- **Marketplace terms:**
  - buyer fee 5%, creator fee 10%;
  - auto-approve after 72 hours of buyer silence;
  - contact details unlock after payment;
  - escrow is called **Safe Pay**.
- **Plans are separate from credits.** Free and Pro; Pro adds a video library and monthly credits. The numbers (199 baht, 10 GB, 150 credits) are a proposal read from the backend, and nothing charges money yet: say so where a plan is shown.
- **Creator numbers are self-reported.** Follower counts and views come from the creator; pages say so and link to the channel. Never show a rating, response time or on-time rate for a creator with no record on Edity.
- **Undecided:** pricing for AI edits. Version 14 used credits: 1 credit = 1 ready-to-post clip, 5 free clips, a ฿399 trial pack. Do not present prices as live.

## Brand Commitments

- **Name:** Edity (also "Edity AI"). Tagline: "Create more. Edit less."
- **Mascot:** a sky-blue blob holding a play card, called "น้อง Edity". The internal codename "ไอฟ้า" never appears in the UI. It appears in three places: the home close, the editor helper, and the waiting screen.
- **Logo assets:** `public/brand/`, including:
  - `edity-logo-full.png`, `edity-wordmark*.png`, `edity-mark.png`, `favicon.svg`;
  - `mascot.png`.
- **Brand colours from v14:**
  - ink #16191D;
  - sky #2EB6FF → #06CDFF;
  - neon lime #C2EC4B (the dot on the "i").
- **Typeface:** IBM Plex Sans Thai is the v14 UI face. The owner asked to carry over v14's CI, logo and themes but redesign the UX/UI from scratch so it reads as human-made, not AI-made.
- **Voice:** plain, friendly Thai, the way a creator talks to another creator. No emoji in UI copy. No hype words.

## Evidence on Hand

- **Footage and imagery:** template preview clips and covers in `public/brand/tpl/`, plus clip-effect samples in `public/brand/clipfx/`. All come from v14 and are real footage of Thai review clips.
- **Platform icons:** `public/brand/platform/`.
- **No real customers, reviews, earnings or creator profiles exist yet.**
  - Seeded marketplace creators, services, jobs and reviews are sample data (`demo: true`) and must be labelled "ตัวอย่าง" in the UI.
  - Do not invent usage numbers, testimonials or press.

## Product Principles

1. **The creator's own taste is the default.** A reference clip, saved style and remembered habits outrank preset styles. What the user types for this clip outranks everything.
2. **Never a dead end.**
   - Every AI result opens in the editor.
   - Every template works without footage.
   - Every marketplace step says who acts next and by when.
3. **Money is protected and visible.** Show the fees, the held amount and the release condition before anyone pays.
4. **Say what is sample, simulated or remembered.** Users can see and delete everything the AI remembers about them.

## Accessibility & Inclusion

- Thai is the primary language. Line height and wrapping must suit Thai script, which has tall vowels and tone marks and no spaces between words.
- Interfaces must work on a mid-range Android phone in a browser. *(inferred)*
