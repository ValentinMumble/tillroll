import {type Basis, type Categories, categoryOf, guessCategory, LEFT_OUT} from './categories';
import {bankMergeKey, mergedStore} from './merges';
import {chronological, paidOn, revolutMoment} from './moments';
import {ordersByPayment} from './orders';
import {linkOwnTransfers, nameOwnMoves} from './pairing/ownMoves';
import {linkPayPal} from './pairing/paypal';
import {linkPaybacks, matchHolderRefunds, matchOrderRefunds, matchRefunds} from './pairing/refunds';
import {cents} from './pairing/shared';
import {localDay, localTime} from './periods';
import {storeKey, storeName} from './stores';
import type {
  CategoryKey,
  EarlierRules,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Rules,
  ShopOrder,
  Transaction,
} from './types';

/**
 * The payments as Tillroll reads them: each transaction with its store (merges followed) and category, paired with the
 * other side of a move between one's own accounts (two banks, PayPal and the bank behind it) and with the payment a
 * refund gives back, so each euro counts once (src/pairing). The helpers that pick rows are in rowPicks.ts.
 */

/** A transaction with its store and category, and what it adds to the spending. */
export interface Row extends Transaction {
  store: string;
  storeKey: string;
  /** The store's own key, before any merge. */
  ownStoreKey: string;
  ownStore: string;
  /** The key its merge is saved under: its own store's, or with its bank for a merge of that bank's payments only. */
  partKey: string;
  /** Its own store's name, with its bank for a merge of that bank's payments only. */
  partName: string;
  category: CategoryKey;
  /** The category Tillroll guesses, shown as the "Automatic" choice. */
  guessed: CategoryKey;
  /** What the category comes from: picked by hand, or how sure the guess is. */
  basis: Basis;
  /** The category counts as spending. */
  counts: boolean;
  /**
   * What the row adds to the spending: the amount turned positive, less what came back in refunds; negative for a
   * refund matched with no payment, and for what a payback brought beyond its payment; 0 for a matched refund (its
   * payment costs less instead), or when not spending.
   */
  spend: number;
  /** Left out of every total, money in and out too: between one's own accounts, or ignored by hand. */
  leftOut: boolean;
  /** Money back from a store, matched with a payment or not. */
  refund: boolean;
  /**
   * For a matched refund, or money in linked by hand to the payment it pays back: that payment. Its name is its first
   * label, else its store.
   */
  refundOf: {id: string; date: string; store: string; name: string; byHand: boolean} | null;
  /** For a payment: how much of it came back in refunds. */
  refunded: number;
  /** For money in linked by hand to a payment: what it brought beyond what was left of that payment to pay back. */
  beyond: number;
  /** A bank payment that paid a PayPal purchase: a move between one's accounts, the purchase counts at PayPal. */
  viaPayPal: boolean;
  /** Labels put on it by hand. */
  labels: string[];
  /** Its category was picked for this payment only, over its store's. */
  ownCategory: boolean;
}

/** How payments are sorted: categories picked per store, the categories themselves, stores merged. */
export interface Sorting {
  rules: Rules;
  /** The categories stores had before a day (see EarlierRules). */
  earlierRules?: EarlierRules;
  categories: Categories;
  merges: Merges;
  labels: Labels;
  paymentCategories: PaymentCategories;
  /** Money in linked by hand to the payment it pays back. */
  paybacks?: Paybacks;
  /** The account holder's names (the bank accounts' names), for transfers to and from oneself. */
  me?: string[];
  /** Colisée's orders: money in that paid for one of its sales is no refund. */
  orders?: ShopOrder[];
}

/**
 * A payment with no category of its own takes the one picked for earlier payments of the same store and amount: two
 * monthly transfers to one account, the loan and the charges, sort themselves. Two picks at least, all the same, so
 * one gift among a store's purchases does not spread to every payment of that price.
 */
function followPicks(rows: Row[]) {
  const picks = new Map<string, CategoryKey[]>();
  const keyOf = (row: Row) => `${row.storeKey}|${row.currency}|${Math.sign(row.amount)}${cents(row.amount)}`;
  for (const row of rows) {
    if (!row.ownCategory) continue;
    picks.set(keyOf(row), [...(picks.get(keyOf(row)) ?? []), row.category]);
  }
  for (const row of rows) {
    const picked = picks.get(keyOf(row));
    if (row.ownCategory || !picked || picked.length < 2 || picked.some(category => category !== picked[0])) continue;
    row.category = picked[0];
    row.basis = 'picked';
  }
}

export function toRows(
  transactions: Transaction[],
  {
    rules,
    earlierRules = {},
    categories,
    merges,
    labels,
    paymentCategories,
    paybacks = {},
    me = [],
    orders = [],
  }: Sorting,
): Row[] {
  const rows: Row[] = transactions.map(transaction => {
    const ownStore = storeName(transaction.description);
    const ownStoreKey = storeKey(ownStore);
    const bank = transaction.bank ?? 'Revolut';
    // A merge of this bank's payments only comes before the store's own.
    const bankOnly = bankMergeKey(ownStoreKey, bank);
    const partKey = merges[bankOnly] ? bankOnly : ownStoreKey;
    const {store, key} = mergedStore(merges, ownStore, partKey);
    // A category picked for this payment wins over its store's, the one the store had on its day.
    const own = paymentCategories[transaction.id];
    const ownCategory = Boolean(own && categories.byKey[own]);
    const madeAt = revolutMoment(transaction);
    const day = madeAt ? localDay(madeAt) : paidOn(transaction);
    const earlier = earlierRules[key]?.find(item => day < item.until);
    const {category, basis} = ownCategory
      ? {category: own, basis: 'picked' as const}
      : categoryOf(transaction, earlier ? (earlier.category ?? undefined) : rules[key], categories, me);
    return {
      ...transaction,
      date: day,
      time: madeAt ? localTime(madeAt) : transaction.time,
      store,
      storeKey: key,
      ownStore,
      ownStoreKey,
      partKey,
      partName: partKey === ownStoreKey ? ownStore : `${ownStore} (${bank})`,
      category,
      basis,
      guessed: guessCategory(transaction, me),
      // Set below, once own transfers and refunds are known.
      counts: false,
      spend: 0,
      leftOut: false,
      refund: false,
      refundOf: null,
      refunded: 0,
      beyond: 0,
      viaPayPal: false,
      labels: labels[transaction.id] ?? [],
      ownCategory,
    };
  });
  // The pairings below take the first match they meet: the same order every time, whatever order the payments came in.
  rows.sort(chronological);
  followPicks(rows);
  linkOwnTransfers(rows);
  linkPayPal(rows);
  linkPaybacks(rows, paybacks);
  matchOrderRefunds(
    rows,
    orders.filter(order => order.side === 'purchase' && order.refunds),
    me,
  );
  matchHolderRefunds(rows, me);
  nameOwnMoves(rows, merges, me);
  const sales = orders.filter(order => order.side === 'sale' && !order.cancelled);
  matchRefunds(rows, categories, new Set(ordersByPayment(rows, sales).keys()));
  for (const row of rows) {
    row.leftOut = LEFT_OUT.includes(row.category);
    row.counts = !row.leftOut && categories.byKey[row.category].spending;
    // "0 -" keeps a payback with nothing beyond at 0, not -0.
    row.spend = !row.counts ? 0 : row.refundOf ? 0 - row.beyond : -row.amount - row.refunded;
  }
  // Newest first, each day's too: a payment the last fetch brought in lands at the top of its day.
  return rows.sort((first, second) => chronological(second, first));
}
