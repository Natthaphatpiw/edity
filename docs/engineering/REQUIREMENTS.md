# Requirements and coverage

What the Creator OS / B2B / monetization work had to do, the rule each part follows, and whether it exists. Checked against the code on `feat/creator-os-b2b-monetization` (both repos) on 2026-12-13.

Status: **Built** = works end to end and was checked (how: [ACCEPTANCE.md](ACCEPTANCE.md)). **Partly** = usable, with the gap named. **Not built** = does not exist and is not advertised anywhere in the app.

## 1. Positioning rules

| # | Rule | How the app follows it |
| --- | --- | --- |
| P1 | Edity (editor) and Creator Hub are two places, one account | `/studio`, `/editor`, `/templates` on the Edity side; `/hub/*` for the creator's work; `/employer/*` for brands. Each has its own shell and first screen |
| P2 | The hub is understood in a few seconds | `/hub` signed out shows one sentence, one picture of a review room and one button; signed in shows what needs doing now |
| P3 | Three ways into the hub | The landing page, the finish screen (saves to the library), and the header |
| P4 | Separate pages for creators and brands | `/for-creators`, `/for-brands` |
| P5 | Nothing is claimed that does not exist | No invented numbers or testimonials; sample data carries a "ตัวอย่าง" tag; promoted cards are labelled |

The loop the product is built around: film → AI edit with the creator's own style → send a review link → fix from the comments → get paid with papers → turn the clip into ad versions.

## 2. Coverage

### Editing and paying

| Requirement | Status | Rule / gap |
| --- | --- | --- |
| See a result before paying | Built | At zero credits, a verified `standard` account can edit and render the first 15 s once a month, watermarked. Its AI bill is ours and stops at `PREVIEW_MAX_USD` |
| PromptPay top-up without losing the work | Built | One checkout window over any page; the page underneath stays mounted |
| Creator Pro ฿199 / 30 days | Built | One payment = 30 days. No automatic renewal: PromptPay cannot charge by itself |
| Pro discount on AI 10% | Built | All three pricing stages |
| Finish screen only saves to the library | Built | "บันทึกเข้าคลังวิดีโอ", with the project kept beside the clip |
| Library separate from the portfolio | Built | `/hub/videos`, `/hub/portfolio`. Free 5 clips / 2 GB, Pro 300 / 10 GB |
| Lemon8 3:4 version | Built | 5 credits. Rendered in the browser from the stored project, with cover title, caption and tags |
| 3 openings from one clip (Level A) | Built | 8 credits. The AI picks 3 lines from the clip; 3 files are rendered and saved |
| 1 body + 3 filmed openings (Level B) | Built | No AI needed unless the openings want subtitles |
| Editable project for the buyer | Built | +฿300 to the buyer, ฿200 of it to the creator. The buyer opens it in the editor after approving |

### Creator Hub

| Requirement | Status | Rule / gap |
| --- | --- | --- |
| Client review link | Built | Anyone with the link / password / listed emails; expiry; comments pinned to a moment; rounds; send comments to the editor's AI |
| Draft cannot be taken before payment | Built | Viewers get a copy with the watermark rendered into the picture. See [SECURITY.md](SECURITY.md) for what this does not stop |
| Media kit `/m/<handle>` | Built | Theme, accent, rate card, inquiry form that lands in the planner as a new deal; prints to PDF from the browser |
| Who looked at the profile | Built | Free: counts. Pro: which shop and which clip. Only an employer profile's shop name is ever shown, never a person |
| Quotation, invoice, receipt | Built | Pro. Printed from the browser; the numbers come from the creator's own records |
| 3% withholding, 50 ทวิ store, yearly export | Built | Nothing is assumed: the creator sets the rate. CSV export. It records; it does not file taxes |
| Unpaid reminders at 15 and 30 days | Built | A ready message to copy. Edity does not send it |
| Deal stages in the planner, brand history | Built | 7 stages; marketplace orders are placed by their own status |
| Fee arithmetic for Pro | Built | The plan page uses the account's own last 30 days, without deals brought from outside |
| Saved styles limit | Built | Free 1, Pro 30. Styles that came from a pack do not count |
| Post tracking (views, GMV) | Partly | Typed in by hand. There is no TikTok data connection |
| AI script, 3 openings, claim check, teleprompter | Built | Free 3 scripts a month, Pro no limit (credits still apply). The claim check is a word list with a reminder that it is not legal advice |

### Hiring

| Requirement | Status | Rule / gap |
| --- | --- | --- |
| Campaign with many creators, bulk invite, tracker | Built | 5 / 30 / 200 creators by plan, counted again at hiring; one payment can cover every unpaid hire |
| Guided brief, budget help | Built | Wizard with an AI first draft. The form adds up what the brand would pay with fees. The suggested range is the AI's guess from the brief, not market data |
| Agreement both sides accept | Built | The text is stored on the order with both acceptance times |
| Review room inside the order | Built | Approving in the room is approving the order |
| Prepaid packs 5 = ฿9,900, 10 = ฿18,900 | Built | One pack belongs to one campaign. Work called off gives the clip back |
| Creator's own client, 2% | Built | `/deal/<token>`: the client pays no fee, the creator pays 2% |
| Score for creators | Built | Shown from 3 finished orders; made from real reviews and on-time delivery |
| Employer plans | Partly | Free, Pro ฿1,990, Agency ฿4,990. **Seats and separate workspaces for agencies are not built** |
| Add-ons | Built | Featured job ฿299 / 7 days, profile boost ฿199 / 7 days, project file ฿300. A 48-hour job is a free choice that puts a label on the post |
| Tax invoice | Partly | Company details and the invoice number are stored, and shown only when `COMPANY_VAT_REGISTERED=1`. No e-Tax file |
| Spark Ads code | Built | The creator pastes it on the order; the brand copies it. No TikTok API |
| Launch guide after delivery | Built | Menu names in TikTok Ads Manager were written from memory and must be checked once in the real app |

### Templates and styles

| Requirement | Status | Rule / gap |
| --- | --- | --- |
| Pro uses every paid template | Built | Each Pro member's first finished clip per template per month is counted once |
| Free unlocks one template with credits | Built | 12 credits by default, kept for good |
| Royalty pool from Pro income | Built | The admin types the month's pool (15% is the published rate) and it is shared once. Every Pro member counts the same, split between the templates they used, so one member opening a friend's templates all day moves no extra money |
| Style packs ฿99–299 | Built | Free or paid; paid needs a before/after clip; Edity keeps 25% |

### Not in this round

Agency seats and workspaces, automatic renewal, e-Tax files, TikTok data, notifications by email or LINE, identity checks for payouts, automatic bank transfers to creators.

## 3. Money rules

`FEES`, `orderTotal()` and `orderNet()` in `src/lib/api/types.ts` are the only place these sums are written; both repos use them.

| | Ordinary | Pro creator | Pro / Agency brand | Creator's own client |
| --- | --- | --- | --- | --- |
| Added to the buyer's price | 5% | 5% | 2.5% | 0 |
| Taken from the creator | 10% | 5% | by the creator's plan | 2% |

- A creator's fee is fixed when the order is made, not when it ends.
- The price of everything sold is worked out on the server. The browser sends only what is being bought.
- One bank transfer can pay for one thing.
- The creator is owed once, when the order completes. An admin transfers it and records the bank's reference.
- A refund is recorded as due, then marked done when the money has gone back.

## 4. States

**Payment:** `pending → paid` (bank check) · `pending → review → paid | rejected` (an admin) · `pending → expired` (QR shown 30 min; a slip is still taken for 3 days).

**Order:**

```
awaiting_payment → in_progress → draft_submitted ⇄ revision_requested
draft_submitted → draft_approved → posted → completed
draft_submitted → completed          ad-only clip, nothing to post
any paid state → disputed → completed | refunded     an admin decides, with a reason both sides read
awaiting_payment → cancelled
```

A submitted draft or post with no answer for 72 hours is accepted automatically. This happens when either side opens the order, and once a day by the sweep. A dispute stops the clock. When a product has to be sent, the deadline starts when the creator confirms it arrived.

**Campaign member:** `invited → applied | declined → selected`, then the order's own state. When the brand changes the price, deadline, rights or agreement, `applied` goes back to `invited`: a yes counts only for the terms it was given to.

**Review link:** open → changes requested (round + 1 on each new version) → approved → real file released. On an order the buyer's approval releases it; outside an order only the owner can.

## 5. Waiting for a decision from outside engineering

These are kept apart on purpose. The code works either way; being allowed to operate is a different question.

| Item | Who | Why it matters |
| --- | --- | --- |
| Taking a brand's money first and paying the creator later | Lawyer | Edity sells the work and hires the creator, so it is written as a sale, not as escrow. Whether that fits the Payment Systems Act and the escrow law needs a Thai lawyer's answer |
| Withholding 3% from creators and issuing 50 ทวิ | Accountant | Needs a registered company. The admin page records the amount; it does not file it |
| VAT and tax invoices | Accountant | Leave `COMPANY_VAT_REGISTERED` unset until registered |
| Terms and privacy text | Lawyer | Rewritten for what the app does; the operator's name, address and contact in `src/lib/site/legal.ts` are empty |
| Claim checker word list | Someone who knows FDA advertising rules | It is a reminder, not a ruling |
