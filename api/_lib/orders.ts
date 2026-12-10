import type {ShopOrder} from '../../src/types';
import {COLISEE_ORDERS, redis} from './store.js';

/** An order as Colisée keeps it, the fields read here only. */
interface ColiseeOrder {
  key?: string;
  site?: string;
  shop?: string;
  side?: string;
  title?: string;
  photo?: string;
  price?: number;
  currency?: string;
  euros?: number;
  createdAt?: string;
  stage?: string;
}

/** Colisée's orders with a photo and a price, cut to what a payment needs (the long titles cut too). */
export async function shopOrders(): Promise<ShopOrder[]> {
  const orders = ((await redis().hvals(COLISEE_ORDERS)) ?? []) as ColiseeOrder[];
  return orders
    .flatMap(order => {
      const exact = (order.currency ?? 'EUR') === 'EUR';
      const cents = exact ? order.price : order.euros;
      if (
        !order.key ||
        !order.site ||
        !order.title ||
        !order.photo?.startsWith('https://') ||
        !order.createdAt ||
        !(typeof cents === 'number' && cents > 0) ||
        (order.side !== 'purchase' && order.side !== 'sale')
      ) {
        return [];
      }
      return [
        {
          key: order.key,
          shop: order.site === 'shop' && order.shop ? order.shop : order.site,
          side: order.side,
          title: order.title.length > 120 ? `${order.title.slice(0, 119)}…` : order.title,
          photo: order.photo,
          cents,
          exact,
          date: order.createdAt.slice(0, 10),
          ...(order.stage === 'cancelled' ? {cancelled: true} : {}),
        } satisfies ShopOrder,
      ];
    })
    .sort((first, second) => (first.key < second.key ? -1 : first.key > second.key ? 1 : 0));
}
