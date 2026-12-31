# 🎛️ Tillroll

Your Revolut spending by week, month, year or all time, by store and by category. Tillroll compares each period with
your usual one (or, for the current period, with the previous one at the same point) and points out what changed:
the categories that moved, your top store, new stores, the biggest payment, your big spending day and the payments
that come back every month.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/desktop-overview-dark.png">
  <img alt="The overview on a computer: the month on its screen, the categories as knobs, the latest payments" src="docs/screenshots/desktop-overview-light.png">
</picture>

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/phone-overview-dark.png">
    <img alt="The overview on a phone" src="docs/screenshots/phone-overview-light.png" width="260">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/phone-categories-dark.png">
    <img alt="The categories on a phone, each with its share and change" src="docs/screenshots/phone-categories-light.png" width="260">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/phone-payments-dark.png">
    <img alt="The payments on a phone, day by day" src="docs/screenshots/phone-payments-light.png" width="260">
  </picture>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/desktop-calendar-dark.png">
  <img alt="The calendar: a whole year, one square per day, darker the more was spent" src="docs/screenshots/desktop-calendar-light.png">
</picture>

The screenshots show the sample data (Try it with sample data on the first screen), in your theme, light or dark.

Nine views, under a period bar like a CD player's (the date in red digits, which opens a keypad of months, then back,
forward, today and sync) that stays at the top: in a sidebar on wide screens; on a phone, a tab bar holds
Overview, Payments, Categories and Stores, and the ⋯ menu opens the Calendar, Money, Career, Trips and Fun stats:

- **Overview**: what you kept, as a till roll of money in, spent (day by day against the month before, past months
  too), savings and what stayed in the bank, with a level meter of what came in and went out and two tape reels with
  their counters (how much of a usual month is spent, with a mark for what usually is by today and the euros between the two, and how far the month is), then what to put aside (the income tax when the month before's pay took none, as a month lives on the pay of the month before, and the savings
  goal on top), each ticked once savings cover it; the balances, bank by bank, then the savings, account by account; the chart (spending, with what went to savings beside
  it), the categories as knobs (a tap opens the group in Categories), the top stores, the regular payments (by month, or by year with the bills that come once a year and what each cost a year ago), the budgets, the latest payments (each with its category to change, new
  ones sliding in as a sync brings them, and a "new payments" button to reach them when they are off the screen) and a
  few quiet notes on what stands out.
- **Calendar**: a whole year, one square per day, darker the more was spent, any year with data. A day lists its
  payments beside the months (at the bottom on a phone); a shift-click, or "Extend to another day", picks a run of
  days, like a trip, and its payments can get one label together, unticking the ones that do not belong. A month's
  name opens it in the overview.
- **Categories**: the total, each group of categories (Food, Hobbies...) as a channel of a mixer, a tap showing its trend and its
  categories (with what each bought and sold, when it sold something), the budgets (typed on a keypad), and the **Labels**: each label with its total, payments and dates, to open, and after Edit, to make a
  trip, rename or delete everywhere. **Trends** shows a small bar chart per category
  instead (twelve months in the month view, each its own scale, two by two on a phone); one opens the category: its
  month by month, its average and where the money went over the last twelve months.
- **Stores**: with a search, a pencil on each store (name and category, the stores merged into it, look-alikes to merge
  in), and the **possible duplicates** deck, offered above the list when some stores may be the same.
- **Payments**: the total, by day like a bank statement or by amount or store, with a search ("lidl or aldi" finds
  either) and filters by category (one or more, or a whole group) and by bank; switches show what is not spending and
  the moves between your accounts, or hide money in (refunds, paybacks, sales) to see only what went out. The
  overview's Money in opens the payments it adds up, then, apart, what was sold and put in a category ("+€130 of sales" under it).
- **Money**: the net worth (what the month added, month by month) as a level meter per account, the savings in one case
  and the current accounts in another; where the period's money went (a flow from what came in, sales and refunds too, to
  each category and to savings); and what each month kept, with a ring filled by how much of its savings goal went to
  savings (a goal set from any month on; the receipt's Put aside list ticks it, on top of the income tax to put aside),
  the months in a row that reached it and how far ahead or behind its pace the year is. Pick a meter for the account
  beside it: a bank's balance over time, or a savings account, in the order you choose (an assurance vie, a livret,
  Revolut's savings, a PEA, a flat's share added by hand): its value over time, a step at each transfer, the room left (or "full") under an LDDS's, a Livret A's or a PEA's ceiling, what its value earns in a year at its interest rate, what was paid in, year by year, and, from a value typed now
  and then, how much it grew (counted from the first value the bank's payments in Tillroll cover,
  so an old statement's value only draws the chart). "What your savings earn" sets each account's yearly rate beside what
  a Livret A would have paid on the same money. An assurance vie's yearly statements add every payment, fee and
  interest since it opened, and its funds (see [Assurance vie statements](#assurance-vie-statements)). A PEA's value
  works itself out from its trade notices and its shares' daily price (see [PEA trade notices](#pea-trade-notices)), with a ring of what it holds and what each share gained or lost. An account no
  payment shows can be added by hand (a transfer labelled with its name counts there, for a bank that words the transfers to two livrets the same); a closed one leaves the total for a folded "Closed accounts" list. Open Banking
  only reaches payment accounts, so an assurance vie, a livret or a PEA cannot be connected itself.
- **Career**: your payslips and tax notices back to your first job (see [Payslips](#payslips)): this year's income tax
  taken alone and what is still to pay (with the rate impots.gouv.fr gives you now); salary and income tax year by year
  in one chart, each year's tax from its notice beside what pay took; the pay month by month, split into net after tax,
  income tax and contributions, with the base salary marked; each job with its raises, its employer's BSPCE or stock
  options (how many can be bought now), and time on Pôle Emploi; every payslip.
- **Trips**: the labels marked as trips, on a map and side by side (what each cost, by category and by day), then the
  train tickets.
- **Fun stats**: each year on a disc, its months as a pile of cassettes (top stores as the track list), your year in a few numbers, an average day by weekday, spending by hour, the biggest day, the longest
  runs with and without spending, the most loyal store, coffees, hobbies (with what the bike costs per km and the helicopter per flight), the payday effect.

A payment shows its time when the source gives one: statements do, and a synced Revolut payment carries it in its id
(its day comes from there too, as Revolut's own date is in UTC). Other banks only give the day: there the sync notes
when it first saw each payment, shown as "~15:05" when that was the same day. Each day lists its payments newest first,
so new ones arrive at the top. A small search link beside a store's name looks it up on Google, for names that say
nothing.

**Categorizing.** A payment's category is a button: it asks whether the choice is for its store (every payment there,
past and future), for its store from this payment on (the earlier ones keep theirs), or for this payment only (an
Amazon gift among household shopping, marked with a dot). Once two payments of a store
and amount have the same category of their own, the next ones of that amount take it too: two monthly transfers to one
account, a loan and its charges, sort themselves. Ticking
payments (shift-click for a run) gives one category or one label to all of them. **Stores to sort** goes through the
stores Tillroll is unsure about (no clue from the bank, only the broad shop merchant code, or a transfer to someone),
or every store still on a guessed category, biggest first: Keep accepts the guess, one tap on a category files the
store, and on a keyboard 1 to 9 pick a category and Enter keeps. **Payments to check**, on the Overview, does the same
one payment at a time.

**Editing.** Edit categories shows each group's categories as chips in its colour: a tap renames one, changes its icon (about a hundred to pick from),
moves it to another group or out of spending; it also adds new ones. The Hobbies group gives each of its categories a
tile in Fun stats. Edit stores lists every store: rename it, pick its category, or tick the ones that are the same place
to merge them under one name (the second one ticked keeps its name unless another is picked, and the merge keeps a
category picked by hand). The **possible duplicates** deck shows stores whose names share a rare word ("Ar Roue Morvan"
and "Tavarn Ar Roue"), most payments first: merge them, or mark them "not the same" and they never come back. A rename
is a merge into the new name, so both can be undone; renaming a store to another store's name asks first. A change of
category, and taking off a label, a budget, a savings account or a value, says so in a notice at the bottom of the
screen with an Undo. A payment's category is picked from a list by group; a slide switch says if it goes to this payment, from here on or to its whole store (which asks first when it changes other payments), and a small screen lights the payments it would change.

**Refunds** are money back from a store: the bank calls it a refund, or it is exactly what a card payment there cost.
Each one is matched with the payment it gives back (the latest one at that store in the 180 days before, the same
amount first), and that payment then costs what is left, in its own week and month: a flight refunded in April makes
March cheaper, not April. Payments shows "refund of 12 Mar" on the refund and "refunded" on the payment. A refund with
no payment found lowers the spending of the week it came in. Money in that paid for a sale Colisée knows is a sale,
never a refund of something bought at the same marketplace. A refund Colisée knows of an order (one item sent back)
finds its money in by amount and day, even named after you, and gives back that part of the order's payment. A refund
named after you shows at the shop it comes from.

**Paybacks** are money in that pays a payment back (a friend's share, something sold later): link it by hand from the
money in's sheet, or tick both in Payments and press Link as payback, and the payment costs that much less in its own
month (what it still costs shows under its amount). A pending payment can be picked too: the link follows it once
booked. The money in's tag ("pays back Airbnb, 14 Jun", or "refund of") names that payment by its label when it has one,
and shows it among the ones around it.

**Left out of every total**, spending and money in or out alike:

- **My accounts** (moves between them): pockets, savings, top-ups, currency exchanges, and transfers that name the
  account holder (the synced accounts' names, "Jean Dupont", also cut short by the bank as "JEAN DUPON").
  With two banks connected, the other side of such a move (the same amount the other way at the other bank, up to 3 days
  apart) goes there too, like a card payment to Revolut from the other bank, and a transfer in your own name is called
  after the other bank ("From Crédit Coopératif"). A transfer BoursoBank words "Virement depuis BoursoBank" is taken as
  one to the PEA. A payee put in Transfers by hand still goes there for those payments:
  Transfers is for money sent to other people. The moves to and from a savings account the
  Money page lists (found or added by hand) show as **Savings** instead: Tillroll sets it from those accounts and it is
  never picked (picking My accounts keeps it), left out of the totals the same way. A payment to the PEA shows so while
  still pending; its value counts it once booked.
- **Ignored**: tick payments in Payments and press Ignore (its notice's Undo, or Count again, undoes it), or pick
  Ignored as a category, for a store or one payment (the "Not spending" switch shows them in the list): a deposit, a purchase made for someone who paid it back, the sale of a flat. An ignored move
  to a savings account still counts in what that account was paid in, but not in "to savings" or the kept chart.

**Labels** go on single payments: the # next to a payment adds one (the labels already in use show as chips to tap, the
last used first, found by their words in any order). A pending payment's labels and category follow it once the bank
books it. The owner's choices are kept in the site store, so they follow to every device; a visitor's stay in their
browser. The owner's page opens at once on the copy kept on the device, even with no network (a service worker keeps the
page and its files, `public/sw.js`), and a knob turns while the new payments come in (beside Latest payments
too). On opening, and back at the front after a minute or more away, one call syncs the banks (all at once) when their
last sync is over 5 minutes old and brings the data, or only "unchanged" when the copy on screen is still current, so a
slow connection downloads it once at most. The payments and Colisée's orders, nearly all of it, come only when they
changed (`api/_lib/data.ts`).

**Order photos**: the owner's payments at a shop show what they bought, the photo of the order from
[Colisée](https://github.com/ValentinMumble/colisee) (his app for shop and second-hand orders, on the same Redis
store), matched by shop (or a marketplace's seller, as BrickLink's stores), amount and date (an order charged in two or
three parts that day too; a sale made in person by amount and date alone, when only one payment fits), with a small label of its title; a tap opens the order there. The orders matched are saved
for Colisée (`tillroll:order-payments`, each with
its first payment's day), where those orders link back: `#order=<key>` opens the payment list around their payments,
marked. The order's title also suggests a category
for its payment ("Bike?" next to it, and first in its category sheet), learnt from the categories picked for single
payments with an order: an Amazon order of bike pedals goes to Bike, not to Amazon's Shopping. Two words side by side
(a brand, a model) count more, so one order of a brand is enough for the next one.

## On the iPhone

In Safari, Share, then Add to Home Screen: Tillroll opens full screen like an app, with a tab bar for its four
sections (Overview, Payments, Categories, Stores), and a swipe sideways slides between them. Tillroll looks like
a small machine on every screen (a grey or black case, keys with a light, a dark screen, red digits, pixel icons on knobs), in light and in
dark (its main dark colours come from the author's Usage page, shared with Chords, HK and Flightdown (the script in `index.html`, remove it to keep your own)); on a phone it also has large titles, and sheets that rise from the bottom, stay above the keyboard and close with a swipe down anywhere on them. A home-screen app keeps its own cookies,
apart from Safari's: the owner enters their key once there, through the Owner key link at the bottom of the page.
On opening (until something is tapped) and coming back to the front (at most once a minute), it reloads itself when
a newer deploy is out, so it never sits on an old version. It opens straight on its loading screen, drawn before its
script runs (there is no iOS launch image: iOS swapped it for the page with a white flash). The logo goes back to the
overview without loading the page again.

## Several banks

The owner can connect more than one bank (Manage banks, in the sidebar or the ⋯ menu, which also disconnects one; each
bank shows on its own row with its last sync): Revolut, Crédit Coopératif and BoursoBank (Enable Banking's Boursorama
Banque) come first in the picker, any bank Enable Banking covers in the chosen country works. Each bank keeps its own
session, access end date and last sync; Sync and the daily run sync them all, and one bank failing does not stop the
others. In Enable Banking's free mode, link the bank's accounts in the Control Panel (Activate by linking accounts)
before connecting it here. BoursoBank's card lines ("CARTE 05/12/26 CAFE POP CB*1234", "AVOIR" for a refund) give the
store, and the day the card was used. It lists a card payment on both the account and its card, pending then booked: the
two count once, and the card's own balance is left out. A bank's balance is its expected one when it sends one: it takes
off the card payments still pending, which BoursoBank's booked balance waits days for. Crédit Coopératif only sends its
booked one, so the card payments its deferred card has not debited yet are taken off here. A €0 card payment (a shop
checking the card: Amazon, Apple, a hotel) is left out. A transfer to one's account at another bank is never taken for a
move to the livret, though it names the holder like one. Only Revolut gives the time of a payment (in its id): the other
banks give the day.

**Import files** takes statements, payslips, tax notices, BPCE Vie's PDFs and PEA trade notices, several at once (picked, or dropped on its
window): each goes where it belongs, and one that cannot be read leaves the others alone. Its window lists what is in,
kind by kind and bank by bank, what comes next, and what is missing: a payslip 5 days after its pay reached the bank, a
tax notice from September, BPCE Vie's year from April, a month or a year missing between two, a hole between a bank's
last file and its first sync. The button counts them, and "I don't have it" stops one from being asked for.

Statements fill the history before a bank's sync starts (where they overlap, the synced rows win, bank by bank).
Import Revolut's (Excel or CSV), Crédit Coopératif's CSV export, or PayPal's activity download (paypal.com, Activity,
Statements, Activity download, as CSV; in English or French). Crédit Coopératif's export uses the bank's own
category as a clue, and words each line like the sync does ("PRLV BPCE Vie", "VIR SEPA AKENEO"), so stores sorted
on synced rows stay sorted in the older months. Its deferred debit card does not list card payments one by one: each
month's debit becomes one payment, "Carte ...7497 (débit différé)", on the last day of the month it pays for. Import
the card's own CSV export too (same columns, one line per card payment) and those monthly debits make way for the
payments they paid, each on the day it was made: a monthly debit leaves when the card lines debited that month add up
to it, to the cent. Card texts make one store whether they come from the sync ("CB CAFE POP FACT 270826") or a
statement ("CAFE POP"). Synced
card payments keep the day they were made ("FACT 270826"), not the day the card is debited.

**PayPal** connects like a bank (or comes in through its activity download) and names the shop of each payment, where
the bank only says "PayPal". A bank payment to PayPal of the same amount, up to 4 days apart, is the money that paid
it: it goes to My accounts, so the purchase counts once, at its shop. In another currency the shop's name
matches them instead. Money between PayPal and the bank, and currency conversions, are between one's accounts too.
Payments and the latest payments show each payment's bank as a coloured initial: R, C, P.

## Run your own

You need an Enable Banking account (free), a Vercel account (free) and about 15 minutes.

1. **Fork this repository** and import it in Vercel. In the project's Storage tab, add an Upstash Redis store: Vercel
   adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`. The functions run in London (`regions` in `vercel.json`), next
   to the store in eu-west-2: every page load reads all the payments, so keep them in the same region.
2. **Register an Enable Banking application** in the [Control Panel](https://enablebanking.com/cp/applications):
   - environment: Production;
   - let the page generate the key: it downloads `<application id>.pem`, keep it safe;
   - redirect URL: `https://<your site>/api/callback` (Enable Banking refuses `http://` and local addresses);
   - the privacy and terms links and the email are not checked in restricted mode.
3. **Activate it by linking your accounts**: "Activate by linking accounts" in the Control Panel, log in to Revolut and
   link every account you want to see. The application can then read those accounts, and only those.
4. **Set the variables** in Vercel (see `.env.example`):
   - `OWNER_KEY` and `CRON_SECRET`: two long random strings (`openssl rand -hex 32`);
   - `ENABLE_BANKING_APP_ID`: the application id;
   - `ENABLE_BANKING_PRIVATE_KEY`: the content of the `.pem` file;
   - `BANK_COUNTRY`: the country Enable Banking lists your Revolut under, like `FR` (default) or `SE`. Another bank
     works too: set `BANK_NAME` to its name as Enable Banking lists it;
   - `ENABLE_BANKING_REDIRECT_URL`: `https://<your site>/api/callback`. Production would find it alone, but with it
     set, a local copy pulled with `vercel env pull` sends the bank back to the site too.
5. **Connect**: redeploy, open `https://<your site>/#owner=<OWNER_KEY>` once and click Connect Revolut. Revolut asks
   you to approve in its app, then sends you back.

Owner mode is a cookie: the page sends the key to `POST /api/login` once, and the server answers with an HttpOnly,
Secure cookie that lasts a year (derived from `OWNER_KEY`, so changing the key signs every browser out). Cookies set
by the server keep their lifetime in Safari, unlike the page's own storage, which Safari clears after 7 days without a
visit. Each browser needs the key once: the `#owner=` address, or the Owner key link at the bottom of the page. Leave
owner view, at the bottom too, ends it.

The first sync runs right after you connect and fetches as far back as Revolut allows: many banks give the full
history only in that first hour. Then a sync runs every day at 05:00 UTC (Vercel Cron, `vercel.json`) and each time
you open the page, when the last one is more than 5 minutes old. For older history, import statements: where they
overlap the bank's history, the bank's rows win.

The access lasts as long as the bank allows (often 180 days). After that the page offers to reconnect. Banks allow a
few background syncs a day (often 4); syncs you start from the page do not count against that.

## Assurance vie statements

BPCE Vie's yearly "Relevé de situation détaillé" (one PDF a year, from the insurer's site) lists every payment, fee,
interest and switch between funds, and the value fund by fund. Import files takes it: Tillroll reads it in the
browser (pdf.js, loaded only then; the PDF never leaves the device), adds its lines and values to the assurance vie's,
and keeps a statement imported twice once. The contract number is left out. Import each year's when it comes, or
several years at once. The payments they list before the bank data count as paid in, and their values
join the ones typed.

## PEA trade notices

BoursoBank's "Opération de bourse" (one PDF for each buy or sale, under Documents) says how many shares, of what, at what
price and for how much. Import files reads it in the browser, like the statements above, and leaves out the name, the
address and the account number. With the payments to the PEA, the notices give its shares and its cash; a buy no payment
explains counts as money paid in. The server looks up each share's price once a day on Yahoo Finance (with the daily sync,
when a notice comes in, and on "Check the price now"; a day its daily prices leave blank takes its last hourly one), so the PEA's value, what it grew and its chart follow without typing. Yahoo is asked for a
share by its ISIN, then by its name when the ISIN gives no Paris listing, never how many you hold. It is not an official service: if it stops, the last price stays, and after a
week the value can be typed again. Only a PEA in euros is read, and a share split is not followed. A visitor's PEA keeps
the price it last paid.

## Payslips

French payslips (bulletins de paie) and income tax notices (avis d'impôt) go to Career: Add payslips or Add tax
notices there, or Import files, takes their PDFs. Tillroll reads them in the browser and keeps the figures only
(for a payslip: gross, base salary, bonuses and on-call, contributions, taxable, income tax, net, the employer and the
job; for a notice: the year's salaries, taxable income, tax, what pay took and the balance), never a name, a number or
an address. It knows Akeneo's two payslip layouts and Sage's. A scan has no text: `node scripts/read-payslips.ts
<folder>` reads a whole folder on a Mac, scans included (macOS's text recognition, `scripts/ocr.swift`), checks each
payslip adds up, and `--import <site>` sends them in owner mode; `--out` writes them to a file to fix by hand, and
`--from` sends that file.

BSPCE and stock options an employer granted show under its newest job, from their grant letter's figures (how many, the
price of each, the cliff, the share then and each quarter after it, when they lapse). There is no form for them: the
owner sends them with `PUT /api/sorting?part=grants`.

## How it works

- `api/`: Vercel functions. `login` and `logout` start and end owner mode, `banks` lists the banks for the picker,
  `connect` starts the bank authorization, `callback` takes the bank's answer and runs the first sync, `sync` runs a
  sync (the daily cron, or the owner's page, which gets the data back with it, or "unchanged" when the version of
  the data it sent is still the latest), `data` returns the owner's
  transactions, `sorting` saves the owner's choices (categories per store and per payment, categories, merges, labels,
  trips, stores marked not the same, savings values and statements, PEA trades, payslips, tax notices, files one does not have,
  grants, budgets), `import`
  saves the owner's statement
  rows, `disconnect` ends the access.
  `sorting`'s parts are in `_lib/sorting/`, one file per subject. `_lib/bank.ts` talks to Enable Banking: requests are signed with the application's key (an RS256 token made with
  `node:crypto`, no library). `_lib/prices.ts` looks up the PEA's share prices.
- Redis keys, all `tillroll:*`: the bank sessions, the booked transactions by id (stored lean, without their id and
  the usual values: euros, booked, from a statement), the pending ones from the last sync, and the owner's choices
  saved by `sorting`. `data` also reads Colisée's `colisee:orders`
  (read only, `_lib/orders.ts`), and `src/orders.ts` matches them to payments.
  A page says what it has, and `_lib/data.ts` reads only what changed since: the payments and orders the change logs
  name, and the small lists whose digest (made in Redis) differs.
- `src/`: the React page. `importFiles.ts` tells imported files apart, `files.ts` finds the missing ones, `statement.ts` reads the banks', `stores.ts` and `categories.ts` name and sort the
  payments, `rows.ts` turns them into rows (`pairing/` pairs the moves between one's own accounts, PayPal and refunds), `report.ts` builds
  the totals, the chart series and the insights, `sample.ts` makes the sample data. `useData.ts` holds the data,
  `data/` has the changes made to it, one file per subject; `useFigures.ts` works out what the
  views show, `App.tsx` picks the period and lays out the page, `components/Views.tsx` and `components/Dialogs.tsx` draw
  the view and the dialog open, and the views of the ⋯ menu load apart (`onDemand.tsx`). The styles are in `src/styles/`, listed in
  order by `src/index.css`. Tests: `npm test` (Vitest).
- Visitors' data never reaches the server: no route accepts it without the owner's cookie (or the key).

## Develop

Node 24, as on Vercel (`.nvmrc`, `engines` in `package.json`).

```sh
nvm use
npm install
npm run dev   # http://127.0.0.1:5192, serves api/ too (local-api.ts)
```

The visitor side needs nothing else. For the owner side, pull the variables with
`vercel env pull .env.local --environment=production` and open `http://127.0.0.1:5192/#owner=<OWNER_KEY>`. Local and
production share the Redis store, so they show the same data; the local page never syncs the banks by itself, only on
Sync. Enable Banking only sends the bank's answer to an https
address: Connect Revolut from local goes through the production callback and lands on the site.
Before a commit: `npm run format`, `npm run lint` and `npm run build`. The app icon is drawn in `design/app-icon.svg`;
`sh design/render-icons.sh` renders it to `public/`. The categories' and facts' icons
are drawn in `src/icon-shapes.txt`, a `#` for each pixel.
