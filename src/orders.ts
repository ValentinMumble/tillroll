import {createContext, useContext} from 'react';
import type {Row} from './rows';
import {plain} from './text';
import type {CategoryKey, ShopOrder} from './types';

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
  // Prices in euros first, then the closest days, then an order that went through over one cancelled (often ordered
  // again the same day: the payment is the new one's).
  pairs.sort(
    (first, second) =>
      Number(second.order.exact) - Number(first.order.exact) ||
      first.gap - second.gap ||
      Number(Boolean(first.order.cancelled)) - Number(Boolean(second.order.cancelled)),
  );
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

/**
 * A category for a payment, from the words of its order's title: what the owner picked for the single payments whose
 * orders said the same words (an order of "K110S main blades" filed under Helicopter suggests it for the next K110S
 * part). Only picks for one payment teach it, never a store's category: Amazon's says nothing of what was bought.
 */
export interface Suggestion {
  category: CategoryKey;
  /** How sure: from 0.5, about 9 in 10 are right on the owner's own picks; from 0.8 (SURE), almost all. */
  score: number;
}

/** Below this, no suggestion. */
const LIKELY = 0.5;
/** From this, a payment filed elsewhere says so in the lists. */
export const SURE = 0.8;

/** Words that say nothing of what an item is, in the shops' French and English. */
const FILLER = new Set('and avec des for les lot more pack pcs piece pieces pour sans set the une with'.split(' '));

/** An order title's words, once each: no accents, three letters or more, no bare numbers, no filler. */
export function titleWords(title: string) {
  const words = plain(title)
    .split(/[^a-z0-9]+/)
    .filter(word => word.length >= 3 && !/^\d+$/.test(word) && !FILLER.has(word));
  return [...new Set(words)];
}

/** The suggestions by payment id, for the payments with an order (refunds left out). */
export function suggestCategories(rows: Row[], orders: Map<string, ShopOrder>) {
  // What each category's picked orders said: how many orders, and how many of them said each word.
  const taught = new Map<CategoryKey, {orders: number; words: Map<string, number>}>();
  const purchases = rows.filter(row => orders.has(row.id) && row.amount < 0 && !row.refundOf);
  for (const row of purchases) {
    if (!row.ownCategory || !row.counts) continue;
    const entry = taught.get(row.category) ?? {orders: 0, words: new Map<string, number>()};
    entry.orders += 1;
    for (const word of titleWords(orders.get(row.id)!.title)) entry.words.set(word, (entry.words.get(word) ?? 0) + 1);
    taught.set(row.category, entry);
  }
  // A word said under several categories tells less.
  const spread = new Map<string, number>();
  for (const {words} of taught.values()) for (const word of words.keys()) spread.set(word, (spread.get(word) ?? 0) + 1);
  const found = new Map<string, Suggestion>();
  for (const row of purchases) {
    const words = titleWords(orders.get(row.id)!.title).filter(word => spread.has(word));
    let best: Suggestion | null = null;
    for (const [category, entry] of taught) {
      let score = 0;
      for (const word of words) {
        const said = entry.words.get(word);
        if (said) score += Math.sqrt(said / entry.orders) / spread.get(word)!;
      }
      if (score >= LIKELY && (!best || score > best.score)) best = {category, score};
    }
    if (best) found.set(row.id, best);
  }
  return found;
}

/** The suggestions by payment, for the lists' rows and the category sheet. */
export const CategorySuggestions = createContext<Map<string, Suggestion>>(new Map());

/** What the category sheet shows of a payment's order: its photo and title, and the category its words suggest. */
export interface FromOrder {
  title: string;
  photo: string;
  /** Left out when it is the payment's category already. */
  category: CategoryKey | null;
}

/** The order of the one payment a sheet is for, if Colisée knows it. */
export function useFromOrder(row: Row | undefined): FromOrder | null {
  const orders = useContext(PaymentOrders);
  const suggestions = useContext(CategorySuggestions);
  const order = row && orders.get(row.id);
  if (!row || !order) return null;
  const suggested = suggestions.get(row.id)?.category;
  return {title: order.title, photo: order.photo, category: suggested && suggested !== row.category ? suggested : null};
}
