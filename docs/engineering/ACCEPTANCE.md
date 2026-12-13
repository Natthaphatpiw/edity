# Acceptance

What each part has to do, and how it was checked. Three kinds of check:

- **API** = `npm run test:api` in the backend: a script that plays real accounts against the whole API on an empty Postgres 17 and a local file store. No AI calls, no money. The name in quotes is its section.
- **Browser** = done by hand on a local copy of both apps, with test accounts.
- **Not checked** = named as such, with what to do about it.

## Criteria

| # | Given / when / then | Checked |
| --- | --- | --- |
| A1 | **Buying.** A kind and an id are sent → the server sets price and credits; buying again reuses the open payment; another account cannot open it | API "payments: an admin checks the slip" |
| A2 | **Slip, admin.** A slip gives nothing until confirmed; confirming twice gives once; refusing needs a reason the buyer sees; the same picture or transfer cannot pay twice, and a slip nobody has read cannot be confirmed without the number on it | API, Browser |
| A3 | **Slip, bank.** Wrong amount or a fake is refused; a good one gives credits at once; when the service is down an admin decides | API with a stand-in for EasySlip. **Not checked with the real service** |
| A4 | **Closed.** Without a PromptPay account nothing can be bought, and the app says so | API "payments: closed" |
| A5 | **Plans.** Pro lasts 30 days; renewing early adds 30; monthly credits are not given twice; a Pro transfer confirmed after Agency was bought does not end Agency | API "plans" |
| A6 | **Checkout keeps the work.** It opens over the page and the clips picked in the studio are still there after paying | Browser |
| A7 | **QR.** Codes for several amounts are read by a scanner and carry the right account and amount | 10 of 10 read by macOS's scanner. **Not checked with a Thai bank app** |
| A8 | **Free preview.** Only at zero credits, once a month, its calls cost the user nothing, and it ends at the cost limit or after two hours, with no way round | API "see 15 seconds before paying" |
| B1 | **Order.** Fees by plan; a stranger gets 404; pressing pay starts nothing on a real order; money starts the work | API "an order, start to finish" |
| B2 | **Review on an order.** Sending the link sends the draft; the buyer sees only the watermarked copy; the creator cannot approve their own; approving releases the file and moves the order | API "review room on an order", Browser |
| B3 | **Finishing.** The creator is owed once, with the right sum; paying out needs a reference; tax withheld is recorded | API "finishing the order" |
| B4 | **Dispute.** An admin reads the order (logged, no contact details), decides with a reason; a refund is the full amount and no payout is written | API "a dispute", Browser |
| B5 | **72 hours.** A quiet buyer approves automatically | API "the daily sweep" |
| B6 | **Project handoff.** The creator attaches the project, the buyer opens it in the editor with its footage and pictures | Browser, with the local copy wiped in between. **One browser, not two computers** |
| C1 | **Review link, no order.** Free: one a month. Password: nothing is shown, not even the title, until it is right; guessing is stopped; a guest's approval releases nothing; the owner releases | API "a review link outside an order", Browser |
| C2 | **Deal link.** The client sees it without an account, pays no fee; the creator pays 2%; one client takes it | API "a deal link for the creator's own client" |
| C3 | **Media kit.** No account id or email; a draft profile is not public; a visitor counts once a day; an inquiry becomes a deal | API "media kit", Browser |
| C4 | **Finance.** Gross, withheld and net add up; 20 days unpaid is a reminder; Buddhist years work; someone else's paper cannot be attached | API "finance", Browser |
| D1 | **Lemon8, 3 openings, filmed openings.** Files are really rendered, at the right size and length, and land in the library | Browser. The AI's answer was stood in for. **Subtitles on filmed openings not checked** |
| D2 | **Planner.** Calendar, deal board, script, risky word swapped, teleprompter, idea saved | Browser. The AI's answer was stood in for |
| E1 | **Campaign.** Invite, answer, hire, one payment for all, tracker, deadline from the day the product arrives, ad-only clips finish on approval. New terms after a yes ask the creator again; the free plan hires five, not six; a client's brand survives a rename | API "a campaign for several creators", "terms that change after a yes", "a client's brand on an agency campaign", Browser |
| E2 | **Pack.** Five clips, one campaign, price and rights fixed by the pack, each hire uses one; an offer at another price is refused | API "a prepaid pack", Browser |
| E3 | **48-hour job.** The option sets the date and the post carries the label | Browser |
| F1 | **Style packs.** Price limits, sample needed, the feed does not give the style away, 25% kept, sold packs are not deleted | API "style packs and templates". Browser: a paid style was bought with a slip, confirmed by an admin, and the buy button became "ใช้ในสตูดิโอ" |
| F2 | **Templates.** Pro uses all; 12 credits once unlocks one for good; one Pro member counts once a month, however many templates they open; a month is shared once; a paid template not opened yet shows no timing, motion or effects | API "style packs and templates", Browser |
| G1 | **Invites.** Not your own code, not an old account, nothing before the email is verified, five friends even when seven come at once | API "invite a friend" |
| H1 | **Phones.** No sideways scrolling at 375 px on the hub, employer and public pages | Browser |
| H2 | **Links.** Every address in the app's code leads to a page that exists | Script over the source |

## What has to be tried once on the live site

1. Scan the ฿99 QR with a bank app: name and amount are right. Pay it.
2. With EasySlip on: a real slip is accepted, and the same slip is refused the second time.
3. One script, one Lemon8 version and one smart brief with the real AI (a few baht).
4. A review link opened on an iPhone through LINE: the clip plays, a comment lands on the right second.
5. A project handed to a brand on another computer.
6. TikTok Ads Manager's menu names against the launch guide.

## Running the checks

```bash
# backend: needs an empty database named by DATABASE_URL, never the live one
npm run typecheck && npm run build:vercel
npm run fake-blob          # in another terminal
npm run test:api

# web
npx tsc --noEmit && npm run lint && npm run build
```
