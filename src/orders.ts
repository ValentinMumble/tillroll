import {createContext, useContext} from 'react';
import type {Row} from './rows';
import {plain, remembering} from './text';
import type {CategoryKey, ShopOrder} from './types';

/**
 * Colisée's orders (see ShopOrder) matched with the payments that paid them, so a payment can show what it bought: the
 * payment at the order's shop of the same amount, a few days after the order (a shop charges when it ships). Each order
 * goes with one payment and each payment with one order, the closest in time first. A sale made in person has no shop:
 * it goes with the only money in from someone of its amount. A refund shows the order of the payment it gives back.
 */

/** The orders by payment, for the lists' rows (see PaymentOrder). */
export const PaymentOrders = createContext<Map<string, ShopOrder>>(new Map());

/** A title's separators: a comma, a bracket, a bar or a dash between spaces. */
const SEPARATOR = /\s*(,|\(|\[|\||\s[-\u2013\u2014]\s)/;
/** A short title keeps at least this many characters: "Acme - pièces..." does not stop at "Acme". */
const SHORTEST = 12;

/** A short title's words at most. */
const WORDS = 3;
/** Small words that say nothing at the end of a short title ("Support Mural pour", "Pièces de"). */
const CONNECTORS = new Set('a à and avec de des du en et for in la le les of pour the with'.split(' '));

/**
 * An order's title for a small label: its first three words, before its first separator after a few words
 * ("Lampe Frontale Rechargeable, 1200 Lumens" gives "Lampe Frontale Rechargeable"). A lone dash is not a word, and a
 * small word does not end it. The label cuts what is still too long.
 */
export function shortTitle(title: string) {
  const cut = title.slice(SHORTEST).search(SEPARATOR);
  const words = (cut < 0 ? title : title.slice(0, SHORTEST + cut))
    .split(/\s+/)
    .filter(word => /[\p{L}\d]/u.test(word))
    .slice(0, WORDS);
  while (words.length > 1 && CONNECTORS.has(words[words.length - 1].toLowerCase())) words.pop();
  return words.join(' ');
}

/** Days a payment can come before its order (a time zone, the order saved late) and after it (charged on shipping). */
const BEFORE = 3;
const AFTER = 14;
/** How far a price turned into euros can be from its payment: the card's rate is not the day's. */
const RATE_GAP = 0.04;
/**
 * Sites that keep a balance of one's sales (Vinted's and Leboncoin's wallets): a purchase there can take part of its
 * price from it, so the card pays less than the order. Such a payment goes with the order only within this many days of
 * it (paid at once), and once its own order has had time to reach Colisée: until then, a payment just made would take a
 * dearer order of the same day.
 */
const BALANCES = new Set(['vinted', 'leboncoin']);
const BALANCE_DAYS = 2;
const BALANCE_WAIT = 3 * 3_600_000;

/** What Colisée gives as the shop of a sale or purchase made off the sites, added by hand. */
const IN_PERSON = 'person';

/** A name as letters and digits only, for finding a shop in a store's name ("Materiel.Net" has "materielnet"). */
const letters = remembering(text => plain(text).replace(/[^a-z0-9]/g, ''));

/** Words that end a shop's name on its orders but are often left out by the bank ("momox shop" is paid to "Momox"). */
const SHOP_ENDING = /(?:[\s.-]+(?:shop|store|france|fr|eu))+$/;

/** Words that start a shop's name on its orders and the bank leaves out ("Boutique FPV FLY" is paid to "Fpv Fly"). */
const SHOP_START = /^(?:(?:la|le|the)\s+)?(?:boutique|shop|store|magasin)\s+/;

/** An order's shop as letters, without such a start or ending unless too little is left to find it by. */
const shopLetters = remembering(shop => {
  const short = letters(plain(shop).trim().replace(SHOP_START, '').replace(SHOP_ENDING, ''));
  return short.length >= 4 ? short : letters(shop);
});

/** The names a payment can give an order's shop by: the shop's, or the seller's at a marketplace. None in person. */
const namesOf = (order: ShopOrder) =>
  order.shop === IN_PERSON
    ? []
    : [...new Set([order.shop, order.seller ?? ''].map(shopLetters))].filter(name => name.length >= 3);

const DAY = 86_400_000;

/**
 * The sales made in person with the money in that paid them. The bank names the buyer, whom Colisée does not know, so
 * only the amount, to the cent, and the days tell: a sale and a payment go together when neither fits another one, or it
 * is a guess. `taken`: payments that have their order, or come from a site where things are sold.
 */
function soldInPerson(rows: Row[], orders: ShopOrder[], taken: (row: Row) => boolean) {
  const sales = orders.filter(order => order.shop === IN_PERSON && order.side === 'sale' && order.exact);
  if (sales.length === 0) return [];
  const paidIn = rows.filter(
    row =>
      row.amount > 0 &&
      row.currency === 'EUR' &&
      (row.kind === 'income' || row.kind === 'transfer') &&
      row.category !== 'own' &&
      row.category !== 'savings' &&
      (!row.refundOf || row.refundOf.byHand) &&
      !taken(row),
  );
  const pairs = sales.flatMap(order =>
    paidIn
      .filter(row => {
        const gap = (Date.parse(row.date) - Date.parse(order.date)) / DAY;
        return Math.round(row.amount * 100) === order.cents && gap >= -BEFORE && gap <= AFTER;
      })
      .map(row => ({order, row})),
  );
  return pairs.filter(pair =>
    pairs.every(other => other === pair || (other.order !== pair.order && other.row !== pair.row)),
  );
}

/** The most payments an order is split into. */
const PARTS = 3;

/** The sets of two or three payments of one day that add up to a price in cents. */
function partsOf(rows: Row[], cents: number) {
  const sets: Row[][] = [];
  const centsOf = (row: Row) => Math.round(Math.abs(row.amount) * 100);
  const grow = (set: Row[], from: number, total: number) => {
    if (set.length >= 2 && total === cents) sets.push(set);
    if (set.length === PARTS || total >= cents) return;
    for (let next = from; next < rows.length; next++) {
      if (set.length > 0 && rows[next].date !== set[0].date) continue;
      grow([...set, rows[next]], next + 1, total + centsOf(rows[next]));
    }
  };
  grow([], 0, 0);
  return sets;
}

/** The orders by the id of the payment that paid them (or of a refund of it). */
export function ordersByPayment(rows: Row[], orders: ShopOrder[], now = Date.now()) {
  const found = new Map<string, ShopOrder>();
  if (orders.length === 0) return found;
  const shops = [...new Set(orders.flatMap(namesOf))];
  const shopsIn = remembering(name => shops.filter(shop => letters(name).includes(shop)));
  // The payments at each shop, in euros: not a bank payment that only topped up PayPal, nor a refund of a payment (money
  // in linked by hand to a payment, like a sale that pays back its purchase, has its own order).
  const atShop = new Map<string, {row: Row; at: number}[]>();
  for (const row of rows) {
    if (row.currency !== 'EUR' || row.viaPayPal || (row.refundOf && !row.refundOf.byHand)) continue;
    // One entry a payment, whatever names it is found by, so an order known by two of them sees it once.
    const entry = {row, at: Date.parse(row.date)};
    for (const shop of new Set([row.store, row.ownStore, row.description].flatMap(shopsIn))) {
      const list = atShop.get(shop) ?? [];
      list.push(entry);
      atShop.set(shop, list);
    }
  }
  // `short`: the cents a part of the price leaves to the site's balance, 0 for a whole price.
  const pairs: {order: ShopOrder; row: Row; gap: number; short: number}[] = [];
  for (const order of orders) {
    const orderedAt = Date.parse(order.date);
    const payments = new Set(namesOf(order).flatMap(name => atShop.get(name) ?? []));
    for (const {row, at} of payments) {
      if ((order.side === 'purchase') !== row.amount < 0) continue;
      const gap = (at - orderedAt) / DAY;
      if (gap < -BEFORE || gap > AFTER) continue;
      const off = Math.abs(Math.abs(row.amount) * 100 - order.cents);
      const part =
        order.side === 'purchase' &&
        order.exact &&
        BALANCES.has(letters(order.shop)) &&
        -row.amount * 100 < order.cents &&
        gap >= 0 &&
        gap <= BALANCE_DAYS &&
        !(row.seenAt && now - Date.parse(row.seenAt) < BALANCE_WAIT);
      if (!part && (order.exact ? off >= 0.5 : off > order.cents * RATE_GAP)) continue;
      pairs.push({order, row, gap: Math.abs(gap), short: part && off >= 0.5 ? off : 0});
    }
  }
  // Prices in euros first, then whole prices, then the parts closest to their price, then the closest days, then an
  // order that went through over one cancelled (often ordered again the same day: the payment is the new one's).
  pairs.sort(
    (first, second) =>
      Number(second.order.exact) - Number(first.order.exact) ||
      first.short - second.short ||
      first.gap - second.gap ||
      Number(Boolean(first.order.cancelled)) - Number(Boolean(second.order.cancelled)),
  );
  const used = new Set<string>();
  for (const {order, row} of pairs) {
    if (found.has(row.id) || used.has(order.key)) continue;
    found.set(row.id, order);
    used.add(order.key);
  }
  // An order paid in parts (a marketplace charges each seller apart): payments of one day at its shop, none taken yet,
  // that add up to its price to the cent. Only one such set, or it is a guess.
  for (const order of orders) {
    if (used.has(order.key) || !order.exact) continue;
    const orderedAt = Date.parse(order.date);
    const free = [...new Set(namesOf(order).flatMap(name => atShop.get(name) ?? []))]
      .filter(({row, at}) => {
        const gap = (at - orderedAt) / DAY;
        return gap >= -BEFORE && gap <= AFTER && !found.has(row.id) && (order.side === 'purchase') === row.amount < 0;
      })
      .map(({row}) => row);
    const sets = partsOf(free, order.cents);
    if (sets.length !== 1) continue;
    for (const row of sets[0]) found.set(row.id, order);
    used.add(order.key);
  }
  const soldAt = new Set(orders.filter(order => order.side === 'sale').flatMap(namesOf));
  const fromSite = new Set([...soldAt].flatMap(shop => (atShop.get(shop) ?? []).map(({row}) => row.id)));
  for (const {order, row} of soldInPerson(rows, orders, ({id}) => found.has(id) || fromSite.has(id))) {
    found.set(row.id, order);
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
 * Two words side by side count once more, as a brand or a model often is.
 */
export interface Suggestion {
  category: CategoryKey;
  /** How sure: from 0.5, about 9 in 10 are right on the owner's own picks; from 0.8 (SURE), about 19 in 20. */
  score: number;
}

/** Below this, no suggestion. */
const LIKELY = 0.5;
/** From this, a payment filed elsewhere says so in the lists. */
export const SURE = 0.8;

/** Words that say nothing of what an item is, in the shops' French and English. */
const FILLER = new Set('and avec des for les lot more pack pcs piece pieces pour sans set the une with'.split(' '));

/** A word that says something of an item: three letters or more, not a bare number, not filler. */
const telling = (word: string) => word.length >= 3 && !/^\d+$/.test(word) && !FILLER.has(word);

/** An order title's words, once each: no accents, three letters or more, no bare numbers, no filler. */
export function titleWords(title: string) {
  const words = plain(title)
    .split(/[^a-z0-9]+/)
    .filter(telling);
  return [...new Set(words)];
}

/**
 * What a title says, for the suggestions: its words, then each two of them side by side, as a brand or a model often
 * is ("teenage engineering"). An order of the same brand then weighs more than two orders that share two loose words.
 */
export function titleTerms(title: string) {
  const raw = plain(title).split(/[^a-z0-9]+/);
  const pairs = raw
    .slice(1)
    .flatMap((word, index) => (telling(raw[index]) && telling(word) ? [`${raw[index]} ${word}`] : []));
  return [...titleWords(title), ...new Set(pairs)];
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
    for (const word of titleTerms(orders.get(row.id)!.title)) entry.words.set(word, (entry.words.get(word) ?? 0) + 1);
    taught.set(row.category, entry);
  }
  // A word said under several categories tells less.
  const spread = new Map<string, number>();
  for (const {words} of taught.values()) for (const word of words.keys()) spread.set(word, (spread.get(word) ?? 0) + 1);
  const found = new Map<string, Suggestion>();
  for (const row of purchases) {
    const words = titleTerms(orders.get(row.id)!.title).filter(word => spread.has(word));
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
