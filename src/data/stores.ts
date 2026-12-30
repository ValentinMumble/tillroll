import {saveDistinct, saveMerge, saveRule, saveRuleFrom} from '../api';
import {mergedInto, storeKey as keyOfStore} from '../stores';
import type {CategoryKey} from '../types';
import {withoutEarlier} from './categories';
import type {DataContext} from './model';

/** The changes to stores: merged, renamed, parted, or marked as not the same. */
export function useStoreActions({data, rows, change, focus, setFocus}: DataContext) {
  /**
   * Merges stores into one (by its name). The merged store keeps its category, or takes the first one picked by hand
   * among the stores merged into it, so no choice is lost.
   */
  async function mergeStores(storeKeys: string[], into: string) {
    if (!data) return;
    const {merges, freed} = mergedInto(data.merges, storeKeys, into);
    const targetKey = keyOfStore(into);
    const inherited = data.rules[targetKey] ? undefined : storeKeys.map(key => data.rules[key]).find(Boolean);
    const rules = inherited ? {...data.rules, [targetKey]: inherited} : data.rules;
    if (focus?.type === 'store' && storeKeys.includes(focus.key)) setFocus(null);
    await change({merges, rules}, async () => {
      await Promise.all([...freed.map(key => saveMerge(key, null)), ...storeKeys.map(key => saveMerge(key, into))]);
      if (inherited) await saveRule(targetKey, inherited);
    });
  }

  /** A pair of stores marked "not the same" in the duplicates deck. */
  async function markDistinct(pair: string) {
    if (!data) return;
    await change({distinct: [...data.distinct, pair]}, () => saveDistinct([pair]));
  }

  async function separateStore(storeKey: string) {
    if (!data) return;
    const merges = {...data.merges};
    delete merges[storeKey];
    await change({merges}, () => saveMerge(storeKey, null));
  }

  /**
   * A new name is a merge into that name. The category picked for the store moves to the new name, unless that name
   * is another store's that has its own (then it is a merge into that store).
   */
  async function renameStore(storeKey: string, name: string, newName: string) {
    if (!data || !newName.trim() || newName === name) return;
    const newKey = keyOfStore(newName);
    // Another store already has that name: the rename would merge them.
    const taken = newKey !== storeKey && rows.some(row => row.storeKey === newKey);
    if (taken && !window.confirm(`${newName} is already a store. Merge ${name} into it?`)) return;
    const {merges, freed} = mergedInto(data.merges, [storeKey], newName);
    const category = data.rules[storeKey];
    const moveCategory = Boolean(category) && newKey !== storeKey && !data.rules[newKey];
    const rules = moveCategory ? {...data.rules, [newKey]: category} : data.rules;
    // The categories it had before a day move with it.
    const carried = moveCategory ? data.earlierRules[storeKey] : undefined;
    const earlierRules = carried ? {...data.earlierRules, [newKey]: carried} : data.earlierRules;
    if (focus?.type === 'store' && focus.key === storeKey) setFocus({type: 'store', key: newKey, name: newName});
    await change({merges, rules, earlierRules}, async () => {
      await Promise.all([...freed.map(key => saveMerge(key, null)), saveMerge(storeKey, newName)]);
      if (moveCategory) await (carried ? saveRuleFrom(newKey, category, carried) : saveRule(newKey, category));
    });
  }

  /** The store dialog's Save: a new name (a merge into it, see renameStore) and the category, in one change. */
  async function editStore(storeKey: string, name: string, newName: string, category: CategoryKey | null) {
    if (!data) return;
    const renamed = newName !== name;
    const newKey = renamed ? keyOfStore(newName) : storeKey;
    const {merges, freed} = renamed ? mergedInto(data.merges, [storeKey], newName) : {merges: data.merges, freed: []};
    const rules = {...data.rules};
    if (category) rules[newKey] = category;
    else delete rules[newKey];
    // A rename alone keeps the categories the store had before a day; a new category covers every payment.
    const carried = renamed && category === (data.rules[storeKey] ?? null) ? data.earlierRules[storeKey] : undefined;
    const earlierRules = carried
      ? {...data.earlierRules, [newKey]: carried}
      : withoutEarlier(data.earlierRules, [newKey]);
    if (focus?.type === 'store' && focus.key === storeKey) setFocus({type: 'store', key: newKey, name: newName});
    await change({merges, rules, earlierRules}, async () => {
      await Promise.all(freed.map(key => saveMerge(key, null)));
      if (renamed) await saveMerge(storeKey, newName);
      await (carried ? saveRuleFrom(newKey, category, carried) : saveRule(newKey, category));
    });
  }

  return {mergeStores, markDistinct, separateStore, renameStore, editStore};
}
