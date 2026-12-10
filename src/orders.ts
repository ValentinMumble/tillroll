import {createContext} from 'react';
import type {Row} from './rows';
import {plain} from './text';
import type {ShopOrder} from './types';

/**
 * Colisée's orders (see ShopOrder) matched with the payments that paid them, so a payment can show what it bought: the
 * payment at the order's shop of the same amount, a few days after the order (a shop charges when it ships). Each order
 * goes with one payment and each payment with one order, the closest in time first. A refund shows the order of the
 * payment it gives back.
 */

/** The orders by payment, for the lists' rows (see OrderPhoto). */
export const PaymentOrders = createContext<Map<string, ShopOrder>>(new Map());

/** Days a payment can come before its order (a time zone, the order saved late) and after it (charged on shipping). */
const BEFORE = 3;
const AFTER = 14;
/** How far a price turned into euros can be from its payment: the card's rate is not the day's. */
const RATE_GAP = 0.04;

/** A name as letters and digits only, for finding a shop in a store's name ("Materiel.Net" has "materielnet"). */
const letters = (text: string) => plain(text).replace(/[^a-z0-9]/g, '');

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** The orders by the id of the payment that paid them (or of a refund of it). */
export function ordersByPayment(rows: Row[], orders: ShopOrder[]) {
  const found = new Map<string, ShopOrder>();
  if (orders.length === 0) return found;
  const shops = [...new Set(orders.map(order => letters(order.shop)))].filter(shop => shop.length >= 3);
  // The payments at each shop, in euros: not a bank payment that only topped up PayPal, nor a refund of a payment.
  const atShop = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.currency !== 'EUR' || row.viaPayPal || row.refundOf) continue;
    const names = [row.store, row.ownStore, row.description].map(letters);
    for (const shop of shops) {
      if (names.some(name => name.includes(shop))) atShop.set(shop, [...(atShop.get(shop) ?? []), row]);
    }
  }
  const pairs: {order: ShopOrder; row: Row; gap: number}[] = [];
  for (const order of orders) {
    for (const row of atShop.get(letters(order.shop)) ?? []) {
      if ((order.side === 'purchase') !== row.amount < 0) continue;
      const gap = daysBetween(order.date, row.date);
      if (gap < -BEFORE || gap > AFTER) continue;
      const off = Math.abs(Math.abs(row.amount) * 100 - order.cents);
      if (order.exact ? off >= 0.5 : off > order.cents * RATE_GAP) continue;
      pairs.push({order, row, gap: Math.abs(gap)});
    }
  }
  // Prices in euros first, then the closest days.
  pairs.sort((first, second) => Number(second.order.exact) - Number(first.order.exact) || first.gap - second.gap);
  const used = new Set<string>();
  for (const {order, row} of pairs) {
    if (found.has(row.id) || used.has(order.key)) continue;
    found.set(row.id, order);
    used.add(order.key);
  }
  for (const row of rows) {
    const order = row.refundOf && !row.refundOf.byHand ? found.get(row.refundOf.id) : undefined;
    if (order && !found.has(row.id)) found.set(row.id, order);
  }
  return found;
}
