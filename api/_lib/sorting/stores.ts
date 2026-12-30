import {HttpError} from '../http.js';
import {DISTINCT, MERGES, redis} from '../store.js';
import {isStoreKey} from './checks.js';
import type {Saves} from './entries.js';

/* Stores merged into another, or marked as two. */

export const storesSaves: Saves = {
  /** { store, into }: merges a store (its key) into another (its name). A null `into` separates it. */
  async merges({store: storeKey, into}) {
    if (!isStoreKey(storeKey)) throw new HttpError(400, 'Expected a store');
    if (into === null) return redis().hdel(MERGES, storeKey);
    if (typeof into !== 'string' || !into.trim() || into.length > 200) {
      throw new HttpError(400, 'Expected the store to merge into');
    }
    return redis().hset(MERGES, {[storeKey]: into.trim()});
  },

  /** { pairs }: pairs of stores marked "not the same", so the duplicates deck never shows them again. */
  async distinct({pairs}) {
    if (
      !Array.isArray(pairs) ||
      pairs.length === 0 ||
      pairs.length > 500 ||
      !pairs.every(pair => typeof pair === 'string' && pair.includes('|') && pair.length <= 400)
    ) {
      throw new HttpError(400, 'Expected pairs of stores');
    }
    const [first, ...rest] = pairs as string[];
    return redis().sadd(DISTINCT, first, ...rest);
  },
};
