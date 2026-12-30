import {interestOf, LIVRET_A_DAYS, livretARate} from './accountRules';
import {addDays} from './periods';
import type {Flow, SavingsAccount} from './savings';
import type {SavingsValue} from './types';
import type {AccountFigures} from './worth';

/*
 * What a savings account really earns: its growth as a yearly rate on the money in it, and what a Livret A would have
 * paid on the same money over the same days.
 */

/** A yearly rate worked out from fewer days says little: a good week would read as a great year. */
const RATE_DAYS = 90;

export interface Earned {
  /** In euros. */
  amount: number;
  /** In percent a year, on the money in it at each moment; null when it is too early to tell. */
  rate: number | null;
}

export interface Earnings {
  /** The day both count from. */
  from: string;
  own: Earned;
  livretA: Earned;
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** What was paid in after a day and up to another, less what was taken out. */
const paidBetween = (flows: Flow[], from: string, to: string) =>
  flows.filter(flow => flow.date > from && flow.date <= to).reduce((sum, flow) => sum - flow.amount, 0);

/**
 * What a livret pays between two days: interest day by day on what it holds, added to it each 31 December. `yearlyOf`
 * says what an amount earns in a year on a day. (A bank counts by half months, so it pays a little less.)
 */
export function interestPaid(
  start: SavingsValue,
  end: string,
  flows: Flow[],
  yearlyOf: (amount: number, date: string) => number,
) {
  const newYears: string[] = [];
  for (let year = Number(start.date.slice(0, 4)); `${year}-12-31` < end; year += 1) newYears.push(`${year}-12-31`);
  // Between two of these days, neither the money nor the rate changes: a new rate counts from its own day on.
  const changes = [...flows.map(flow => flow.date), ...newYears, ...LIVRET_A_DAYS.map(day => addDays(day, -1))];
  const stops = [...new Set([...changes.filter(day => day > start.date && day < end), end])].sort();
  let held = start.value;
  let due = 0;
  let total = 0;
  let from = start.date;
  for (const stop of stops) {
    due += (yearlyOf(Math.max(0, held), addDays(from, 1)) * daysBetween(from, stop)) / 365;
    held += paidBetween(flows, from, stop);
    if (newYears.includes(stop)) {
      held += due;
      total += due;
      due = 0;
    }
    from = stop;
  }
  return total + due;
}

/**
 * The yearly rate that turns what was held, and each payment from its own day, into what is held in the end: a payment
 * made last month weighs less than one made two years ago. Null over too few days, or when no rate does.
 */
export function yearlyRate(start: SavingsValue, end: SavingsValue, flows: Flow[]) {
  if (daysBetween(start.date, end.date) < RATE_DAYS) return null;
  const counted = flows.filter(flow => flow.date > start.date && flow.date <= end.date);
  const missing = (rate: number) => {
    const grown = (amount: number, from: string) => amount * (1 + rate) ** (daysBetween(from, end.date) / 365.25);
    return (
      counted.reduce((sum, flow) => sum - grown(flow.amount, flow.date), grown(start.value, start.date)) - end.value
    );
  };
  let low = -0.99;
  let high = 10;
  if (missing(low) > 0 || missing(high) < 0) return null;
  for (let step = 0; step < 60; step += 1) {
    const middle = (low + high) / 2;
    if (missing(middle) > 0) high = middle;
    else low = middle;
  }
  return low * 100;
}

/**
 * The interest a livret owes on a day and has not paid yet: it comes on 31 December, so a value typed in autumn does
 * not have it. Nothing for an account whose value says it all (funds, shares, one whose rate is not known).
 */
function interestDue(account: SavingsAccount, {date, value}: SavingsValue) {
  if (!interestOf(account, value)?.rate) return 0;
  const newYear = `${Number(date.slice(0, 4)) - 1}-12-31`;
  const start = {date: newYear, value: value - paidBetween(account.flows, newYear, date)};
  return interestPaid(start, date, account.flows, (amount, day) => interestOf(account, amount, day)?.yearly ?? 0);
}

/**
 * What an account earned between the two values its growth is counted from, beside a Livret A holding the same money
 * (with no ceiling). Null when its growth is not known, or for days before the Livret A's rates known here.
 */
export function earningsOf(account: SavingsAccount, {growth, since, end, opened}: AccountFigures): Earnings | null {
  if (growth === null || !since || !end || since.date < LIVRET_A_DAYS[0]) return null;
  const dueBefore = interestDue(account, since);
  const start = {date: since.date, value: since.value + dueBefore};
  const amount = growth + interestDue(account, end) - dueBefore;
  const paid = interestPaid(start, end.date, account.flows, (held, day) => (held * livretARate(day).rate) / 100);
  const rateFor = (earned: number) =>
    yearlyRate(
      start,
      {date: end.date, value: start.value + paidBetween(account.flows, start.date, end.date) + earned},
      account.flows,
    );
  return {
    from: opened ?? since.date,
    own: {amount, rate: rateFor(amount)},
    livretA: {amount: paid, rate: rateFor(paid)},
  };
}
