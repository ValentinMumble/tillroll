# Tillroll

Before changing anything the user sees (a view, a dialog, a style, a label), read
[docs/visual-guidelines.md](docs/visual-guidelines.md) and follow it. When a change sets a new visual rule, add it
there in the same commit.

The rules people forget most:

- Every dialog has a ✕ in its top right corner (`.dialog-close`), and all dialogs share one size: never set a width
  on one.
- Colours come from the tokens in `src/styles/base.css`, never a hex value. Category colours go on dots, bars and
  tints, never on text.
- Plain English everywhere, no em dashes.

## Code

- `rows.ts` turns transactions into rows (store names, merges, categories, PayPal and transfer pairing, refunds);
  `report.ts` builds a period's report from the rows. `useData.ts` holds the data, and
  `src/data/` has the changes made to it, one file per subject; `useFigures.ts` works out what the views
  show, `usePlace.ts` keeps the view and its filter in the browser's history. `App.tsx` keeps the period, the currency
  and the dialog open, and lays out the page: `components/Views.tsx` draws the view, `components/Dialogs.tsx` the dialog.
  The views of the ⋯ menu load apart, through `onDemand.tsx`.
- The payment list is `components/Payments.tsx`, with its parts beside it (`PaymentFilters`, `PaymentTable`,
  `PaymentSheet`, `SelectionBar`); which payments it lists is in `paymentList.ts`, tested on its own.
- Shared helpers: `text.ts` (`plain` for loose matching, `paymentCount`), `device.ts` (home-screen app, phone taps).
- `npm test` runs the Vitest tests (`*.test.ts`): add one when changing store names or the row pairing.
  `App.test.tsx` draws every view on the sample data: add what a new view needs to `addEverything` there.
