import {saveCategories, saveOrderPayments, savePaybacks, savePaymentCategories, saveRule, saveRuleFrom} from '../api';
import {newCategoryKey} from '../categories';
import {dayLabel} from '../periods';
import type {Row} from '../rows';
import {paymentCount} from '../text';
import type {CategoryKey} from '../types';
import {withoutEarlier} from './categories';
import type {DataContext} from './model';

/** The changes to payments: their category, what they pay back and the order they paid. */
export function usePaymentActions({data, dataNow, categories, change, setNotice}: DataContext) {
  /**
   * The category of some payments: for their stores (every payment there, past and future, and the payments given
   * back to their store), for their stores from these payments on (the earlier ones keep the category they had), or
   * for these payments only. null goes back to the automatic category. A notice says what changed, with an Undo
   * (not in the deck, which has its own Back).
   */
  async function categorize(targets: Row[], category: CategoryKey | null, scope: string, undo = true) {
    if (!data) return;
    if (undo) noteCategorized(targets, category, scope);
    const paymentCategories = {...data.paymentCategories};
    const paymentChanges: Record<string, CategoryKey | null> = {};
    if (scope === 'from') {
      const rules = {...data.rules};
      const earlierRules = {...data.earlierRules};
      // Each store from its first payment among these on.
      const firsts = new Map<string, string>();
      for (const row of targets) {
        const first = firsts.get(row.storeKey);
        if (!first || row.date < first) firsts.set(row.storeKey, row.date);
      }
      for (const [key, day] of firsts) {
        const history = earlierRules[key] ?? [];
        // What the store had just before that day, kept for the payments before it.
        const before = history.find(item => day < item.until)?.category ?? rules[key] ?? null;
        const kept = history.filter(item => item.until <= day);
        const earlier = before === category ? kept : [...kept, {until: day, category: before}];
        if (earlier.length) earlierRules[key] = earlier;
        else delete earlierRules[key];
        if (category) rules[key] = category;
        else delete rules[key];
      }
      for (const row of targets) {
        if (!paymentCategories[row.id]) continue;
        delete paymentCategories[row.id];
        paymentChanges[row.id] = null;
      }
      await change({rules, earlierRules, paymentCategories}, async () => {
        await Promise.all([...firsts.keys()].map(key => saveRuleFrom(key, category, earlierRules[key] ?? [])));
        if (Object.keys(paymentChanges).length) await savePaymentCategories(paymentChanges);
      });
      return;
    }
    if (scope === 'payment') {
      for (const row of targets) {
        if (category) paymentCategories[row.id] = category;
        else delete paymentCategories[row.id];
        paymentChanges[row.id] = category;
      }
      await change({paymentCategories}, () => savePaymentCategories(paymentChanges));
      return;
    }
    const rules = {...data.rules};
    const stores = [...new Set(targets.map(row => row.storeKey))];
    for (const key of stores) {
      if (category) rules[key] = category;
      else delete rules[key];
    }
    for (const row of targets) {
      if (!paymentCategories[row.id]) continue;
      delete paymentCategories[row.id];
      paymentChanges[row.id] = null;
    }
    const earlierRules = withoutEarlier(data.earlierRules, stores);
    await change({rules, earlierRules, paymentCategories}, async () => {
      await Promise.all(stores.map(key => saveRule(key, category)));
      if (Object.keys(paymentChanges).length) await savePaymentCategories(paymentChanges);
    });
  }

  /**
   * Says what a change of category did ("3 payments ignored", "Lidl is in Groceries now"), with an Undo that puts the
   * stores' categories and the payments' own back as they were.
   */
  function noteCategorized(targets: Row[], category: CategoryKey | null, scope: string) {
    if (!data || targets.length === 0) return;
    const before = {rules: data.rules, earlierRules: data.earlierRules, paymentCategories: data.paymentCategories};
    const stores = scope === 'payment' ? [] : [...new Set(targets.map(row => row.storeKey))];
    const payments = targets.map(row => row.id);
    const label = category ? (categories.byKey[category]?.label ?? category) : null;
    const names = [...new Set(targets.map(row => row.store))];
    const who =
      scope === 'payment' ? paymentCount(targets.length) : names.length === 1 ? names[0] : `${names.length} stores`;
    const plural = scope === 'payment' ? targets.length > 1 : names.length > 1;
    const from = scope === 'from' ? ` from ${dayLabel([...targets].map(row => row.date).sort()[0], true)} on` : '';
    const text =
      category === 'ignored'
        ? `${who} ${plural ? 'are' : 'is'} ignored${from}.`
        : label
          ? `${who} ${plural ? 'are' : 'is'} in ${label} now${from}.`
          : `${who} ${plural ? 'go' : 'goes'} back to the automatic category${from}.`;
    setNotice({
      tone: 'info',
      text,
      names,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const now = dataNow();
          if (!now) return;
          const rules = {...now.rules};
          const earlierRules = {...now.earlierRules};
          const paymentCategories = {...now.paymentCategories};
          const paymentChanges: Record<string, CategoryKey | null> = {};
          for (const key of stores) {
            if (before.rules[key]) rules[key] = before.rules[key];
            else delete rules[key];
            if (before.earlierRules[key]) earlierRules[key] = before.earlierRules[key];
            else delete earlierRules[key];
          }
          for (const id of payments) {
            const own = before.paymentCategories[id] ?? null;
            if (own) paymentCategories[id] = own;
            else delete paymentCategories[id];
            paymentChanges[id] = own;
          }
          void change({rules, earlierRules, paymentCategories}, async () => {
            await Promise.all(
              stores.map(key => saveRuleFrom(key, before.rules[key] ?? null, before.earlierRules[key] ?? [])),
            );
            await savePaymentCategories(paymentChanges);
          });
        },
      },
    });
  }

  /** Money in linked to the payment it pays back, which then costs that much less; null takes the link off. */
  async function setPayback(row: Row, paymentId: string | null) {
    if (!data) return;
    const paybacks = {...data.paybacks};
    if (paymentId) paybacks[row.id] = paymentId;
    else delete paybacks[row.id];
    await change({paybacks}, () => savePaybacks({[row.id]: paymentId}));
  }

  /** A category made from the category sheet, used at once for the payments it was opened for. */
  async function createCategoryFor(targets: Row[], label: string, icon: string, scope: string) {
    if (!data) return;
    const key = newCategoryKey(label);
    const edits = [...data.categories, {key, label, icon, spending: true}];
    await change({categories: edits}, () => saveCategories(edits));
    await categorize(targets, key, scope);
  }

  /** Which Colisée orders a payment matched, and its first payment's day, for Colisée to link those orders here. */
  async function setOrderPayments(days: Record<string, string>) {
    await change({orderPayments: days}, () => saveOrderPayments(days));
  }

  return {categorize, setPayback, createCategoryFor, setOrderPayments};
}
