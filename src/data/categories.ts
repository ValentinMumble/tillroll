import {saveBudget, saveCategories, saveRule} from '../api';
import {type Category, editsFrom, newCategoryKey} from '../categories';
import type {CategoryKey, EarlierRules} from '../types';
import type {DataContext} from './model';

/** The stores' earlier categories dropped: a category for a whole store covers its past payments too. */
export function withoutEarlier(earlierRules: EarlierRules, storeKeys: string[]) {
  if (!storeKeys.some(key => earlierRules[key])) return earlierRules;
  const kept = {...earlierRules};
  for (const key of storeKeys) delete kept[key];
  return kept;
}

/** The changes to the categories themselves, to a store's, and to their budgets. */
export function useCategoryActions({data, dataNow, categories, change, setNotice}: DataContext) {
  async function changeCategory(storeKey: string, category: CategoryKey | null) {
    if (!data) return;
    const rules = {...data.rules};
    if (category) rules[storeKey] = category;
    else delete rules[storeKey];
    const earlierRules = withoutEarlier(data.earlierRules, [storeKey]);
    await change({rules, earlierRules}, () => saveRule(storeKey, category));
  }

  /** The category list as the editor leaves it. */
  async function saveCategoryList(list: Category[]) {
    const edits = editsFrom(list);
    await change({categories: edits}, () => saveCategories(edits));
  }

  /** A category's monthly budget (null takes it off, with an Undo). */
  async function setBudget(category: CategoryKey, amount: number | null) {
    if (!data) return;
    const before = data.budgets[category];
    const budgets = {...data.budgets};
    if (amount === null) delete budgets[category];
    else budgets[category] = amount;
    await change({budgets}, () => saveBudget(category, amount));
    if (amount !== null || before === undefined) return;
    setNotice({
      tone: 'info',
      text: `The budget of ${categories.byKey[category]?.label ?? category} is taken off.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const restored = {...dataNow()?.budgets, [category]: before};
          void change({budgets: restored}, () => saveBudget(category, before));
        },
      },
    });
  }

  /** A category made from the sorting deck, picked at once for the store. */
  async function addCategoryFor(storeKey: string, label: string, icon: string) {
    if (!data) return;
    const key = newCategoryKey(label);
    const edits = [...data.categories, {key, label, icon, spending: true}];
    await change({categories: edits}, () => saveCategories(edits));
    await changeCategory(storeKey, key);
  }

  return {changeCategory, saveCategoryList, setBudget, addCategoryFor};
}
