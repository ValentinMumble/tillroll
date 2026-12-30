import {storeKey} from './stores';
import type {Merges} from './types';

/*
 * The stores merged into another, followed to the one they end in.
 */

/**
 * A merge of one bank's payments only is saved under the store's key and the bank ("jean dupont@Crédit
 * Coopératif"). One's own name is another account at each bank: Crédit Coopératif's "VIREMENT VERS JEAN DUPONT"
 * goes to Revolut, Revolut's "To Jean Dupont" to another bank.
 */
export const bankMergeKey = (storeKey: string, bank: string) => `${storeKey}@${bank}`;

/**
 * The store one ends in once the merges are followed. A merged store takes the name of the one it is part of (a few
 * steps at most: A into B into C). A store renamed keeps its key when only the capitals change ("Edf" to "EDF").
 * Stores merged into each other in a loop all end in the same one, the first by key.
 */
export function mergedStore(merges: Merges, ownStore: string, partKey: string) {
  let store = ownStore;
  let key = storeKey(ownStore);
  const path = [{key, name: ownStore}];
  for (let step = 0; step < 10 && merges[step === 0 ? partKey : key]; step += 1) {
    const name = merges[step === 0 ? partKey : key];
    const next = storeKey(name);
    if (next === key) return {store: name, key};
    const loop = path.findIndex(item => item.key === next);
    if (loop >= 0) {
      const end = path.slice(loop).reduce((first, item) => (item.key < first.key ? item : first));
      return {store: end.name, key: end.key};
    }
    path.push({key: next, name});
    store = name;
    key = next;
  }
  return {store, key};
}
