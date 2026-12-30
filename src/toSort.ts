import {type Basis, UNSURE} from './categories';
import type {Row} from './rows';
import type {CategoryKey} from './types';

/** A store whose category is a weak guess, waiting to be sorted by hand. */
export interface StoreToSort {
  key: string;
  name: string;
  currency: string;
  payments: number;
  /** Money out at that store, all time. */
  total: number;
  lastDate: string;
  /** A few of the bank's own texts, to recognise the store. */
  examples: string[];
  category: CategoryKey;
  basis: Basis;
}

/**
 * The stores with no category picked by hand whose guess is unsure (no clue, the broad retail merchant code, a
 * transfer to someone), money out only, biggest first: sorting those first changes the totals most. With
 * `everyGuess`, every store still on a guessed category, sure or not.
 */
export function storesToSort(rows: Row[], everyGuess = false): StoreToSort[] {
  const stores = new Map<string, StoreToSort & {votes: Map<CategoryKey, number>}>();
  for (const row of rows) {
    if (row.basis === 'picked' || row.amount >= 0) continue;
    const store = stores.get(row.storeKey) ?? {
      key: row.storeKey,
      name: row.store,
      currency: row.currency,
      payments: 0,
      total: 0,
      lastDate: row.date,
      examples: [] as string[],
      category: row.category,
      basis: row.basis,
      votes: new Map(),
    };
    store.payments += 1;
    store.total -= row.amount;
    if (row.date > store.lastDate) store.lastDate = row.date;
    if (store.examples.length < 3 && !store.examples.includes(row.description)) store.examples.push(row.description);
    const votes = (store.votes.get(row.category) ?? 0) + 1;
    store.votes.set(row.category, votes);
    // The store's category is the one most of its payments get, with what that guess comes from.
    if (votes > (store.votes.get(store.category) ?? 0) || store.category === row.category) {
      store.category = row.category;
      store.basis = row.basis;
    }
    stores.set(row.storeKey, store);
  }
  return [...stores.values()]
    .filter(store => everyGuess || UNSURE.includes(store.basis))
    .map(({votes: _votes, ...store}) => store)
    .sort((first, second) => second.total - first.total);
}
