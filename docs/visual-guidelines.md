# Visual guidelines

How Tillroll looks and reads. Follow these for every screen, and update this file when a rule changes. The styles
live in `src/styles/`, one file per area, imported in order by `src/index.css` (the tokens are in `base.css`).

## Colours

- Use the tokens on `:root` (`--page`, `--surface`, `--surface-sunk`, `--ink`, `--ink-soft`, `--muted`, `--line`,
  `--axis`, `--accent`, `--up`, `--down`, ...). Never write a hex value in a component or a new rule. Each token has a
  light and a dark value (`prefers-color-scheme`), so a screen built from tokens works in both themes.
- **Ten dark colours are shared** with Chords, HK and Flightdown: `--page`, `--key`, `--line`, `--ink`, `--muted`,
  `--orange`, `--digit`, and good, careful and bad (`--good-on-dark`...). Blue stays Tillroll's own. The Teenage Engineering card on Usage changes them in all four at once (the script in
  `index.html` reads them and keeps them on the device). So in dark mode a shade that goes with one of them (a panel, a
  key's edge, the receipt's screen) is mixed from it with `color-mix`, never a value of its own. Change a built-in value
  in all four apps, HK's Mac app (`Theme.swift`) and Usage's `api/_lib/theme.ts`.
- **Categories have colours, their group's** (`--cat-1` to `--cat-7`, `--cat-grey`): each spending category is in one of
  seven fixed groups (`GROUPS` in `src/categories.ts`: Food, Home and bills, Transport and travel, Going out, Hobbies,
  Shopping and personal, Everything else), each group has its own slot, Everything else (cash, other, transfers) and
  anything that is not spending are grey, but Savings (the moves to and from the savings accounts, set by Tillroll,
  never offered in a picker: `categories.pickable`) wears the savings' `--saved` green. Categories
  of one group share its colour and are told apart by their names. Get one with `colourStyle(categories.colours[key])`
  (a group's with `groupColour`), which sets `--cat` on the element. They come from the EP-133's screen and the BC-1's
  keys: food orange, home blue, hobbies steel blue, transport tan, going out magenta, and shopping the ink itself
  (white on a dark page, black on a light one), so its line on a fader's light cap is dark in both modes.
- Category colours go on **rings, faders, bars and dots** only (`.ring`, a fader's line, a bar's fill, `.cat-dot`, the
  left edge of a category's chip, the line at the foot of its square key). Text never wears them: it stays in `--ink`, `--ink-soft` or `--muted`.
- Never let colour carry meaning alone: a category's colour always comes with its icon or its name, and up or down
  (`--up` for more spending, `--down` green for less) always comes with an arrow. `--up` is for text; a shape (a bar, a
  budget gone over) takes `--up-fill`, brighter.
- **Green is money kept**: `--down` in text, `--saved` as a shape (money put in savings, what a month kept, a goal's
  ring, a savings account's lights). Savings were a pale yellow once, the only pastel of the machine and its largest
  shapes: never bring it back. Money in a bank is the ink's, never green.
- The look is **a small machine in the spirit of Teenage Engineering's**, on every screen: a matte case (`--page`,
  light grey, or a very dark grey in dark mode, never full black), keys that stand a little proud of it, a dark screen for the receipt, icons on knobs, and,
  from a CD player, red digits and square keys in a black bed (`machine.css` and the files after it in `src/index.css`).
  Nothing is see-through but the phone's dock, and nothing has a fill it does not need: hairlines (`--line`) part the
  page.
- **The phone's dock is the one thing in glass** (`.tabbar`), the same recipe as the docks of Statva, Chords and hk: a
  capsule, the page's colour at 30% (`--dock`) under a sheen and two bright rims (`--dock-sheen`, `--dock-edge`) with
  `blur(14px) saturate(190%)`, so what scrolls under it shows through. A grey lens (`--lens`) slides under the chosen
  tab, whose icon is orange; its labels are in the system's type, 10px. While the receipt's screen passes under it, it takes
  the dark mode's glass (`is-over-screen`), so its labels stay readable in light mode. Solid with "Reduce transparency",
  and the lens jumps with Reduce Motion.
- **The receipt is the screen** (`--screen`, and the `.receipt` block of tokens): black on the light case, on
  the dark one a grey a little lighter than it, with light text in both modes. A dark rim runs inside it (`--screen-rim`); the thin line around it
  (`--screen-edge`) is grey on the light case and stays faint on the dark one, never a bright outline. The small
  windows of the red digits and the beds of the square keys (`--bed`) are the same black in both modes, so on the dark case they look cut into it. A window also has a thin rim (`--window-edge`), or the
  nearly black case would swallow it.
- **Red digits (`Digits`, `--digit`) are for counts and dates**: a day, a year, a percent, a number of payments, and an
  amount only while it is typed on a keypad. An amount of money is always in thin type. They always sit in
  a small black window with square corners, under their name (`Readout`), on the receipt as on the case. The name is
  a plain label, 12px and `--muted`, as In and Out are under the level meter: no capitals, no line. The bars not lit
  show faintly, and what they say is read out from a label, not from the digits. A month is written in the same red
  bars, three letters ("DEC", its D and B small), with slanted bars where a letter needs them: those never show when off.
- **Square keys (`PadKey`, `.pad`) move or type**: black for a direction, a digit or a month, light grey for what helps
  (Today, Clear, No budget), blue (`--pad-blue`) for the one that does the job (Sync, Save), one blue key at most in
  sight. Off, a key keeps its colour, darker. Everything else stays an ordinary key: a choice, a filter, a link (a category
  is picked from a list, see `CategoryPicker` under Dialogs).
- **Keys** (buttons, switches, chips, the sidebar's tabs): `--key` with a `--edge` outline, a light on
  top and a short shadow under (`--lift`). A key that can be on carries a small light at its top left (beside its word
  on a low one): `--led-off`, orange when on, with the key pressed in (`--key-on`, no shadow). A dialog's main action is
  a key filled with ink (`--accent-fill`, `--on-accent`). A field is cut into the case (`--well`).
- **Orange (`--orange`) is only for what is on or needs a look**: a key's light, the light over the mixer's channel
  picked, a count of payments or stores to
  check or of files missing, the month picked on the disc, and the logo's knob. Text on it is dark (`--on-orange`). Never a title, a link or
  a decoration.
- **A category has an icon** (`CategoryIcon`): pixels on a grid of 16 by 16, drawn by hand as thin outlines, in the
  text's colour and never in the category's. A category is saved with an emoji, which picks its icon (`iconShape` in
  `src/icons.ts`); an emoji with no icon shows as it is. A new icon is drawn in `src/icon-shapes.txt`, a `#` for
  each lit pixel: one pixel thick, filled only where a detail needs it, and checked at its small size in a row. Its size
  is set with `--icon`, never with a width: it goes to the nearest one where every pixel is as large as the others.
  A browser's own dropdown (`<select>`) cannot draw one: it shows names only. The facts (`FactList`, in Fun stats and
  Trips) and the overview's notes use the same icons, from the second part of that file for those no category needs,
  kept out of the picker. A fact's words never have an emoji in them: they name the category.
- **A category is its icon in a ring** (`Ring`, `.ring`): a disc (`--face`) in a ring filled from the lower left like a
  knob's lights, in the category's colour, as far as its share. The share is of the biggest
  on the overview's knobs and for a store, of all that was spent on a mixer's channel, of its group for a category, and
  for one payment of €200 on a square root scale (`ringShare`), so a coffee shows. The rest of the ring is `--rest`. A payment still to check keeps its icon in a dashed ring.
- Charts of a single series are grey (`--bar`), with the chosen or the fixed part in blue (`--bar-strong`). The calendar
  uses the blue ramp `--heat-0` to `--heat-5`.
- Text keeps 4.5:1 on the page, on a panel and on a key: check any new colour against all three.

## Type

- Body: Helvetica Neue (on every Apple device, so nothing loads; `--font-body`), 15px, line height 1.45.
- **All lowercase on screen**, set once on the body (`text-transform`): write labels in sentence case in the code, so a
  screen reader and a copy get real sentences. What someone types, a bank's letter and what a bank wrote keep their
  capitals, and so does **a name**, everywhere it shows: a payment's, a store's, a bank's, an account's ("PEA", "Livret
  A") and a fund's. Wrap it in `<Name>`; in a sentence put together elsewhere (a note, a fact, a notice), list it
  in the sentence's `names` (`WithNames` draws it).
- **The larger, the thinner**: weight 200 for the big figures (with tight letter spacing), 300 from 20px (titles, rows'
  amounts), 400 for small type, 500 for emphasis. Never thinner than 400 under 18px: a phone in the sun must show it.
  Never 600 or more.
- Hints and secondary facts: `.hint` or `.muted`, 13px, `--muted`.
- Card titles: `.card h2`, 22px, weight 300, `--ink`. Dialog titles the same.
- Amounts in tables and lists: `font-variant-numeric: tabular-nums`. Always format money with `money()` from
  `src/format.ts`.
- What the bank wrote (a payment's raw text): the system's monospaced type (`--font-mono`), never a web font: one would
  hold up the first screen. Amounts, days and times stay in the body type with even-width digits.
- The wordmark is thin Helvetica: tillroll. The phone's large titles match it: tillroll on the overview, the view's
  name on the others.
- In the app the logo is the icon's orange knob (`src/components/Logo.tsx`), always beside the tillroll name. While
  something loads, an amplifier's eleven marks show around it and the knob turns back and forth, each mark lit (`--ink`)
  while the knob points past it and `--axis` otherwise: orange is the logo's only colour. Beside another view's title it
  shows only then. The browser tab shows the app icon's t, its corners rounded (`public/favicon.svg`).
- The app icon (the iPhone's home screen and the web app, `public/apple-touch-icon.png` and `public/icon.png`) is
  Tillroll's t, a white receipt torn at its end, on black with an orange light that is on, full bleed (iOS rounds it).
  HK's is its h in red bars on a grey case, so the two never look alike. It is drawn in `design/app-icon.svg`: change
  that, then run `sh design/render-icons.sh` (headless Chrome, macOS) to render both PNGs and the tab's SVG.
- A page load never shows white: `index.html` paints the page in `--page`'s two colours before any stylesheet (change
  them in both places), and links the stylesheet rather than leaving it to the script. A tap inside the app, the logo
  included (`HomeLink`, the overview on its latest period), never loads the page again.
- The home-screen app has no launch image (`apple-touch-startup-image`): iOS takes one away on its own clock, and when
  the page has not painted yet, the empty web view under it flashes white. So iOS starts on black, and the page opens
  on the app's own loading screen (header, tab bar, the overview's grey outline) before its script runs: the markup in
  `src/loading-frame.html`, shown to an owner by `index.html`. After a change to the header, the tab bar or the
  skeleton, run `npm run build`, then `node design/render-loading-frame.mjs`, then build again.
- A reload never flashes grey: the outline's grey blocks only show once a load has taken 0.7 s (`is-slow` on the page, set in
  `index.html`). Before that the sidebar, or the header and the tab bar, stand alone, and the payments kept on the
  device mostly come first.

## Shape and space

- Cards: `.card`, a hairline on top and no fill, no side padding, so every card's text starts on the page's edge.
- The screen, panels and dialogs have a 10px radius (`--radius`), keys and fields 6px (`--radius-key`); a chart's bars
  are square. Only rings, dots and counts are round. Text fields and selects are at least 38px tall.
- What floats (a menu, a notice, the selection bar, a dialog) is a solid `--panel` with a `--edge` outline and
  the `--float` shadow.
- At phone width keep a 16px gutter on each side and never scroll the page sideways.

## Building blocks

### Cards

A view is a stack of `.card`s. The `.card-head` holds the `h2`, then a `.hint` with the key number or what the card
shows, then the actions as `.link-button`s at the right end (`.card-actions` when there are several). How a figure is
worked out or what a card's words mean goes behind an ⓘ (`Info`), not in a visible `.hint`: a small ring with an i in
`--muted` beside the title or figure it explains (centred on a card's total, which would leave it low on the baseline),
its note shown on hover or keyboard focus and pinned by a tap (a phone has no hover), closed by a tap elsewhere, a
scroll or Escape. The note looks like a chart's tooltip (`--ink` on `--page`, 12px, at most 300px wide), sits in the top
layer under the ⓘ (above it near the screen's bottom) and stays inside the screen. Figures, dates, counts, warnings and
what to do next stay visible; an empty card's hint (what to do to fill it) too.

### Charts

- A reference line says its amount ("usual €4,312"), never just its name.
- A trend is a dashed curve over the columns (`TrendLine`) through each full period's average with its neighbours,
  so it bends with the real ups and downs; the key under the chart says its overall direction in words ("Trend
  (3-month average): up about €95 a month", or "flat").
- The month chart's columns: the fixed part (`--bar-strong`) at the bottom, flexible above (`--bar`); a short `--ink`
  tick at what the same period cost a year before; for the period still going, a dashed outline up to where it
  should land. What a period put in savings stands beside the spending (`--saved`, the savings green: no category and
  neither blue comes near it), a narrower bar 2px to its right on the same scale, never on top: the tick,
  the outline and the trend are the spending's and must read against it alone. Every column keeps room for it once any
  has one, so the spending bars stay in line. A period that took more back from savings has no green bar: its tooltip
  says how much. The chosen period has a shaded band behind its column, not a different colour.
- The tooltip says everything a column shows, plus its top three categories. The keys sit in one wrapping row under
  the chart.
- Every chart's tooltip is a `ChartTip`: the period or part first, in bold, then one line per fact, as wide as its text. It
  shows on hover, and a tap shows and hides it on a phone. Never a `title` on a column, nor an SVG `<title>`: a phone
  never shows them. A tooltip that adds up (Career's pay, Money's kept columns) is a money list (`.ledger-tip`).
- A chart's name sits above it, 15px in `--ink-soft` (the figure's `figcaption`): Where it went, Value.
- A category's or a store's small trend line in the lists curves through its periods with a soft fill in its colour. The period
  still going joins it dashed, and a faint dashed line marks its usual (its tooltip gives the amount).
- Money that goes both ways (what a month kept, or spent beyond what came in) is one bar, up from a middle line in
  green (`--saved`) or down below it in orange (`--up-fill`). It is never stacked by where the money went: the tooltip
  says it (to savings, by account, and left in the bank).
- Fun stats opens on **a year on a disc** (`YearDisc`): a bar for each month from the hub out, January at the top,
  against the year's dearest, which is orange and named with its amount beside the disc. A tap (or the pointer) picks
  another month, its whole slice being the target. Two square keys change the year and its disc spins into place (it
  fades in with Reduce Motion); red digits give the year, its payments and its stores.
- Under it, **the same year's months on tape** (`MonthTapes`): cassette spines in a pile, the last month on top, as
  thick as it cost (50px for the dearest, never under 22px), with its biggest group's colour at the end. The one picked sticks out and lies open
  beside the pile: a paper label in both modes (never handwriting), a stripe of its groups' colours by their share, the
  left reel as full as the month was dear, and its five top stores as the track list. A tap on the cassette opens the
  month in the overview. A phone keeps the two side by side, without the spines' amounts.
- Money shows no pay chart: pay month by month is Career's, from the payslips (gross, tax, net, base salary and raises).
- Career shows the payslips and the tax notices. A card with the latest base salary, the net after tax and the job. Then
  "Income tax in 2026, taxed alone": the latest year's income tax for one person taxed alone
  (the official scale, `incomeTaxAlone`, on its taxable pay to December: the months still to come at the latest base
  salary plus what they brought on top a year before) as a receipt on a panel (`--panel`, `--edge`): taxable so far, the
  months to come, the year's tax, what pay took and will take (at the rate typed from impots.gouv.fr, else the latest
  payslip's), what is still to pay in larger type and, when tax stopped being taken, how much to put aside a month;
  under it, a short field for the rate (a text field that takes a decimal comma), Save and Clear. Then a card of its own,
  "Salary and income tax, year by year" (Add tax notices small at the right of its title): two lines on one scale (never
  two axes), each over a fill fading to nothing like the overview's day
  by day: the gross salary (`--bar-strong`) and the year's tax (`--up`: its notice's, else what pay took), the years
  taxed as a couple on a light `--fill` band labelled "taxed together" (their notice's tax is the household's), the year
  still going without a notice ending the tax line dashed at the estimate; dots on the last year, and on the year under
  the pointer with a guide and a money list for tooltip (gross, taxable, the tax and where it comes from, its share of
  the taxable income, the notice's when it has one). Then the year by year table: taxable, taken from pay with its
  share, the year's tax from its notice ("the two of you" for a couple's) and what came then (+ paid, or back in
  `--down`), a dash with no notice. Then Pay, one chart month by month (back 1, 2 or 3 years; the years are the salary
  and tax chart's), the rate now on its own line under its title: a column as tall as the gross, split
  into the net after tax (`--down`, at the bottom), income tax (`--up`; before 2019, a notice of one's own spread over
  the year) and contributions (`--cat-grey`, on top), 2px apart; a `--ink` mark across it at the base salary, above
  which are the bonuses, on-call and back pay; its tooltip is a receipt (labels left, amounts lined up right, a dot in
  its part's colour, totals in bold with a rule above): the base salary and each extra, the gross, contributions off,
  meal vouchers and allowances, the net, income tax off (at its rate), the net after tax. Then the jobs: first how the
  base salary grew ("×1.8, about +6% a year"), then each job newest first with a blue line on its left, when, how long,
  its base salary first and last, and each raise under it (month, from, to, +%); a stretch with no payslip in grey
  between them, named Pôle Emploi (France Travail from 2024) with its benefits when the notices show some. Under an
  employer's newest job, its grants (BSPCE, stock options): how many, at what price, how many can be bought today and
  from when all of them, then each grant in grey. Last, every payslip (Add payslips small at the right of its title), a
  year to a fold, the latest open, its extras in small grey type under its month, each with its ×; taking one off says
  so with an Undo. On a phone the table drops its contributions column.
- A savings account's value over time is a line through the values typed, over a light fill: a step on each day money was
  paid in or taken out, what it grew spread evenly between them (`valueLine`), and a smooth curve where no payment is
  known (`monotonePath`: it never swings past a value nor folds back where values sit a day apart), dots at least 4% of the width apart, in
  `--saved` (a bank's balance at each month's end in `--ink-soft`). It goes back 3 months, 1 year or all the way (a
  year-end value from a statement would squeeze the latest into a corner), opening on the shortest range with two days to join
  (a bank's on 1 year). When money moved since the latest value, the line goes on to today, dashed, in the same steps, and ends in a hollow
  dot at the estimate, the same as "Value now". The values typed fold under "Values typed (11)", folded at first, then as last left in this
  browser (by account): the 6 latest, newest first, then "Show all 11". A value from before the bank's payments Tillroll has (an old statement)
  draws the chart, but what it grew counts from the first value those payments cover: what was paid in before them is
  unknown.
- Money shows each figure once, in three parts: the net worth, the period, then each month.
  **The net worth** comes first: its total, then in grey what this month added ("▲ €827 in December", green, or ▼ in
  orange). Under it **a level meter per account** (`WorthMeters`), in two cases like the Categories mixer's, 24px apart:
  "Savings", in the order chosen, then "Current accounts", each under its name and what it holds in all (unless it is
  the only case), every account as wide as the others side by side; one case under the other where they do not fit. An account is a
  name of two lines at most, the bank's letter, 18 lights of 28 by 7px (4px tall on a phone) lit against the largest
  account of its own case (`--saved` for savings, `--ink-soft` for a bank; at least one as soon as it holds a euro, none in the
  red), its amount in whole euros (≈ when estimated, "no value" when none was typed) and what a savings account grew. A
  channel is 140px wide at most, so a few accounts leave the case short; they scroll sideways where they do not fit, the
  last in sight cut, and the one picked comes whole into sight.
  The account picked (the first at first) is a key that is on, under the orange light, and shows beside the meters,
  under them below 1180px: its share of the net worth and the day of its value, "Type its value" (a link that opens the
  form; open by itself only while there is no value), its value over time, then a money list: what was paid in (year by
  year under it, unless a statement's table has the years), what it grew (with "after €60 of entry fees"
  under it when its statements list some: the insurer's own gain is before them), and its value now as a total when the
  two add up to it (growth counted from the first payment), else first. Under its value, an LDDS, a Livret A and a PEA
  say their room left, with the ceiling under it ("its ceiling is €12,000", "its ceiling is €150,000 paid in"; "✓ full" in green instead of an amount once nothing more fits, said too under its
  meter's amount and beside its name in the overview's balances), then every
  account whose rate is known what its value earns in a year ("Interest at 1.7%", "≈ €170.00"; "no set rate" for funds and
  shares). Ceilings and rates are in `accountRules.ts`: the State can change the livrets' each 1 February and 1 August (a new one goes at the end of `LIVRET_A_RATES`). A bank shows its balance over time and what it moved by
  since last month, and, with a deferred card, how its balance now is reached: at the bank, less the card payments not
  debited yet. What opens on request sits under the meters, folded: what the savings earn (below), the account's statements, "Net worth, month by
  month" (the savings stacked on the bank's money, 2px apart, both in the tooltip) and "Closed accounts (1)"; then two
  links, "Add an account" and "Reorder accounts" (the open accounts, each with a round ↑ and ↓, saved at each move, then
  Done; the savings everywhere follow it). An account emptied (under €1 now, after money taken out, or with no move a
  value before: a flat paid out) is closed: no meter, out of the total, "closed on" its day; its past stays in the months.
  **The period** ("This month", or its name) says what was kept and its share of what came in, then where it went; for
  all time, a money list (came in, spent, to savings, left in bold), since there is no flow to name them.
  **Each month** (`KeptChart`; each year for All time) says what its columns kept in all, then draws one bar each, each
  side of the middle line as tall as its biggest bar needs (one scale), lighter while the month is going. Under it, what
  it kept in whole euros (`--ink-soft`, "€1.5K", "−€312", the chosen one in bold `--ink`), a ring for its savings goal
  and its name: all of them up to 13 columns, then one in three (on a phone every other amount of a year, and one label
  in six over three years). **The goal's ring** (`GoalRing`, 24px or its column's width) is filled clockwise by how much
  of the goal went to savings, less the part of the income tax that what stayed in the bank did not cover; whole with a
  ✓ once reached, and left out of a month with no goal. The tooltip says "✓ €800 goal", or how far it got, "€540 of €800
  goal" (money taken back from savings shows as less than nothing: "−€500 of €800 goal"). The goal is a link at the
  right of the head ("Savings goal €1,200 a month", or "Set a savings goal") that opens, under it, each change from the
  month it starts (newest first, each with a ×) and "Change the goal", the amount keypad with the month it starts from
  (No goal: none from then), opened at once when there is no goal yet. One sentence under the rings, with a ring as
  their key (`GoalLine`; no ring and no word of them under years), tells the chosen period's year (this year for All time; nothing for a year with no goal): what
  went toward its goals, the months that reached them, "€479 ahead of pace" in green or "€656 behind pace" in orange (a
  year over: "✓ the year reached its goals" or "€300 short of its goals"), and from two on the months in a row ("🔥 5 in
  a row (best 7)", this year only; this month never breaks the run before it ends). The goal has no card of its own.
- **What the savings earn** (`SavingsEarnings`, euros only): the fold's line has the answer before it opens, "What your
  savings earn: €99 more than a Livret A" (green, orange for less, grey for the same). Opened, the accounts sit side by
  side (one under the other on a phone), each with two 6px bars on one scale for all: its yearly rate in `--saved`, a
  Livret A's on the same money and days in `--bar`; a loss has no bar and its rate is orange. Under them both in euros
  and since when, then the difference. Under three months it says "too early for a yearly rate" and keeps the euros; an
  account with one value says what is missing. It compares and never advises.
- An assurance vie with statements (`StatementSection`) adds, folded under the meters: a table year by year (paid in,
  fees, interest after social charges, its value at the year's end, what it grew), its funds at the latest statement
  (6, then "Show all 34 funds"), and every line of the statements, folded. Its growth counts from the first payment
  when the statements start at nothing. On a phone the table drops fees and interest, so it never scrolls sideways.
- A PEA with trade notices tells its own value: its panel says "priced on 14 Dec 2026" (its ⓘ says where the price comes
  from, and wraps with it) and has no "Type its value" while a price came in the last week. Under that line, "Check the
  price now" looks it up again (the owner's only; a notice says when nothing newer came). Under what was paid in and
  grown, "In it now" (`.account-part`, named like a chart) draws its parts as a ring (`HoldingRing`): the largest share
  first from the top, the cash last in `--cat-grey`, each part's percentage beside it from 4% up and the total in the
  middle. A share keeps its colour whatever it is worth (by when it was first bought: `--cat-1`, `3`, `5`, `7`, `4`);
  with one part only there is no ring. The list under it, in the ring's order, gives each share its dot, its value, "30
  shares at €16.125, bought at €16.205" in grey and, at the end of that line, what it gained or lost, then the cash; "Bought and sold (3)" folds every notice, newest first, each with a × (and
  an Undo). A share's price keeps its third decimal (`unitPrice`), every other amount has two.
- Where it went (Money, for a month or a year) is a flow: what came in on the left (pay in
  `--bar-strong`, other money in in `--bar`, what was taken from savings or the balance in grey) runs through one
  `--axis` pool to each category in its colour, to savings (`--saved`) and to what is left (`--bar`) on the right. Bands are the
  part's colour at 30% (55% hovered), every part is named with its amount beside it, and its tooltip gives its share.
  Six categories at most; the rest, and any under 3% of the spending, join a grey "Other spending".
- The trips map (Trips, above the trips side by side) is Leaflet on Esri's light or dark grey tiles (no key), as the page is:
  a blue bubble a trip (`--bar` at 55%, a `--bar-strong` ring), its area as big as what the trip cost, a tooltip
  like `ChartTip`, and a click shows the trip's payments. It opens on the trips in and around Europe. A trip's place
  is set in its dialog (a name, found with OpenStreetMap); a note under the map counts the trips with none.
- Trips side by side (Trips) are one bar each, as long as the trip cost against the biggest, split by category in
  the categories' colours with 2px gaps; categories under 8% of a trip join one grey "Other" part. Each part has its
  tooltip, the categories are named under the bars with their icon, the list sorts by Latest, Biggest or A day, and a trip's name
  opens its payments. A trip with payments on few of its days says "to complete" (its line says on how many) and is
  left out of the costs a day. The facts under them say only what the list does not: the trips' total and this
  year's.

### Tags

- Refund and payback tags (`RefundTags`) look the same wherever a payment shows: the payment list and the overview's
  latest payments. A payment's "paid back" or "refunded" tag ("partly paid back" when some is left) names what gave it
  back on hover and opens its sheet, which lists them with their amounts ("Paid back by", with Unlink). What a payment
  partly paid back or refunded still costs shows in small grey text under its amount ("€18.50 net"), never in the
  tag; on a phone it takes the time's place, so the
  row stays two lines.
- A label marked as a trip wears a light tan tint (`.label-chip.is-trip`, the `--trip` token at 26% with the text
  in `--ink`) wherever its chip shows, and drops the # (its colour says it is a trip); in the Labels card its name has a
  tan dot instead of the #.
- A bank payment that paid a PayPal purchase says "via PayPal": it is a move between one's accounts, and the purchase
  counts at its shop, on the PayPal line.

### Buttons

- `.button.is-primary`: the one main action of a dialog (Save), at the right end of the footer.
- `.button.is-quiet`: a secondary answer in a deck (Back, Later). Never Cancel or Close: the ✕ does that.
- `.link-button`: secondary actions, in card heads, inside lists (Separate, Undo, Merge into this) and on the left of
  a dialog footer for "go somewhere else" (`.store-dialog-more`: "See merged stores", "See its payments").

### Notices and Undo

- A notice floats at the bottom of the screen, above the tab bar on a phone, on the selection bar's panel, so it is in
  reach wherever the page is scrolled. One that says what was done goes by itself after 10 seconds; an error stays
  until its ✕. Several files imported at once get one notice: what was read and where it went, then the files left out
  with why (those with the same reason together).
- Taking something off happens at once and says so with an Undo in its notice: a label, a budget, a savings account or
  a value typed, a payslip; so does a change of category ("Lidl is in Groceries now", "3 payments are ignored"). Never
  a browser "are you sure" box. The decks have their own Back, so their picks say nothing.

### Dialogs

- Every dialog is a `<dialog className="dialog ...">` opened through `useDialog()` (it opens as a modal, Escape
  or a click outside it on the dimmed page closes it, and the focus lands on the first field). Never open a modal
  any other way: it would miss these. They are all the same size: 720px wide at most and 860px tall at most. Never set
  a width on one dialog.
- On a phone (560px and below) every dialog is an iPhone sheet: full width from the bottom edge, round top corners, a
  grabber on top. Dragging its top down closes it (`useDialog`), like the ✕ and a tap above it.
- While the phone's keyboard is open, a sheet's content sits above it and the field being typed in shows: the keyboard
  covers the page without making it shorter, so what sits at the bottom of the screen and can hold a field adds
  `--keyboard` (its height, kept by `keyboard.ts`).
- Every dialog has a **✕ in its top right corner**, right after the `h2` in the `.dialog-head`:
  ```tsx
  <button type="button" className="dialog-close" aria-label="Close" onClick={closeDialog}>
    ✕
  </button>
  ```
- Head: the `h2` title, the ✕, then a `.hint` that says what the dialog is for in one or two sentences.
- Body: when the content can be longer than the screen, only the body scrolls (`min-height: 0; overflow: auto`); the
  head and the footer stay in place.
- Footer (`.dialog-foot`, a hairline on top): actions at the right, a "go elsewhere" link at the left. No Cancel or
  Close button: the ✕ closes without saving. A dialog with nothing left to do has no footer.
- Import files opens a dialog, never the file picker at once: each kind of file and each bank on a line (its name at the
  left, what is in at the right), what comes next under it, then one line per file missing, with a light (orange when it
  is late, grey when it is only worth having or the owner does not have it), why it is expected, and "I don't have it".
  The count of late ones is on the button, and on the ⋯ on a phone. Nothing is asked for in a kind with no file yet.
- One dialog at a time: a dialog that opens another gives it its place (`setDialog({type: ...})`), it never stacks.
- **A category is picked from its group (`CategoryPicker`)**, in a payment's sheet and a store's dialog: all of them in
  sight, one tap each. A group is a 3px bar in its colour at the left and its name in `--muted` (the bar alone on a
  phone), then its categories, in the groups' order, the ones not spending last. No boxes: a small pixel icon in
  `--muted` and the name in `--ink` (14px, one line, a long name cut before its "and": "Bills"), in columns of one width,
  so they line up from one group to the next (five on a computer, three on a phone). The one now alone has an outline,
  orange, dashed when it is a guess (a tap keeps it). Under them on one line, after a hairline, as quiet links: Back to
  auto (while it is a guess, a word that says so instead), and New category.
- A payment's sheet: under its title one muted line, its day and time (the year only when it is another one), its
  amount (and what it still costs when partly given back); its screen; the slide switch, as a tap on a category is the
  choice; the categories; "# label" at the left of the links under them; what the bank writes, with the bank's name, in
  the monospaced type, only when it says more than the store's name (`saysMore`). No footer.
- **The sheet's screen (`SheetScreen`)** is black: the category now in large thin type beside its icon (48px, 32px on a
  phone) with its group's dot and name, then where a choice goes: "Applies to 7 of 16 payments, and the next ones" over
  one mark for each payment at the store, oldest first (24 at most, a few payments each past that), the one the sheet
  is open for twice as tall. A thin line in `--ink` named "Today" ends them, and four hollow marks after it are the
  payments to come. What the category would go to is lit in orange, so moving the switch shows what it does before a
  tap. The counts come from `reach.ts`, the same that the question before a whole store uses.
- **A slide switch (`SlideSwitch`)** picks one of two or three places on a scale, from the narrowest to the widest: a
  light cap with three ridges in a black slot (36px), each place's name under it, the one picked in `--ink`. A tap on a
  place, a drag or the arrow keys move it (they are radio buttons). It is for where a category applies only, in a
  payment's sheet and in the payments to check (there with a few words under each name, as no screen shows it):
  everything else stays a key.
- A payment the bank gives no time for (Boursorama gives only the day) shows, wherever a time goes, "~15:05": when
  the sync first saw it that day (`PaymentTime`), in the time's own `--muted` style. Once booked it
  keeps the time of its pending one. Seen on a later day, it shows none. In every column of times (Payments, Latest
  payments, a calendar day) the ~ hangs before the time and the digits are tabular, so they line up.
- Edit categories shows each group as a block, in the groups' order, then "Not spending": a heading (the group's
  colour dot, icon, name and how many it holds) over its categories as keys with their left edge in its colour (grey
  when not spending), like the decks'. A tap on a chip outlines it and opens its fields under the group's chips,
  one at a time, framed in the group's colour: icon (a key that opens all the icons under its row, `IconPicker`), name and Done, then one group menu where "Not spending" is the
  last choice, and Delete or Reset. A category given another group moves into that block at once.
- A store's dialog: a black screen (`.store-screen`) with what it cost in big thin figures, its payments and a month on
  average in one muted line under it, and its months as small bars at the right (`BarStrip small`, the last one white);
  then three equal keys, its category (its ring), Rename and Merge. The first two open what they change right under
  them. Each change is made at once: no Save in a footer. Then its payments on hairlines when it has several, six and
  "all 58", and a quiet line for the names it is made of (✕ separates) and one for the stores like it.
- Say nothing twice in a dialog: one payment is not listed under its own total, and what the bank writes is on each row
  only when it differs from one to the next.
- What a dialog can fold away goes in `<details className="fold" open>`: one quiet line each with a chevron, under a
  hairline, open at first and folded with a tap.

### Keypads

- **An amount set on its own is typed on a keypad** (`AmountKeypad`: a budget, the savings goal): what it is for, the
  amount in red digits as it is typed, then the digits with Clear and "No budget" in grey and a tall blue Save. A
  computer's own keys type on it too. A form with several fields keeps its text fields: one for an amount to the cent
  (an account's value) takes digits only and places the comma before the last two (`MoneyInput`).
- **The date in the period bar opens the keypad of months** (`PeriodKeypad`): the year in red digits with a key each
  side, the twelve months (the one on show lit, one with no payments off), and "All of 2026".
- Keys are 58px tall at least; three columns of months on a phone, four on a computer.

### Lists of stores, payments, labels

- A row is: the name (in `--ink`, 500), then `N payments · €X` in `.muted`, then its action as a `.link-button` at
  the right end. Write "1 payment", never "1 payments" (and "1 day"). A row with several actions (a label: trip,
  rename, delete) shows one Edit, and its actions once it is tapped.
- A store's row shows its category as its icon in a ring. Look-alike stores are a prompt above the Stores
  card (like the overview's stores to sort), not a link in its head.
- A ranked list only to read (the train lines in Trips) uses the breakdown's bars as `.bar-row.is-static`: no
  hover, no pointer.
- Groups of rows are split by a 1px `--line` hairline. A sub-list (the stores merged into one) is indented with a 2px
  `--line` rule on its left.
- Show a search field above a list once it has more than 8 items, and an `.empty` line when nothing matches.
- The payment list's tick boxes show only on the row under the pointer (Tick all when over the filters) and on every
  row once one is ticked; a touch screen always shows them.
- A filtered or searched payment list offers "See in context" on each day heading (on each date when sorted by amount
  or store). It shows every payment, all periods and categories, newest first around that day, with the filter's
  matches marked by an ink bar on the left, and a "← Back to the search" button that brings the filter back. A
  money in's "pays back" or "refund of" tag opens the same view around the payment it names (from the overview too),
  that one marked, with "← Back to the list".
- Every dropdown has the `.select` look closed: same height, border, radius and caret. One choice is a plain
  `<select>` (a phone opens its own picker); several choices are a button opening a menu where a tick adds a choice
  and the name picks it alone (`CategoryFilter`), reading "All categories", one choice, or the first and "+ 2". The
  category filter lists the categories under their groups (a group's line in bold, its tick and name picking all of
  it, its categories indented under it), then what is not spending under a small heading; a whole group picked
  reads as the group (its icon and "Food"). Its menu opens from its right edge, so it stays on the page.
- "Make it a trip" opens the trip's dialog, and only its Save makes the label a trip: its ✕ leaves it a label.
- The Labels card sorts by Latest, Biggest, Most used or A to Z (a small segmented control in its head), with its
  search under it once there are more than 8. A label made a trip keeps its line there; the trips themselves are in
  Trips, where a trip's name or bubble opens its dialog, and the count of payments in the dialog's head shows them.
- In the payment list, a category picked while a label, a trip or a store is the filter narrows it (a trip's eating
  out), with its counts taken within it; picking another label or store starts again with every category.
- In a dialog, a few short names that each take an action (merged names, look-alike stores) are chips with the
  action inside (`.name-chip`: ✕ to separate, Merge), not rows with the action at the far end of a wide line.
- A category always shows as its icon and its name, with its colour as a ring, a dot or an edge.
- Spending by category is shown by group first, biggest first. On the overview the groups are **knobs** under the screen
  (`CategoryKnobs`, four on a phone, all of them on a computer): a large ring, the amount, the group's short name, the
  change; a tap opens Categories on its channel. In Categories they are **a mixer** (`.mixer`): a channel a group, its name in full,
  its ring (the share of all), a fader as high as it is against the biggest, its cap crossed by the group's colour,
  then the amount, the share and the change. A tap on a channel shows its group beside the mixer (under it on a phone),
  the biggest at first: its trend, a link to its payments, one bar split by its categories (biggest first, 2px apart,
  from the group's colour to lighter steps), and each category as a row with its ring.
  Under a category's name, its share of all, or, when it sold something, what it bought and sold ("€1,200 bought · €412
  sold"): the amount beside it is what it cost in the end, green with a plus when the sales brought more, its ring then
  empty. The group says the same over its bar, and what a category sold beyond what it bought comes off the group too, so
  the channels add up to the total. The channel picked is a key that
  is on (`--key-on`) under an orange light that shines from its top and fades out by its fader, its name and amount in
  bold; the pointer on another only lights its name. Never a flat dimmed orange: it turns brown in dark mode and salmon
  in light mode.

## Overview

The overview answers "how is this month going?" first, above all on a phone, so its order is fixed:

1. The receipt, a till roll of the period, each figure once. Its large number: what the period has kept so far (money in
   less what was spent; its label says only "Kept so far", the period is in the bar above). Under it, its money list
   (`LedgerRow`: labels left, amounts lined up right): money in, whose label ("Money in →", its whole cell a
   link) opens the payments it adds up, then the sales put in a category under a heading of their own ("Sales", `.part-row`,
   with their total: they lower their category's spending, so they are not in the list's), with those sales under it in small grey type
   ("+€130 of sales", only when there are some; its tooltip says they are taken off what was spent); what was spent ("Spent so far"), with under it in small
   grey type how that compares ("▼ €1,033 vs last month", "vs usual" once the period is over: always one line), nothing more; then, only when there are some, what went to
   savings ("To savings", or "Taken from savings") and what that left in the bank, a total in bold ("Left in the bank",
   or "Taken from the bank" when savings took more than was kept: never "Short", which reads as overspending), its
   amount green (`--down`), or orange (`--up`) with a minus, here and in Money in and out. Under it,
   apart, a small "Put aside" heading (as the eyebrow) and what to put aside each month, never subtracted: the month's
   savings goal and, last as it comes and goes, the income tax pay took none of (the tax is covered first by what stayed in the bank,
   then by what went to savings; the goal gets the rest of the savings), each on one line: a `--down` ✓ and its amount
   once what went to savings covers it, or an `--up` ✗ and how far it got, "€800 of €1,200" (never a gap like "−€400 /
   €1,200", hard to read) (then "To savings" and what stayed in the bank show even when nothing moved). One note per
   line, never two joined. Every label fits one line on a phone. **Switching periods never moves what is beside or under the figures**: they
   keep one width, the large number's line is as tall as its largest size, and the block is as tall as the fullest list a
   period of that length can have (`--lines` and `--heads`, see Overview); the day chart takes the room a shorter list
   leaves. A chart's tooltip
   stays inside the card (its torn edge cuts the rest): the day chart's sits above the day's higher point, or hangs
   under it when that point is in the top half. On their right, as tall as them (under them on a phone, as wide, at least
   96px tall), the period's spending day by day against the one before (`PaceCompare`: last month dashed `--muted` for all
   its days, this one `--bar-strong` over a fill fading to nothing, up to today with a dot, or whole with no dot once
   the period is over; no key, a day's tooltip under the finger names both: "This month" and "Last month", or the two
   months in short, "Nov" and "Oct"). Beside the large number, when it is what was kept, **a level meter** (`LevelMeter`):
   two columns of red lights in a black window, their names In and Out under it, on one scale, the larger one full; while a sync runs they move like a
   song's left and right at 94 beats a minute, kick, snare and hi-hat: both jump on the same hit, a little apart, come
   down bar by bar, and each leaves its top light floating for 0.7 s before that comes down too; once it ends they go to their figures bar by bar, never at once (still with Reduce Motion). Then a tape deck's two reels (`PaceReels`), drawn as
   real ones: metal wheels close together, lit from above, their three spokes thin so the tape wound on each shows, its
   edge bright and a sheen on it; the tape runs down their outer sides, round one plain roller each, under the
   reel's centre so it never swings outside, and straight under the head to the other. The head is a small metal plate that says how far from usual the spending is ("−€640", "vs usual" over it; orange when it is more, short like "+€12.6K" when long; the whole sentence is its tooltip). The left one fills with how much of a usual period was spent (`--bar-strong`), with a short `--ink` mark in each of its wheel's windows for what usually is by the same day: the tape past the mark is `--orange`, all of it past a whole usual period. The right one fills with how much of the period has gone
   (`--ink`). Under them, three counters in red digits, each centred under what it counts: spent in % of usual, days left (under the head), month gone in % (week,
   year). A tap rolls the two over each other, the one on top see-through but for its tape's bright edge, holds them a second to
   compare, and rolls them apart (a
   fade in place with Reduce Motion). With no reels, one grey line says the day and the days left
   ("Day 18 of 31 · 13 days left"). While the period waits for its pay (less than half of what usually comes in, see
   `waitingForPay`) or nothing came in, the large number is what was spent instead, how it compares under it, and the
   list keeps money in so far, savings and the tax, with nothing left to count. The balances (owner only) fill the space
   on its right: their total, then each bank's balance from its last sync, Revolut first (the everyday account), then by
   balance, with what a deferred card still has to take under the bank's name ("−€120 on card", small and
   muted), then under a line, as they are not in that total, Savings → the same way: what they hold in all (the Savings page's figure), then each open account with a value, in the order chosen there. The year's income tax stays in Career: here, only a month's share to put aside, on the
   months whose pay took none. Under 720px the balances come last in the receipt. With no balances, the reels take the right on a wide
   screen. Under the screen, the groups of categories as knobs.
2. The prompts, when there is something to do: stores to sort, payments to check. Each opens its deck, one store
   or one payment at a time (the payments to check start on "This payment" for a transfer to someone, else on
   "Whole store"); the payments' deck links to the same payments in the list.
3. The latest payments, whole days only (at least the last 4 days, and more days until there are at least 8
   payments), under day headings like the payment list's ("Today", "Yesterday", "Mon 12 Oct"), with what
   the day spent on the right when it had more than one payment (as in the payment list: a refund counts on the day
   it came and cancels its payment, so a day of refunds only shows green). They show everything that moved, money in
   and moves between my accounts too, with no switches: those are the payment list's. Payments a fetch brings in (a
   sync, or the refresh after the cached copy) come into the top of their day, since each day lists its
   payments newest first (by time, else by when the sync first saw them): each row comes out from under the line above
   it in one piece, as paper from a till, pushing the list down (700ms, 120ms apart), a new day's heading with its first
   payment; an orange light beside it goes out after about 3 seconds. In the payment list, whose rows cannot open, the
   whole row drops a little as it fades in, with the same light. Never a fill behind the row, and never its parts moving
   apart. A booked payment taking a pending one's place is no news. Reduce motion: the light only. When they come in while the latest payments are off
   the screen, they wait there unmarked, and a small key ("↓ 2 new payments", `--accent` text) floats
   centred above the tab bar (24px from the bottom on wide screens); a tap scrolls the list just under the period bar.
   Once the list is on the screen, by the button or by scrolling, they slide in, and the button goes. The page never
   scrolls by itself.
4. For a year only, "Your 2025": the year in a few numbers, as the fun stats' tiles, beside what the receipt gives
   (never what it cost or kept again, nor the top category or store, which the cards under it give): the biggest month,
   the regular place, new places, trips, trains, the biggest day and the dearest weekday.
5. Everything else: the period chart, top stores, the budgets (all of them, the furthest along first, with "Edit
   budgets" to Categories, where they are set), fixed and flexible, regular payments (a Month / Year switch at
   the right of the head; by year, "once a year" then "every month" as small grey headings), insights.
   Money in and out lives in Money, under the net worth.
6. A budget's row: its category (dot, icon, name), "€300 of €500", the bar with a tick where spending would be by
   today on pace (said once above the bars), a pencil that opens its keypad, and one short word: On pace, Spending fast, €40 over, or €200 under for a
   past period. A week or all time has no budgets: the card says so with "See this month".

## Phone (560px and below)

- Wide screens (over 960px) pick the view in the sidebar; narrower ones in the glass dock at the bottom (four tabs, an
  orange count on Payments while some are to check), or with a sideways swipe on the view: to the left for the next tab, to the right for the one before (`TabBar`). Not from
  the screen's sides (Safari's back and forward), nor on a field, the map or a row that scrolls sideways, nor on a
  view from the ⋯ menu.
- During a swipe the view and its large title follow the finger at half speed, fading a little (barely moving toward
  a side with no more tabs), and the page stops scrolling. Let go far enough, they slide out (100ms) and the next
  tab's slide in from the other side (200ms); not far enough, they spring back. The period bar and
  the tab bar stay put. Reduce motion: no follow, no slide.
- A sheet follows the finger when pulled down from anywhere on it, as long as what is under the finger is scrolled to
  its top, and closes when let go far enough (`useDialog`). A pull up or sideways scrolls its content as usual.
- Wherever the tab bar shows, Tillroll also behaves like an iPhone app (the last part of `phone.css`): a large title
  in the header next to the logo (the wordmark, tillroll, on the overview; the view's name on the others), and taps
  that dim a button or grey a row while pressed. The first card's title that says the view's name again
  (`.view-title`) is hidden there, still read by a screen reader.
- Every tap target is 44px at least: the chips look smaller, and take the rest around them.
- Two tiles a row for the facts (Fun stats, Trips, Your year), smaller; two months a row in the calendar, under "Tap a
  day to see its payments"; a table keeps the columns that fit and never scrolls sideways (`.is-wide` columns go).
- The views come in two groups. Spending: Overview, Payments, Categories, Stores, Calendar (where the money goes, period
  by period). More: Money (net worth and savings, then money in and out), Career (the payslips), Trips (the map, the
  trips side by side, their facts, the trains) and Fun stats (the playful facts and hobbies). The sidebar shows the two
  groups under small headings like a card's title; the phone's tab bar holds Overview, Payments, Categories and Stores,
  and its ⋯ menu the rest: the views first, then after a rule the sync, the currency, the banks and the data. An old
  address keeps working: #savings opens Money.
- Calendar and Fun stats pick their own year, Career and Trips show everything (`OWN_PERIODS`): no period bar there,
  nothing. The currency, when there are several, is picked in the sidebar on a wide screen (above the banks) and in
  the ⋯ menu on a phone, never in the period bar.
- A payment Colisée knows the order of (the owner's shop and second-hand orders, matched by shop, amount and date)
  shows that order's photo before its tags: a 28px rounded square (22px on a phone, on the second line) with a faint
  `--line` ring so a product shot on white stays apart from the card, the order's title on hover, and a tap opens the
  order in Colisée. A refund of it shows the same photo. A photo that fails to load, or that Colisée does not have, is left out, never a broken image; the label still shows.
  A small label follows the photo: the order title's first three words (before its first comma, bracket or dash), in
  a muted tag in the title's own case (the other tags are in capitals), 140px at most with an ellipsis; it opens the
  order too.
- When an order's title surely belongs to another category than its payment's (one not picked for that payment), the
  row shows that category after the photo as a dashed chip with its colour's edge and a question mark ("🚲 Bike?",
  `.suggested-category`, like a guess to check); a tap files that payment alone under it. The payment's category
  sheet opens on "From the order": the photo (48px), the title on two lines at most, then the suggested category as
  a big chip that also files that payment alone, whatever the words over the categories say.
- On a phone the main jobs are fixing categories and labelling: a tap anywhere on a payment opens its sheet, which
  holds its labels too. So a row is light, the same in the payment list and the latest payments, as in a bank's app:
  the category's icon in its ring on the left, the store and the amount (its name opens the
  sheet too, not the store's dialog), then the category's
  name and the time in small grey text under them. A row is always two lines: the store's name is cut short when
  long, and its tags and labels go on the second line after the category, on one line, each cut short when they do
  not fit (the sheet shows them whole, and takes a label off: no × on a row's chips). The bank's letter sits on the
  ring's corner. No pill, no tick, no search link, no #. A pending payment has its
  amount in grey and "pending" after its category instead of a tag. Day headings drop their colour strip.
- On a phone the payment list has one row of controls above it: the search ("Store, label, amount": short enough to
  show whole), "to check" and Filters, which opens the sort, the switches ("Not spending": money in and payments
  ignored; "My accounts"; "Money in", on at first, off to list only money going out), the category and the bank under
  them, with a count of the ones not at their usual setting.
- The period bar is a player's: the lengths (week, month, year, all), then the date in red, "DEC" under
  Month and "2026" under Year, and the transport keys, back, forward, Today in grey and Sync in blue (on a wide screen
  too). The date's window has one width, so the keys never move, from one month or one length to another. On a phone it takes two rows, each the screen's width: the
  lengths, which scroll away, then the date and the keys, which stay at the top. It fits a 320px screen.
- Anything a row's buttons do on a computer must also be reachable from the sheet or the store's dialog: the sheet
  for one payment holds its labels too.
- The category sheet for one payment asks where the choice applies on its slide switch: This payment, From here on,
  Whole store. It starts on the choice picked last, never on From here on (a rare choice that leaves the earlier
  payments as they were). Whole store asks first when it changes other payments, saying how many; a no leaves the sheet
  open, to switch to This payment.
- A label field offers the labels in use as chips to tap (`LabelSuggestions`, `suggestLabels`), under it in the sheet,
  the selection bar and the calendar, and beside it in a row: the ones matching what is typed (starting with it first),
  the last used while it is empty (the one on the latest payment first, as the Labels card's Latest), six at most.
  Never a browser datalist, which a phone hardly shows.
- The home-screen app has no browser around it, so it has its own pull to refresh at the top of the page
  (`PullToRefresh`): it syncs the banks for the owner and loads the page again for anyone else. A small panel comes down from
  the top with the finger, with the logo and what comes next: "Pull to sync", then "Let go to sync" in `--ink`. The
  logo's knob turns up as the finger pulls. Let go, a sync sends the panel back up at once: the header's knob, the Sync
  key's light and the level meter already say it runs, so no loader of its own. A reload keeps it, "Refreshing", until
  the page goes.
- The header has no Sync button: the period bar's blue key syncs (its light blinks meanwhile), so does a pull in the
  home-screen app, and "Sync now" stays in the ⋯ menu for the views without that bar.
- When a load or a sync cannot reach Tillroll (no network, a Wi-Fi login page) or breaks down there without saying why
  (its store down or full), no notice: the Sync key's light turns red and steady and its word says Retry ("No connection,
  retry" or "Sync failed, retry" in the ⋯ menu and the sidebar), until one gets through. An error that says what to do (a
  bank's access expired), and an owner with no bank, still get a notice.
- The owner's banks show one a row above Sync (the sidebar, the ⋯ menu): the bank's letter, its name, and on the
  right when it last synced in `--muted` ("5 min ago"; "Access expired" in `--up`). Disconnecting is rare and lives in
  the Banks dialog ("Manage banks"), never as links beside it.
- Under them in the sidebar, Manage banks, Import files and Leave owner view are small `--muted` links, two a row
  (`.side-actions.is-small`), never keys: the whole block stays quiet. Sync joins them only on the views without a
  period bar. Only a bank to reconnect gets a key there.
- Once payments are on screen, new ones on their way (the owner's first load after the copy kept on the device, or a
  sync) show as the logo's knob turning back and forth (`<Logo busy>`), never a spinner or a banner over
  the page, and no loader of its own floating over the page either (a circle under the period bar was dropped as
  redundant). The skeleton is only for a first load with nothing kept. The overview's Latest payments shows it too, 20px beside its title, while the period still going waits for them.

## Words

- Plain English, short sentences, sentence case. Name things the way a person would: payments, stores, categories,
  money in, moves between my accounts. No jargon, no em dashes.
- Hints say what a choice changes ("Separate a store to give it back its own name and payments").
- Numbers are written plainly: "7 payments · €408", "about €1,900 usually comes in".

## Accessibility

- Every button with only an icon or a symbol has an `aria-label` (the ✕ is "Close").
- Keyboard focus shows a blue outline (`--bar-strong`, `:focus-visible`); never remove it.
- Text keeps its contrast in both themes: only the ink tokens are used for text.

## Screenshots

Screenshots of the app (in the README, in a pull request, in a chat) use the sample data ("Try it with sample data"),
never real payments.
