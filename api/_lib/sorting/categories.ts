import type {CategoryEdit} from '../../../src/types';
import {HttpError} from '../http.js';
import {BUDGETS, CATEGORIES, EARLIER_RULES, redis, RULES} from '../store.js';
import {isCategoryKey, isStoreKey} from './checks.js';
import type {Saves} from './entries.js';

/* The categories, the ones picked for stores and their budgets. */

function isEdit(value: unknown): value is CategoryEdit {
  const item = value as CategoryEdit;
  return (
    typeof item === 'object' &&
    item !== null &&
    isCategoryKey(item.key) &&
    typeof item.label === 'string' &&
    item.label.trim().length > 0 &&
    item.label.length <= 40 &&
    typeof item.icon === 'string' &&
    item.icon.length > 0 &&
    item.icon.length <= 16 &&
    typeof item.spending === 'boolean' &&
    (item.group === undefined || (typeof item.group === 'string' && /^[a-z-]{2,20}$/.test(item.group))) &&
    (item.hobby === undefined || typeof item.hobby === 'boolean')
  );
}

export const categoriesSaves: Saves = {
  /**
   * { store, category }: the category of a store, picked by hand, for all its payments: the categories it had before a
   * day go. A null category drops the choice.
   */
  async rules({store: storeKey, category}) {
    if (!isStoreKey(storeKey)) throw new HttpError(400, 'Expected a store');
    if (category !== null && !isCategoryKey(category)) throw new HttpError(400, 'Expected a category');
    await redis().hdel(EARLIER_RULES, storeKey);
    if (category === null) return redis().hdel(RULES, storeKey);
    return redis().hset(RULES, {[storeKey]: category});
  },

  /**
   * { store, category, earlier }: the category of a store from one payment on, and the categories it keeps before
   * (see EarlierRules). A null category drops the choice from then on.
   */
  async 'earlier-rules'({store: storeKey, category, earlier}) {
    const valid =
      isStoreKey(storeKey) &&
      (category === null || isCategoryKey(category)) &&
      Array.isArray(earlier) &&
      earlier.length <= 50 &&
      earlier.every(
        item =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.until === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.until) &&
          (item.category === null || isCategoryKey(item.category)),
      );
    if (!valid) throw new HttpError(400, 'Expected a store, its category and the ones it had before');
    const store = redis();
    const list = (earlier as {until: string; category: string | null}[]).map(({until, category: before}) => ({
      until,
      category: before,
    }));
    if (list.length) await store.hset(EARLIER_RULES, {[storeKey]: list});
    else await store.hdel(EARLIER_RULES, storeKey);
    if (category === null) return store.hdel(RULES, storeKey);
    return store.hset(RULES, {[storeKey]: category});
  },

  /** { categories }: the categories changed or added by hand, all of them at once. */
  async categories({categories}) {
    if (!Array.isArray(categories) || categories.length > 100 || !categories.every(isEdit)) {
      throw new HttpError(400, 'Expected a list of categories');
    }
    return redis().set(
      CATEGORIES,
      categories.map(({key, label, icon, spending, group, hobby}) => ({
        key,
        label: label.trim(),
        icon: icon.trim(),
        spending,
        ...(group ? {group} : {}),
        ...(hobby ? {hobby} : {}),
      })),
    );
  },

  /** { category, amount }: a category's monthly budget; null takes it off. */
  async budgets({category, amount}) {
    const valid =
      typeof category === 'string' &&
      category.length > 0 &&
      category.length <= 60 &&
      (amount === null || (typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount < 1e9));
    if (!valid) throw new HttpError(400, 'Expected a category and its monthly budget');
    if (amount === null) return redis().hdel(BUDGETS, category);
    return redis().hset(BUDGETS, {[category]: amount});
  },
};
