import type {
  Balance,
  Budgets,
  SavingsGoals,
  CategoryEdit,
  EarlierRules,
  Grants,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Payslips,
  Prices,
  Rules,
  TaxNotices,
  TaxRate,
  SavingsStatements,
  SavingsValues,
  Trades,
  Trips,
} from '../../src/types';
import {
  BALANCES,
  BUDGETS,
  CATEGORIES,
  DISTINCT,
  EARLIER_RULES,
  fromStored,
  GRANTS,
  LABELS,
  MERGES,
  ORDER_PAYMENTS,
  PAYBACKS,
  PAYMENT_CATEGORIES,
  PAYSLIPS,
  PRICES,
  redis,
  RULES,
  SAVINGS_GOALS,
  SAVINGS_ORDER,
  SAVINGS_STATEMENTS,
  SAVINGS_VALUES,
  SKIPPED_FILES,
  type StoredTransaction,
  TAX_NOTICES,
  TAX_RATE,
  TRADES,
  TRANSACTIONS,
  TRIPS,
} from './store.js';
import {createHash} from 'node:crypto';
import {preferredAmount} from './bank.js';
import {shopOrders} from './orders.js';
import {connections, pendingByBank} from './sync.js';

/**
 * The owner's data, for GET /api/data and the answer to a sync: the transactions (bank sync and imported
 * statements), how they are sorted (categories per store, categories changed, stores merged, money in linked to what
 * it pays back, labels and the trips among them), the savings values typed by hand and the statements read from PDFs,
 * the PEA's trades and its shares' prices, the payslips' figures, the budgets and the savings goals, and the bank connections with their accounts' balances. Its `version` is a fingerprint of all that:
 * the page sends the one it has, and a sync answers "unchanged" instead of the same few megabytes again.
 */
export async function ownerData() {
  const data = await readOwnerData();
  return {...data, version: createHash('sha1').update(JSON.stringify(data)).digest('base64url')};
}

const byText = (first: string, second: string) => (first < second ? -1 : first > second ? 1 : 0);

/** A hash's fields in key order. */
function inKeyOrder<Hash extends object>(hash: Hash | null) {
  return Object.fromEntries(Object.entries(hash ?? {}).sort(([first], [second]) => byText(first, second))) as Hash;
}

async function readOwnerData() {
  const store = redis();
  const [
    booked,
    pending,
    rules,
    earlierRules,
    categories,
    merges,
    labels,
    trips,
    paymentCategories,
    paybacks,
    distinct,
    savingsValues,
    savingsStatements,
    trades,
    prices,
    payslips,
    taxRate,
    taxNotices,
    skippedFiles,
    grants,
    budgets,
    savingsGoals,
    savingsOrder,
    balances,
    current,
    orders,
    orderPayments,
  ] = await Promise.all([
    store.hgetall<Record<string, StoredTransaction>>(TRANSACTIONS),
    pendingByBank(),
    store.hgetall<Rules>(RULES),
    store.hgetall<EarlierRules>(EARLIER_RULES),
    store.get<CategoryEdit[]>(CATEGORIES),
    store.hgetall<Merges>(MERGES),
    store.hgetall<Labels>(LABELS),
    store.hgetall<Trips>(TRIPS),
    store.hgetall<PaymentCategories>(PAYMENT_CATEGORIES),
    store.hgetall<Paybacks>(PAYBACKS),
    store.smembers(DISTINCT),
    store.hgetall<SavingsValues>(SAVINGS_VALUES),
    store.hgetall<SavingsStatements>(SAVINGS_STATEMENTS),
    store.hgetall<Trades>(TRADES),
    store.hgetall<Prices>(PRICES),
    store.hgetall<Payslips>(PAYSLIPS),
    store.get<TaxRate>(TAX_RATE),
    store.hgetall<TaxNotices>(TAX_NOTICES),
    store.smembers(SKIPPED_FILES),
    store.hgetall<Grants>(GRANTS),
    store.hgetall<Budgets>(BUDGETS),
    store.hgetall<SavingsGoals>(SAVINGS_GOALS),
    store.get<string[]>(SAVINGS_ORDER),
    store.hgetall<Record<string, Balance>>(BALANCES),
    connections(),
    shopOrders(),
    store.get<Record<string, string>>(ORDER_PAYMENTS),
  ]);
  // In a fixed order: Redis hands a hash's fields and a set's members in any order, and the same data must read the
  // same, for its version.
  return {
    transactions: [
      ...Object.entries(inKeyOrder(booked)).map(([id, stored]) => fromStored(id, stored)),
      ...Object.values(pending).flat(),
    ],
    rules: inKeyOrder(rules),
    earlierRules: inKeyOrder(earlierRules),
    categories: categories ?? [],
    merges: inKeyOrder(merges),
    labels: inKeyOrder(labels),
    trips: inKeyOrder(trips),
    paymentCategories: inKeyOrder(paymentCategories),
    paybacks: inKeyOrder(paybacks),
    distinct: (distinct ?? []).sort(byText),
    savingsValues: inKeyOrder(savingsValues),
    savingsStatements: inKeyOrder(savingsStatements),
    trades: inKeyOrder(trades),
    prices: inKeyOrder(prices),
    payslips: inKeyOrder(payslips),
    taxRate: taxRate ?? null,
    taxNotices: inKeyOrder(taxNotices),
    skippedFiles: (skippedFiles ?? []).sort(byText),
    grants: inKeyOrder(grants),
    budgets: inKeyOrder(budgets),
    savingsGoals: inKeyOrder(savingsGoals),
    savingsOrder: savingsOrder ?? [],
    orderPayments: inKeyOrder(orderPayments),
    // The balances of the banks still connected, each the one Tillroll prefers among those its bank sent (a balance
    // saved before that preference changed takes it now, not at the next sync).
    balances: Object.values(inKeyOrder(balances))
      .filter(balance => current.some(item => item.bank === balance.bank))
      .map(balance => ({...balance, amount: (balance.byType && preferredAmount(balance.byType)) ?? balance.amount})),
    connections: current.sort((first, second) => byText(first.id, second.id)),
    orders,
  };
}
