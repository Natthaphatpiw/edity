# Architecture

How the Creator OS / B2B parts fit the system that was there. The AI pipeline itself is in the backend's `docs/AI.md`, credits in `docs/CREDITS.md`, every route in `docs/API.md`.

```mermaid
flowchart LR
  subgraph Web["Web app: etidy, Next.js 16.5 on Vercel"]
    Pages["Studio · Editor · Hub · Employer · public pages"]
    Render["Renderer in the browser (mediabunny + WebCodecs)"]
    Auth["Better Auth (/api/auth/*)"]
  end
  subgraph API["API: edity_backend, Hono in one Vercel Function (sin1)"]
    Routes["/v1/*"]
    Sweep["/v1/cron/sweep, once a day"]
  end
  DB[("Postgres (Supabase)")]
  Files["Cloudflare R2"]
  AI["Gemini and OpenAI"]
  Slip["EasySlip v2 (optional)"]
  Pages -->|Bearer session token| Routes
  Pages --> Render
  Render -->|signed links| Files
  Auth --> DB
  Routes --> DB
  Routes --> Files
  Routes --> AI
  Routes --> Slip
  Sweep --> DB
```

## Decisions

| Decision | Why | What it costs |
| --- | --- | --- |
| Every video is rendered in the user's browser, watermarked copies and ad versions too | No render servers to pay for, so a free preview costs only its AI calls | Needs a browser with WebCodecs, and the tab must stay open |
| The watermark is part of the rendered copy | An overlay on the page can be removed with developer tools, and the clean file's address would be in the page | One more render before sending a link |
| One `payment_orders` row per purchase, whatever is bought | One place decides price, duplicates and what is handed over | A new product means a new `kind` in the code and in a database check |
| Three ways to take money: bank check, an admin, closed | Selling can start before EasySlip is set up, and continues when it is down | An admin has to look at slips until then |
| Order rules live in one file, `lib/orders.ts` | The order page, review room, campaigns and the sweep cannot disagree | |
| Money owed is its own table, `payouts`, with a unique `ref` | A debt cannot be written twice, and stays when an account is deleted | |
| Templates have one model: free, credits, or included in Pro | Three ways to buy one template confused people | No baht price for a single template |
| A creator's own client is an ordinary order with another fee | Same review room, same papers, same safety | |

## Where things are

### Backend (`edity_backend/src`)

| File | Holds |
| --- | --- |
| `lib/payments.ts` | What can be bought, checkout, slips, `settle()` (marks paid and hands over in one transaction), refusals, expiry |
| `lib/promptpay.ts` | QR payload, which mode payments are in, the EasySlip call |
| `lib/orders.ts` | Order states, who may act, the 72-hour rule, disputes, what each side sees |
| `lib/campaigns.ts` | Hiring from a campaign, pack clips, joining from the job board |
| `lib/plans.ts` | Plan limits and prices, pack contents, monthly order volume |
| `lib/limits.ts` | Daily and monthly counters |
| `lib/secret.ts` | Keyed hashes: passes for locked rooms, one-way visitor keys |
| `routes/payments.ts`, `review.ts`, `mediakit.ts`, `ai-tools.ts`, `style-packs.ts`, `referrals.ts`, `admin-money.ts` | New route groups |
| `routes/hub.ts`, `market.ts`, `employer.ts`, `templates.ts`, `memory.ts`, `uploads.ts`, `files.ts`, `ai.ts` | Extended |

### Web (`etidy/src`)

| Folder | Holds |
| --- | --- |
| `lib/api/types.ts` | The contract. Edit here, then `npm run sync:shared` in the backend |
| `lib/billing`, `components/billing` | The checkout window, mounted once in the root layout |
| `lib/clips`, `components/clips` | Library, watermarked copy, Lemon8, openings |
| `components/review`, `components/deals` | Review room, deal links, deals page |
| `components/finance` | Papers, yearly summary, export |
| `components/employer/campaigns` | Campaigns, invites, tracker, packs |
| `components/hub/planner`, `components/hub/mediakit` | Planner, stages, scripts, teleprompter, media kit |
| `components/admin/money` | Slips, payouts, refunds, disputes, royalties |
| `lib/site/legal.ts` | Who runs the service; used by the terms and privacy pages |

Pages that depend on the address (`/review/[token]`, `/m/[handle]`, `/deal/[token]`, `/orders/[id]`) render a static shell and read the parameter in the client, so cached prerendering keeps working.

## Data

One file brings a live database up to date: `edity_backend/supabase/migrations/2026-12-13-creator-os-b2b.sql`.

- It only adds tables and columns. The few `drop column` lines remove columns that only an earlier draft of the same file had.
- It can be run twice, and on a database where the earlier draft was run.
- Rows about money use `on delete set null`: deleting an account does not delete the accounts.
- Row level security is on for every new table, with no policies, so Supabase's public keys read nothing.
- `supabase/schema.sql` is the same schema for a new database.

New tables: `referrals`, `payment_orders`, `payouts`, `review_links`, `review_comments`, `profile_views`, `media_inquiries`, `campaigns`, `campaign_members`, `ugc_pack_orders`, `deal_invites`, `template_exports`, `style_packs`, `style_pack_purchases`, `preview_runs`.

Extended: `users`, `creator_videos`, `creators`, `planner_items`, `employers`, `jobs`, `orders`, `templates`, `style_profiles`.

**Order of release: migration, then backend, then web.** The old API runs on the new schema; the new API does not run on the old one.

## Files

| Folder in R2 | What | Who can open it |
| --- | --- | --- |
| `videos/<user>` | Library clips | Public address with a random suffix; sent only to the owner, the portfolio, and whoever it was released to |
| `previews/<user>` | Watermarked review copies | Signed, expiring link |
| `docs/<user>` | Slips and 50 ทวิ papers | Signed link, for the owner and (slips) an admin |
| `orders/<order>` | Drafts and project footage | Signed link, for the two sides |
| `images/<user>` | Profile pictures, covers | Public |

## When something fails

| What | What happens |
| --- | --- |
| EasySlip is down or over quota | The slip waits for an admin; the buyer is told |
| The browser closes during checkout | The open payment is reused; a slip is taken for 3 days |
| Two slips, two tabs, two admins at once | The payment row is locked; a transfer number can be used once; nothing is handed over twice |
| A hired order is cancelled while its slip waits | Refused until the slip is decided |
| Paid work is called off | The refund is recorded as due and stays on the admin's list until marked done |
| The daily sweep does not run | Orders still advance when either side opens them |
| A clip used by a review link, portfolio or style pack is deleted | Refused, and the message names what uses it |
| A render fails or the tab closes | Nothing is saved; the original clip and project are untouched |
