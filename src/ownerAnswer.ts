import type {OwnerData} from './api';
import type {Transaction} from './types';

/**
 * The owner's data as the server sends it: null for the payments or for Colisée's orders when the page said it has them
 * (see Parts in api/_lib/data.ts). The pending payments always come, in `pending` too.
 */
export type OwnerAnswer = Omit<OwnerData, 'transactions' | 'booked' | 'orders'> & {
  transactions: Transaction[] | null;
  booked?: number | null;
  pending?: Transaction[];
  orders?: OwnerData['orders'] | null;
};

/** An answer made whole, with the parts it left out taken from `held`, the data the page had when it asked. */
export function wholeOwnerData(answer: OwnerAnswer, held: OwnerData | null): OwnerData {
  const {pending = [], ...rest} = answer;
  const booked = held?.transactions.slice(0, held.booked) ?? [];
  return {
    ...rest,
    transactions: answer.transactions ?? [...booked, ...pending],
    booked: answer.booked ?? held?.booked,
    orders: answer.orders ?? held?.orders,
  };
}
