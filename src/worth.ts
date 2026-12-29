import {BANK_NAMES} from './banks';
import {addDays, today} from './periods';
import type {Row} from './rows';
import {estimateNow, growthBetween, inOrder, type SavingsAccount, savingsAccounts} from './savings';
import {SHARES_ACCOUNT, sharesOf} from './shares';
import type {Prices, SavingsStatement, SavingsStatements, SavingsValue, SavingsValues, Trades} from './types';

/** The net worth's figures, account by account: what each is worth, what it grew, and how far its meter is lit. */

/** Values by their day, oldest first. */
export const byDate = (values: SavingsValue[]) =>
  [...values].sort((first, second) => (first.date < second.date ? -1 : 1));

/**
 * An account's values, oldest first: the ones typed, and its statements' (a value typed on the same day wins). The ones
 * worked out from its shares (see sharesOf) win over a typed one of their day: it may leave out the cash.
 */
export function knownValues(typed: SavingsValue[], statement?: SavingsStatement, worked: SavingsValue[] = []) {
  const workedDays = new Set(worked.map(item => item.date));
  const counted = typed.filter(item => !workedDays.has(item.date));
  const fromStatements = (statement?.values ?? [])
    .filter(item => item.value > 0 && !counted.some(other => other.date === item.date))
    .map(item => ({date: item.date, value: item.value}));
  return byDate([...worked, ...counted, ...fromStatements]);
}

export interface AccountFigures {
  /** Its values, typed and from its statements, oldest first, and the latest. */
  sorted: SavingsValue[];
  latest: SavingsValue | undefined;
  /** Its value now: the latest one, and what was paid in or taken out since. */
  estimate: ReturnType<typeof estimateNow> | null;
  /** The day of its first payment, when its statements saw it open or its shares tell its whole life. */
  opened: string | null;
  /** What it grew beyond what was paid in, between these two values; null when they are not enough to tell. */
  growth: number | null;
  since: SavingsValue | undefined;
  end: SavingsValue | undefined;
  /** The fees its statements took from the payments over that growth, already off it: the insurer's own gain is before. */
  entryFees: number;
  /** Grown from the first payment: what was paid in and what it grew add up to its value. */
  sums: boolean;
}

/**
 * An account's figures from its values typed and its statements. `historyFrom` is the first day of its bank's payments
 * in Tillroll: what was paid in before it is unknown, so what it grew counts from the first value after it. A closed
 * account grew up to its last value, not to the nothing left once emptied. `worked`: its values from its shares; what
 * it grew then counts from its first payment.
 */
export function accountFigures(
  account: SavingsAccount,
  values: SavingsValue[],
  statement?: SavingsStatement,
  historyFrom?: string,
  closed = false,
  worked: SavingsValue[] = [],
): AccountFigures {
  const sorted = knownValues(values, statement, worked);
  const latest = sorted.at(-1);
  // Statements that start at nothing saw the account open: what it grew counts from its first payment.
  const seenOpen = worked.length > 0 || statement?.values.some(item => item.value === 0);
  const opened = seenOpen && account.first ? account.first : null;
  // Values from before the bank's payments Tillroll has (older statements) draw the chart, but what was paid in
  // between them is unknown: what it grew counts from the first value inside those payments.
  const counted = historyFrom ? sorted.filter(item => item.date >= historyFrom) : sorted;
  const since = opened ? {date: addDays(opened, -1), value: 0} : counted[0];
  const end = closed ? sorted.findLast(item => item.value >= 1) : latest;
  const growth =
    end && since && end.date > since.date && (opened || counted.length > 1) ? growthBetween(account, since, end) : null;
  const entryFees = (statement?.movements ?? [])
    .filter(({kind, date}) => kind === 'entry-fee' && since && end && date > since.date && date <= end.date)
    .reduce((sum, fee) => sum + fee.amount, 0);
  const estimate = latest ? estimateNow(account, latest) : null;
  const sums = Boolean(!closed && opened && estimate && growth !== null && account.first);
  return {sorted, latest, estimate, opened, growth, since, end, entryFees, sums};
}

/** An account's bank: the one the money moved from, or the one its name says for an account added by hand. */
export const bankOf = (account: SavingsAccount) =>
  account.bank ?? BANK_NAMES.find(bank => account.name.toLowerCase().includes(bank.toLowerCase())) ?? null;

/** What the savings accounts' values come from. */
export interface SavingsSources {
  values: SavingsValues;
  /** An assurance vie's statements read from their PDFs, by account. */
  statements: SavingsStatements;
  /** The shares bought and sold in the PEA, and their prices: its value is worked out from them. */
  trades: Trades;
  prices: Prices;
  /** The account holders each bank names, as the bank connections give them. */
  holders: Record<string, string[]>;
}

/**
 * Every savings account (of one currency, `rows` newest first), the open ones with their figures and what they hold in
 * all: null when none has a value. An account emptied (its value now under €1, its last move money taken out, or with
 * no move a value before it, like a flat once paid out) is closed, so out of them.
 */
export function savingsNow(
  rows: Row[],
  currency: string,
  {values, statements, trades, prices, holders}: SavingsSources,
  order: string[] = [],
) {
  // The PEA's trades are in euros: another currency's page has none.
  const tradeList = currency === 'EUR' ? Object.values(trades) : [];
  const accounts = inOrder(savingsAccounts(rows, today().slice(0, 7), values, holders, statements, tradeList), order);
  const sharesAccount = accounts.find(account => account.key === SHARES_ACCOUNT);
  const worked = sharesAccount ? sharesOf(sharesAccount, tradeList, prices) : null;
  const sharesIn = (account: SavingsAccount) => (account.key === SHARES_ACCOUNT ? worked : null);
  // Each bank's first payment in Tillroll (rows come newest first).
  const firstDays = new Map<string, string>();
  for (const row of rows) firstDays.set(row.bank ?? 'Revolut', row.date);
  const historyFrom = (account: SavingsAccount) => (account.bank ? firstDays.get(account.bank) : undefined);
  const open = accounts
    .map(account => ({
      account,
      figures: accountFigures(
        account,
        values[account.key]?.values ?? [],
        statements[account.key],
        historyFrom(account),
        false,
        sharesIn(account)?.values,
      ),
    }))
    .filter(({account, figures: {estimate, sorted}}) => {
      if (!estimate || Math.abs(estimate.value) >= 1) return true;
      // Emptied: its last move took money out, or with no move, it had value before (a flat once paid out).
      const emptied = account.flows[0] ? account.flows[0].amount > 0 : sorted.some(item => item.value >= 1);
      return !emptied;
    });
  // One with no value yet is left out of the total.
  const total = open.some(({figures}) => figures.estimate)
    ? open.reduce((sum, {figures}) => sum + (figures.estimate?.value ?? 0), 0)
    : null;
  return {accounts, open, total, sharesIn, historyFrom};
}

export type SavingsNow = ReturnType<typeof savingsNow>;

/**
 * How many of a meter's lights are on: its amount's share of the largest one, at least one as soon as it holds a euro,
 * none under that (an account emptied, or in the red).
 */
export function litLights(amount: number, largest: number, lights: number) {
  if (amount < 1 || largest < 1) return 0;
  return Math.min(lights, Math.max(1, Math.round((amount / largest) * lights)));
}
