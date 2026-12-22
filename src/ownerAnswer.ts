import type {OwnerData} from './api';
import type {ShopOrder, Transaction} from './types';

/**
 * The owner's data as the server sends it, without what the page said it has (see Parts in api/_lib/data.ts): the
 * payments and Colisée's orders are null then, or come as only the ones that changed, and a small list the page has is
 * not there. The pending payments always come, in `pending` too.
 */
export type OwnerAnswer = Partial<Omit<OwnerData, 'transactions' | 'booked' | 'orders'>> & {
  transactions: Transaction[] | null;
  booked?: number | null;
  changedPayments?: Transaction[];
  pending?: Transaction[];
  orders?: ShopOrder[] | null;
  changedOrders?: ShopOrder[];
  goneOrders?: string[];
};

/** A list with the items that changed put in, and those gone taken out, in the order of their keys as the server's. */
function withChanges<Item>(items: Item[], changed: Item[], gone: string[], keyOf: (item: Item) => string) {
  const byKey = new Map(items.map(item => [keyOf(item), item]));
  for (const item of changed) byKey.set(keyOf(item), item);
  for (const key of gone) byKey.delete(key);
  return [...byKey].sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0)).map(([, item]) => item);
}

/** An answer made whole, with what it left out taken from `held`, the data the page had when it asked. */
export function wholeOwnerData(answer: OwnerAnswer, held: OwnerData | null): OwnerData {
  const {pending = [], changedPayments, changedOrders, goneOrders = [], ...rest} = answer;
  let booked = held?.transactions.slice(0, held.booked) ?? [];
  if (changedPayments?.length) booked = withChanges(booked, changedPayments, [], payment => payment.id);
  let orders = answer.orders ?? held?.orders;
  if (changedOrders) orders = withChanges(orders ?? [], changedOrders, goneOrders, order => order.key);
  return {
    // Every small list is in one or the other: the server leaves out only those the page has.
    ...(held as OwnerData),
    ...rest,
    transactions: answer.transactions ?? [...booked, ...pending],
    booked: answer.booked ?? booked.length,
    orders,
  };
}
