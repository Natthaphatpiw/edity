# Security

What could go wrong with money, other people's data and unreleased clips, and what stops it. The last section lists what is **not** covered.

## Threats and controls

### Money

| Threat | Control | Where |
| --- | --- | --- |
| Paying less, or changing what is bought | The browser sends a kind and an id. Price, credits and label come from the server, and the slip must match the amount | `lib/payments.ts` |
| One transfer used twice | The bank's transfer number is unique among slips in review or paid, compared without spaces, dashes or case. When no service has read it, the admin must type it from the slip, so another photo of the same transfer is refused. The same picture is refused at upload | `payment_orders_slip_uidx` |
| A forged or edited slip | With `SLIP_VERIFY_KEY`, EasySlip reads the slip and the bank answers; the receiving account must match. Without it an admin compares the slip with the bank app | `lib/promptpay.ts` |
| A slip from someone else's folder | The file must be in the account's own `docs/` folder | `submitSlip()` |
| Two clicks, two tabs, two admins | Every change locks its row, in one transaction with what it hands over | `settle()`, `withOrder()` |
| Work starts without payment | "Pay" does nothing on a real creator's order. Only a confirmed payment starts it. Sample creators are the exception, and write no payout | `act()` |
| Test payments on the live site | `PAYMENTS_SIMULATED` and `PLANS_SELF_SERVE` are ignored on Vercel | `paymentConfig()`, `SELF_SERVE` |
| An admin takes or gives money by mistake | Each step needs a reason or a bank reference and is written to the change log, which the app cannot edit | `routes/admin-money.ts` |
| A creator asks another price on a campaign paid from a pack | The offer is refused: the price comes from the pack, and the form shows it as fixed | `packPrice()` |
| A brand changes the terms after a creator said yes | Creators not hired yet are asked again and cannot be hired until they answer. A hired order keeps the text both sides agreed to | `askAgain()` |
| Going past the plan's creators per campaign through the public post | Hires are counted at hiring, whatever way the creator came in | `hire()` |
| Farming royalties with a friend's templates | Every Pro member's month is worth the same, split between the templates they used | `royaltiesOf()` |
| A late Pro confirmation ending a paid Agency plan | Agency stays and gets the days Pro was worth | `handOver()` |
| Invite farming | One code per new account, within 14 days, after the email is verified, 5 friends, counted under a lock | `routes/referrals.ts` |
| Free previews used up at our cost | Once a month, verified email, zero credits. It ends at `PREVIEW_MAX_USD` or after two hours, and never gets the overdraft an ordinary edit has | `lib/credits.ts` |

### Who can see what

| Threat | Control |
| --- | --- |
| Reading another account's rows | Every query names the signed-in account. Someone else's id answers 404, not 403, so it does not confirm the thing exists |
| Reading the database with Supabase's public key | Row level security on every table, no policies |
| Contact details before payment | Never in public answers. They open to the buyer once the order is paid |
| Tax id, address, payout account | `creators.tax_info` is read only by the owner and the admin's payout list |
| An admin looking through orders | Reading one is logged, and contact details are left out |
| Copying a paid template without opening it | Lists and its page carry an outline: shots, words and song. Timing, motion, text styles and effects come only from `use`, after Pro or credits |
| Learning who viewed a profile | Only an employer profile's shop name is shown. Visitors are counted with a one-way key that changes daily; no IP or browser is stored. Rows older than 400 days are deleted |

### Unreleased clips

| Threat | Control |
| --- | --- |
| Finding the real file in the page | Its address is not in any answer until the clip is released |
| Removing the watermark in the browser | It is in the picture, not on top of it |
| Passing the stream's address around | Signed, and it expires |
| Guessing a password | scrypt hash; 15 tries per address and 300 per room a day; a new password ends old passes |
| Approving someone else's work | On an order only its buyer can approve. A guest's approval is a message: it releases nothing |

### Untrusted text

Profiles, briefs and comments go to the AI as marked data. Ids the AI returns are checked against the list it was given. The claim check is done with word rules, so text cannot argue with it.

## Secrets

In env only, never in the repo. `/health` and the admin pages show whether a key is set, not its value.

| Variable | If it leaks |
| --- | --- |
| `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` | Everything. Change them at Supabase / Vercel |
| `SLIP_VERIFY_KEY` | Someone can use up the EasySlip quota |
| `CRON_SECRET` | Someone can run the daily sweep early; it only does what is already due |
| `FILE_URL_SECRET` | Links to private files can be forged. Changing it ends every open link |

## Before taking real money

- [ ] `PAYMENTS_SIMULATED` and `PLANS_SELF_SERVE` are not set on Vercel
- [ ] The QR opens in a bank app with the right name, checked with a real ฿99 payment
- [ ] `CRON_SECRET` is set
- [ ] At least one account with `is_admin`, with a strong password
- [ ] `src/lib/site/legal.ts` filled in, terms and privacy read by a lawyer

## Not covered

- **Screen recording.** Nobody can stop a viewer from filming the screen. The watermark makes the copy useless, not impossible.
- **Library files are public addresses.** They have a random suffix and are only sent to people allowed to see them, but whoever has one can open it. Order files, review copies, slips and tax papers need signed links.
- **The owner may send a link without a watermark.** The app says so in the room.
- **Identity of creators.** Nobody checks an ID card or bank book before a payout; the admin does it by eye.
- **Two-step sign-in for admins.** Not built.
- **Follower numbers.** Typed in by the creator.
