# How Tillroll works

Tillroll turns bank payments into a picture of where the money goes. The banks give the payments, files fill in what
they don't, and the page works out every figure itself. What the app shows, and how to set up your own, is in the
[README](../README.md); this page is about how its parts fit together.

## The parts

```
 The banks ──▶ Enable Banking ──┐
 Yahoo Finance (share prices) ──┤
                                ▼
                      ┌───────────────────┐       ┌────────────────────────────┐
                      │ api/, on Vercel   │◀─────▶│ Redis: tillroll:*          │
                      │ (sync, data,      │       │ and, only read, the orders │
                      │ sorting, import)  │       │ and uses of the other apps │
                      └───────────────────┘       └────────────────────────────┘
                                ▲
                                │ what changed, the choices made
                                ▼
 Files: statements,   ┌───────────────────┐
 payslips, notices ──▶│ the page (src/)   │──▶ a copy of the data on the device
 (read in the page)   └───────────────────┘
```

- **The page** (`src/`) does the work: it names the stores, sorts the payments, pairs the refunds and adds everything
  up. The server never knows a total.
- **The functions** (`api/`) talk to the banks, keep the data, and check that it is the owner asking.
- **Redis** keeps the payments, and each choice made by hand in its own list. Each key is explained in
  `api/_lib/store.ts`.
- **The other apps** share the store. Tillroll reads [Colisée](https://github.com/ValentinMumble/colisee)'s orders, for
  the photo on a payment, and the km and flights of two hobby apps, for what each use costs. Without them, those parts
  stay empty.

A **visitor** has the same page with no server: their statements, or the sample data, stay in their browser.

## The functions

| Route                          | What it does                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| `login`, `logout`              | Trade the owner's key for a cookie that lasts a year, and take it away                |
| `banks`, `connect`, `callback` | List the banks, send the owner to theirs, take the answer and run the first sync      |
| `sync`                         | Asks the banks for what is new, and answers with the data. Vercel calls it once a day |
| `data`                         | The owner's data, without a sync                                                      |
| `sorting?part=`                | Saves one choice. Each part is in `api/_lib/sorting/`                                 |
| `import`                       | Saves the rows of a bank statement                                                    |
| `disconnect`                   | Ends the access to one bank. Its payments stay                                        |

All but `login` and `logout` need the owner's cookie or key. The daily call has a key of its own, and the bank's answer
to `callback` must carry the code of a connection the owner started in the last 15 minutes.

## What happens when the app opens

1. The page and its files come from the device (`public/sw.js`), and so does the last data (`src/ownerCache.ts`). It
   shows at once, even with no network.
2. The page calls `sync`, and says which version of each part it holds.
3. If a bank was last asked more than 5 minutes ago, the server asks all of them, side by side. Else it skips this step.
4. The server answers with what changed: the payments and orders that are new, and the small lists that differ. When
   nothing did, it says "unchanged".
5. The page puts the changes in, works out its figures again, and keeps the new copy on the device.

The same happens when the app comes back to the front after a minute or more away. The Sync key asks the banks each time,
however recent the last sync. On a new device there is nothing to show first, so the data comes before the sync.

## What happens to a payment

1. **It comes in.** A sync asks for the last ten days before the previous one, as a payment can be booked late. Only the
   payments that differ from what is stored are written.
2. **It may be pending.** Pending payments are kept apart, and each sync replaces them. When the bank books one under
   another id, its labels, category and payback links move to the booked one (`api/_lib/pending.ts`).
3. **The page leaves out the doubles**: a statement's rows where the bank's cover the same days, a card payment listed
   on two accounts, a €0 card check, a month's card debit whose payments are all there.
4. **It gets a store and a category** (`src/rows.ts`): the choice made for this payment, else for its store, else a
   guess from the bank's code and the name.
5. **It is paired** (`src/pairing/`): a move between two accounts, PayPal's money, a refund with what it gives back.
6. **It is counted** in its week and month (`src/report.ts`).

Steps 3 to 6 are done again each time, from the payments as the bank wrote them. So a better rule corrects the past too,
with nothing to change in the store.

## What happens when you change something

The page shows it at once, then saves it with `sorting`. Other devices get it the next time they open. If it cannot be
saved, a notice says so, and the next load takes it back: a change made with no network is not kept for later.

## Files

A file is read in the page, never sent. Statements give rows, saved with `import`. PDFs give figures only, saved with
`sorting`: no name, address or account number. `src/importFiles.ts` tells the kinds apart, and the same file read twice
counts once.

## Once a day

At 05:00 UTC Vercel calls `sync`. It asks every bank, looks up the price of the shares held, and adds up the hobbies'
uses. If it missed a day, the next open does the last two.

Yahoo is given a share's ISIN or name, never how many are held. A price is only taken when it is in euros and near what
the trades paid.

## When something is down

| Case                                             | What happens                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| No network                                       | The last data shows, with a red light on the Sync key                                      |
| One bank fails                                   | The others sync. Only its last sync, under "Manage banks", tells. The next sync catches up |
| A bank's access has ended (often after 180 days) | The page offers to connect it again. Nothing is lost meanwhile                             |
| A bank allows no more syncs today                | Many allow 4 a day, not counting the ones you start from the page. The last payments stay  |
| Yahoo does not answer                            | The last price stays. After a week without one, the value can be typed                     |
| Another app's data is missing                    | No photos, or no cost per km. The money is the same                                        |
| Redis is down                                    | The same red light. Nothing can be saved                                                   |
| The daily call did not run                       | The next open does its work                                                                |

## Where each part runs, and how it is updated

| Part                    | Runs on                 | Updated by                                                                      |
| ----------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| Page and functions      | Vercel                  | A push to `main`                                                                |
| A page already open     | The device              | By itself: it looks for a new version when it opens and when it is come back to |
| The daily call          | Vercel Cron             | `vercel.json`, with the same push                                               |
| The bank accesses       | Enable Banking          | "Manage banks" in the app. New accounts are first linked in its Control Panel   |
| The shared dark colours | The author's Usage page | There. A script in `index.html` reads them, and keeps the last ones             |

`npm run dev` serves the page and `api/` together (`local-api.ts`), on the same Redis as the site: what is changed there
is real. It never asks the banks by itself.

## When something looks wrong

| What you see                            | Where to look                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| New payments are missing                | "Manage banks": when was that bank last synced? Has its access ended?                       |
| An older month is missing               | "Import files" lists the months with no statement                                           |
| A payment is not in the total           | The two switches in Payments show it: what is not spending, and moves between your accounts |
| A refund or a sale is on the wrong side | `src/pairing/`. Add the case to its tests with made-up names                                |
| The shares are fewer than at the bank   | A trade notice not imported yet: the bank's payments don't say what was bought              |
| A share's price is old                  | "Check the price now", then the function's log on Vercel                                    |
| No photo on an order's payment          | Is the order in Colisée, with the same amount and about the same day?                       |
| Every function fails after a deploy     | An import in `api/` without its `.js` ending: it works in dev, not on Vercel                |
| Redis answers `NOPERM`                  | The app's key does not open that name: a new kind of key needs adding to its rights         |
| Open pages keep old payments            | A write that skipped `saveTransactions()` (below)                                           |

## Changing it

- **Every write of payments goes through `saveTransactions()`** (`api/_lib/store.ts`). It counts the version and notes
  which payments changed, which is how pages know what to ask for.
- **When a stored payment or an order is sent in another shape**, raise its number in `SHAPE` (`api/_lib/data.ts`), so
  every page reads them all once more.
- **A new list to save** needs its key in `store.ts`, its line in `LISTS` (`data.ts`), its part in `api/_lib/sorting/`,
  and its place in the page: `src/api.ts`, `src/data/model.ts` and, for visitors, `src/storage.ts`.
- **A new kind of file** gets a reader in `src/` and its line in `importFiles.ts`.
- **At most 12 functions** fit in one deployment on this Vercel plan: a new choice to save is a part of `sorting`, not a
  route.
- **The store is shared, and paid by use.** Read only what changed, as `data.ts` does.
- Where the code of each view is, and the rules of the look, are in [CLAUDE.md](../CLAUDE.md) and the
  [visual guidelines](visual-guidelines.md).
