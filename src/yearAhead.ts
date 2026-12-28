import {addDays, daysBetween, periodEnd, shiftPeriod} from './periods';
import type {Subscription} from './report';
import type {Row} from './rows';

/** A payment to expect over the next twelve months: one that comes every month, or a bill that comes once a year. */
export interface ComingPayment {
  key: string;
  storeKey: string;
  store: string;
  /** The store's name, with the category when the store has two regular payments. */
  name: string;
  /** What one charge costs, and what a year of them does. */
  price: number;
  yearly: number;
  last: string;
  next: string;
  /** What a charge cost a year before the latest one, when there was one. */
  yearAgo: number | null;
}

export interface YearAhead {
  /** What they all cost a year. */
  total: number;
  /** The bills that come once a year, the next one first. */
  yearly: ComingPayment[];
  /** The regular payments, the dearest first. */
  monthly: ComingPayment[];
}

/** How far from a year apart two charges of a yearly bill are, in days: a weekend, or a card charged a little late. */
const SLACK = 10;
/** A yearly bill this late (in days) has stopped. */
const LATE = 45;

/** A price that moved for real: by 50 cents and 3% at least (a bill that moves by a few cents did not). */
export const priceMoved = (change: number, price: number) => Math.abs(change) >= Math.max(0.5, price * 0.03);

/** The same day a year later or earlier; 29 February becomes the 28th. */
function yearsFrom(date: string, years: number) {
  const month = shiftPeriod(date.slice(0, 7), 'month', years * 12);
  const day = `${month}-${date.slice(8, 10)}`;
  const lastDay = periodEnd(month, 'month');
  return day > lastDay ? lastDay : day;
}

/** Days from one date to a later one (daysBetween counts both ends). */
const gapOf = (earlier: string, later: string) => daysBetween(earlier, later) - 1;

/**
 * The bills that come once a year, as of a day: a store whose latest charges are each about a year after the one
 * before, at a price that did not jump (three quarters to one and a half times), and that charged nothing else in
 * between: a shop visited twice, a year apart, would have other visits. Transfers are left out: they go to people.
 */
function yearlyBills(rows: Row[], day: string, monthly: Set<string>): ComingPayment[] {
  const byStore = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.spend <= 0 || row.date > day || row.kind === 'transfer' || monthly.has(row.storeKey)) continue;
    byStore.set(row.storeKey, [...(byStore.get(row.storeKey) ?? []), row]);
  }
  return [...byStore].flatMap(([storeKey, charges]) => {
    if (charges.length < 2) return [];
    const [last, before] = charges.sort((first, second) => (first.date < second.date ? 1 : -1));
    const gap = gapOf(before.date, last.date);
    const ratio = last.spend / before.spend;
    if (Math.abs(gap - 365) > SLACK || ratio < 0.75 || ratio > 1.5) return [];
    const next = yearsFrom(last.date, 1);
    if (addDays(next, LATE) < day) return [];
    return [
      {
        key: storeKey,
        storeKey,
        store: last.store,
        name: last.store,
        price: last.spend,
        yearly: last.spend,
        last: last.date,
        next,
        yearAgo: before.spend,
      },
    ];
  });
}

/** What a monthly payment cost a year before its latest charge: the closest price around that day, none if too far. */
function priceYearAgo(rows: Row[], item: Subscription) {
  const day = yearsFrom(item.last.date, -1);
  const [from, to] = [addDays(day, -15), addDays(day, 15)];
  const prices = rows
    .filter(
      row => row.storeKey === item.storeKey && row.category === item.category && row.date >= from && row.date <= to,
    )
    .map(row => row.spend)
    .filter(price => price >= item.last.amount / 2 && price <= item.last.amount * 2)
    .sort((first, second) => Math.abs(first - item.last.amount) - Math.abs(second - item.last.amount));
  return prices[0] ?? null;
}

/** What a year costs as of `month`: the regular payments found that month, twelve times each, and the yearly bills. */
export function yearAheadOf(rows: Row[], month: string, subscriptions: Subscription[]): YearAhead {
  const monthly = subscriptions.map(item => ({
    key: item.key,
    storeKey: item.storeKey,
    store: item.store,
    name: item.name,
    price: item.monthly,
    yearly: item.monthly * 12,
    last: item.last.date,
    next: item.next,
    yearAgo: priceYearAgo(rows, item),
  }));
  const yearly = yearlyBills(rows, periodEnd(month, 'month'), new Set(subscriptions.map(item => item.storeKey))).sort(
    (first, second) => (first.next < second.next ? -1 : 1),
  );
  return {total: [...monthly, ...yearly].reduce((sum, item) => sum + item.yearly, 0), yearly, monthly};
}
