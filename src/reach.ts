import type {Row} from './rows';
import {paymentCount} from './text';

/** Where a category picked in a payment's sheet goes: the payments alone, their stores from them on, or whole stores. */
export type ReachScope = 'payment' | 'from' | 'store';

/** One mark of the sheet's screen: a payment, or a few in a row when the store has more than fit. */
export interface Mark {
  /** The payment the sheet is open for is in it. */
  here: boolean;
  /** The category goes there. */
  lit: boolean;
}

/** The marks that fit side by side on a phone. */
export const MARKS = 24;

/**
 * Every payment so far at the stores of these ones, oldest first, and those a category picked for this scope changes:
 * the others with a category of their own keep it (see categorize).
 */
export function reachOf(sheet: Row[], allRows: Row[], scope: ReachScope) {
  const ids = new Set(sheet.map(row => row.id));
  const firsts = new Map<string, string>();
  for (const row of sheet) {
    const first = firsts.get(row.storeKey);
    if (!first || row.date < first) firsts.set(row.storeKey, row.date);
  }
  // The rows come latest first: turned round, those of one day keep their order.
  const payments = allRows
    .filter(row => firsts.has(row.storeKey))
    .reverse()
    .sort((one, other) => one.date.localeCompare(other.date));
  const reached = new Set(
    payments
      .filter(row => {
        if (ids.has(row.id)) return true;
        if (scope === 'payment' || row.ownCategory) return false;
        return scope === 'store' || row.date >= (firsts.get(row.storeKey) ?? '');
      })
      .map(row => row.id),
  );
  return {payments, reached, next: scope !== 'payment'};
}

/** The payments as marks, a few payments in each when they are more than fit. */
export function marksOf(payments: Row[], here: Set<string>, reached: Set<string>): Mark[] {
  const count = Math.min(payments.length, MARKS);
  return Array.from({length: count}, (_, index) => {
    const from = Math.floor((index * payments.length) / count);
    const to = Math.floor(((index + 1) * payments.length) / count);
    const part = payments.slice(from, to);
    return {here: part.some(row => here.has(row.id)), lit: part.some(row => reached.has(row.id))};
  });
}

/** "Applies to 7 of 16 payments, and the next ones". */
export function reachText(reached: number, total: number, next: boolean) {
  const some =
    reached < total ? `${reached} of ${paymentCount(total)}` : total === 1 ? 'this payment' : `all ${total} payments`;
  return `Applies to ${some}${next ? ', and the next ones' : ''}`;
}
