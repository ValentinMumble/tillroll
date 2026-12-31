import {addDays} from './periods';
import type {Flow, SavingsAccount} from './savings';
import type {Prices, SavingsValue, Trade} from './types';

/**
 * The PEA's shares and cash, worked out from its trade notices (src/trades.ts), the payments to it and each share's
 * daily price: what it is worth without typing it.
 */

/** The savings account the trades belong to (see src/savings.ts). */
export const SHARES_ACCOUNT = 'pea';

/** The money a buy needed may show at the bank a few days after it. */
const PAID_LATE_DAYS = 5;

/** With no price for this long the lookup has stopped: the value can be typed again. */
export const PRICE_OLD_DAYS = 7;

const cents = (value: number) => Math.round(value * 100) / 100;

const oldestFirst = (trades: Trade[]) =>
  [...trades].sort((first, second) => (first.date < second.date ? -1 : first.date > second.date ? 1 : 0));

/** What a trade took from the account's cash (a sale: less than nothing). */
const spentOn = (trade: Trade) => (trade.side === 'buy' ? trade.net : -trade.net);

/** How many shares a trade added. */
const sharesIn = (trade: Trade) => (trade.side === 'buy' ? trade.quantity : -trade.quantity);

/**
 * Money paid in that no payment shows (before the bank's payments Tillroll has, or from a bank it does not know): what
 * the trades took beyond the payments seen, on the day of the buy that needed it. So the cash never goes under zero,
 * and what the account grew is not counted as money from nowhere.
 */
export function unseenPayments(flows: Flow[], trades: Trade[]): Flow[] {
  const unseen: Flow[] = [];
  let spent = 0;
  let filled = 0;
  for (const trade of oldestFirst(trades)) {
    spent += spentOn(trade);
    const seenBy = addDays(trade.date, PAID_LATE_DAYS);
    const paidIn = flows.filter(flow => flow.date <= seenBy).reduce((sum, flow) => sum - flow.amount, 0);
    const short = cents(spent - paidIn - filled);
    if (short <= 0) continue;
    unseen.push({date: trade.date, amount: -short});
    filled += short;
  }
  return unseen;
}

interface Priced {
  date: string;
  price: number;
  /** Looked up, else what a trade paid. */
  lookedUp: boolean;
}

/** A share's prices, oldest first: the ones looked up and, on a day without one, what a trade paid. */
function pricesOf(isin: string, trades: Trade[], prices: Prices): Priced[] {
  const closes = prices[isin]?.closes ?? {};
  return [
    ...Object.entries(closes).map(([date, price]) => ({date, price, lookedUp: true})),
    ...trades
      .filter(trade => trade.isin === isin && closes[trade.date] === undefined)
      .map(({date, price}) => ({date, price, lookedUp: false})),
  ].sort((first, second) => (first.date < second.date ? -1 : first.date > second.date ? 1 : 0));
}

/** Whether each share's latest price is the one already known, for the same day. */
export function samePrices(before: Prices, after: Prices) {
  const latest = (prices: Prices, isin: string) => {
    const closes = prices[isin]?.closes ?? {};
    const day = Object.keys(closes).sort().at(-1);
    return day && `${day} ${closes[day]}`;
  };
  return Object.keys(after).every(isin => latest(before, isin) === latest(after, isin));
}

/** A share held now. */
export interface Holding {
  isin: string;
  name: string;
  quantity: number;
  /** What one cost on average, fees in. */
  cost: number;
  price: number;
  /** The day of its price, and whether it was looked up (else it is what the last trade paid). */
  pricedOn: string;
  lookedUp: boolean;
  value: number;
  /** What it is worth beyond what it cost. */
  gain: number;
  /** Its colour, the same whatever it is worth: by when it was first bought. */
  colour: string;
}

export interface Shares {
  /** What the account was worth, shares and cash, on each day with a price, oldest first. */
  values: SavingsValue[];
  /** The largest first. */
  holdings: Holding[];
  /** Paid in and not in shares. */
  cash: number;
}

/** The colours of the shares held, in the order they were first bought; grey past them, as for the cash. */
const SHARE_COLOURS = ['var(--cat-1)', 'var(--cat-3)', 'var(--cat-5)', 'var(--cat-7)', 'var(--cat-4)'];
export const CASH_COLOUR = 'var(--cat-grey)';

/** Its shares now: how many of each, what they cost and what they are worth. */
function holdingsNow(trades: Trade[], prices: Prices): Holding[] {
  return [...new Set(trades.map(trade => trade.isin))]
    .flatMap(isin => {
      let quantity = 0;
      let cost = 0;
      for (const trade of trades.filter(item => item.isin === isin)) {
        // A sale takes its shares at what they cost on average, so the ones left keep their cost.
        cost += trade.side === 'buy' ? trade.net : quantity > 0 ? -cost * Math.min(1, trade.quantity / quantity) : 0;
        quantity += sharesIn(trade);
      }
      const latest = pricesOf(isin, trades, prices).at(-1);
      if (quantity < 1e-6 || !latest) return [];
      return [
        {
          isin,
          name: prices[isin]?.name ?? trades.findLast(trade => trade.isin === isin)?.name ?? isin,
          quantity,
          cost: cost / quantity,
          price: latest.price,
          pricedOn: latest.date,
          lookedUp: latest.lookedUp,
          value: cents(quantity * latest.price),
          gain: cents(quantity * latest.price - cost),
        },
      ];
    })
    .map((holding, index) => ({...holding, colour: SHARE_COLOURS[index] ?? CASH_COLOUR}))
    .sort((first, second) => second.value - first.value);
}

/** The shares and the cash of an account with trades, and its value day by day; null without a trade. */
export function sharesOf(account: SavingsAccount, trades: Trade[], prices: Prices): Shares | null {
  if (trades.length === 0) return null;
  const sorted = oldestFirst(trades);
  const priced = new Map(
    [...new Set(sorted.map(trade => trade.isin))].map(isin => [isin, pricesOf(isin, sorted, prices)]),
  );
  const cashOn = (date: string) =>
    account.flows.filter(flow => flow.date <= date).reduce((sum, flow) => sum - flow.amount, 0) -
    sorted.filter(trade => trade.date <= date).reduce((sum, trade) => sum + spentOn(trade), 0);
  const heldOn = (isin: string, date: string) =>
    sorted.filter(trade => trade.isin === isin && trade.date <= date).reduce((sum, trade) => sum + sharesIn(trade), 0);
  // The days with something to say: the first payment, each trade, and each price of a share held.
  const days = new Set([...(account.first ? [account.first] : []), ...sorted.map(trade => trade.date)]);
  for (const [isin, list] of priced) {
    for (const {date} of list) if (date >= sorted[0].date && heldOn(isin, date) > 1e-6) days.add(date);
  }
  const values = [...days].sort().map(date => ({
    date,
    value: cents(
      [...priced].reduce(
        (sum, [isin, list]) => sum + heldOn(isin, date) * (list.findLast(item => item.date <= date)?.price ?? 0),
        cashOn(date),
      ),
    ),
  }));
  return {values, holdings: holdingsNow(sorted, prices), cash: cents(cashOn('9999-12-31'))};
}

/** A part of the account in its ring: a share held, or the cash. */
export interface SharePart {
  key: string;
  name: string;
  value: number;
  /** From 0 to 1. */
  share: number;
  colour: string;
}

/** What the account is made of, the largest share first and the cash last; nothing to compare with one part only. */
export function partsOf({holdings, cash}: Shares): SharePart[] {
  const parts = [
    ...holdings.map(({isin, name, value, colour}) => ({key: isin, name, value, colour})),
    {key: 'cash', name: 'Cash', value: cash, colour: CASH_COLOUR},
  ].filter(part => part.value > 0);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return parts.length < 2 ? [] : parts.map(part => ({...part, share: part.value / total}));
}
