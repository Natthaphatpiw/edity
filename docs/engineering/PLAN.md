# Release plan

Phase 1 (building and checking) is done: see [PROGRESS.md](PROGRESS.md). What follows needs the owner.

## Phase 2: going live

Order matters. Each step can be stopped at without breaking the live site.

| # | Step | Who | Check |
| --- | --- | --- | --- |
| 1 | Run `edity_backend/supabase/migrations/2026-12-13-creator-os-b2b.sql` in Supabase → SQL Editor | Owner | No error. The live site works as before |
| 2 | Set the backend's env on Vercel (below) | Owner | |
| 3 | Merge and push `edity_backend` | Claude, when told | `/health` shows `db: true`; `/v1/payments/catalog` shows the mode you expect |
| 4 | Merge and push `etidy` | Claude, when told | `/hub`, `/employer`, `/for-creators`, `/for-brands` open |
| 5 | Pay ฿99 for real with one account | Owner | Credits arrive, and the sale shows on `/admin/revenue` |
| 6 | One whole order between two real accounts at a low price | Owner | Draft → review link → approve → payout on `/admin/money` |

### Env for the backend

| Variable | Needed | Meaning |
| --- | --- | --- |
| `PROMPTPAY_ID`, `PROMPTPAY_ACCOUNT_NAME` | To sell anything | Receiving account. Without both the app says payments are closed |
| `CRON_SECRET` | Yes | Any long random text. Without it the daily sweep answers 503 |
| `WEB_URL` | Recommended | Address used in invite links |
| `SLIP_VERIFY_KEY` | Optional | EasySlip v2. Without it an admin checks each slip |
| `PREVIEW_MAX_USD` | Optional (0.5) | Where the AI bill of one free preview stops |
| `COMPANY_VAT_REGISTERED` | Only when registered | Shows tax invoice details |
| `PRO_PLAN_DISCOUNT_PCT` | No change | 10 is now the default |

## Phase 3: first month

1. Watch `/admin/money` daily: slips, payouts, refunds, disputes.
2. Watch three numbers: preview → first payment; review links per creator per week; brands who arrive from a review link or a media kit.
3. Turn on EasySlip once slips take more than a few minutes a day.

## Phase 4: next, in this order

1. Email or LINE notices for drafts, approvals, offers and payments. Today people have to open the app, which makes the 72-hour rule harsher than it should be.
2. Checks before payouts: ID and bank account name.
3. Agency seats and separate workspaces. Until then the Agency plan sells bigger campaigns, client brand names and a review room without Edity's logo.
4. Real results from TikTok instead of numbers typed in.
5. e-Tax files, if the company is VAT registered.

## If something goes wrong

| Problem | Do |
| --- | --- |
| The web is broken | Vercel → Deployments → promote the previous one |
| The API is broken | Same on the backend. The old API works on the new schema |
| The database | Nothing to undo: the migration only adds |
| Stop taking money now | Remove `PROMPTPAY_ID` and redeploy. Payments already made stay, and admins can still confirm slips |
| Slips wrongly refused | Remove `SLIP_VERIFY_KEY`: slips go to an admin |
