import type {Row} from './rows';
import type {ShopOrder} from './types';

/**
 * Where the payment list opens "in context" (see Payments): every payment around a day, these ones marked, the store
 * its banner names, and the day Back brings into view.
 */
export interface Spot {
  date: string;
  ids: string[];
  marked: string;
  backTo?: string;
}

/** The payment a money in pays back or refunds; Back brings the money in's day into view. */
export function paidSpot(credit: Row): Spot | null {
  if (!credit.refundOf) return null;
  const {id, date, store} = credit.refundOf;
  return {date, ids: [id], marked: store, backTo: credit.date};
}

/** The payments that paid a Colisée order (one, or its parts), around the first; none when no payment matched it. */
export function orderSpot(rows: Row[], paymentOrders: Map<string, ShopOrder>, key: string): Spot | null {
  const paid = rows
    .filter(row => paymentOrders.get(row.id)?.key === key)
    .sort((first, second) => (first.date < second.date ? -1 : first.date > second.date ? 1 : 0));
  const first = paid[0];
  return first ? {date: first.date, ids: paid.map(row => row.id), marked: first.store} : null;
}

/**
 * The Colisée orders a payment matched, by order key in key order, with the day of the first payment: what Colisée
 * reads to link those orders here.
 */
export function orderDays(rows: Row[], paymentOrders: Map<string, ShopOrder>) {
  const days: Record<string, string> = {};
  for (const row of rows) {
    const key = paymentOrders.get(row.id)?.key;
    if (key && (!days[key] || row.date < days[key])) days[key] = row.date;
  }
  return Object.fromEntries(Object.entries(days).sort(([first], [second]) => (first < second ? -1 : 1)));
}

/** The Colisée order a Tillroll address opens (#order=<key>), when it names one. */
export function linkedOrder(hash: string) {
  const match = /^#order=(.+)$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}
