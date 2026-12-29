import {bankName, PEA_PAYMENT} from './banks';
import {type Basis, type Categories, categoryOf, guessCategory, LEFT_OUT, namesMe, UNSURE} from './categories';
import {ordersByPayment} from './orders';
import {addDays, localDay, localTime, shiftPeriod} from './periods';
import {storeKey, storeName} from './stores';
import {plain} from './text';
import type {
  CategoryKey,
  EarlierRules,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Rules,
  ShopOrder,
  Transaction,
} from './types';

/**
 * The payments as Tillroll reads them: each transaction with its store (merges followed) and category, paired with the
 * other side of a move between one's own accounts (two banks, PayPal and the bank behind it) and with the payment a
 * refund gives back, so each euro counts once. Then the helpers that pick rows: by day, to show, to check, to sort.
 */

/** A transaction with its store and category, and what it adds to the spending. */
export interface Row extends Transaction {
  store: string;
  storeKey: string;
  /** The store's own key, before any merge. */
  ownStoreKey: string;
  ownStore: string;
  /** The key its merge is saved under: its own store's, or with its bank for a merge of that bank's payments only. */
  partKey: string;
  /** Its own store's name, with its bank for a merge of that bank's payments only. */
  partName: string;
  category: CategoryKey;
  /** The category Tillroll guesses, shown as the "Automatic" choice. */
  guessed: CategoryKey;
  /** What the category comes from: picked by hand, or how sure the guess is. */
  basis: Basis;
  /** The category counts as spending. */
  counts: boolean;
  /**
   * What the row adds to the spending: the amount turned positive, less what came back in refunds; negative for a
   * refund matched with no payment, and for what a payback brought beyond its payment; 0 for a matched refund (its
   * payment costs less instead), or when not spending.
   */
  spend: number;
  /** Left out of every total, money in and out too: between one's own accounts, or ignored by hand. */
  leftOut: boolean;
  /** Money back from a store, matched with a payment or not. */
  refund: boolean;
  /**
   * For a matched refund, or money in linked by hand to the payment it pays back: that payment. Its name is its first
   * label, else its store.
   */
  refundOf: {id: string; date: string; store: string; name: string; byHand: boolean} | null;
  /** For a payment: how much of it came back in refunds. */
  refunded: number;
  /** For money in linked by hand to a payment: what it brought beyond what was left of that payment to pay back. */
  beyond: number;
  /** A bank payment that paid a PayPal purchase: a move between one's accounts, the purchase counts at PayPal. */
  viaPayPal: boolean;
  /** Labels put on it by hand. */
  labels: string[];
  /** Its category was picked for this payment only, over its store's. */
  ownCategory: boolean;
}

/** How payments are sorted: categories picked per store, the categories themselves, stores merged. */
export interface Sorting {
  rules: Rules;
  /** The categories stores had before a day (see EarlierRules). */
  earlierRules?: EarlierRules;
  categories: Categories;
  merges: Merges;
  labels: Labels;
  paymentCategories: PaymentCategories;
  /** Money in linked by hand to the payment it pays back. */
  paybacks?: Paybacks;
  /** The account holder's names (the bank accounts' names), for transfers to and from oneself. */
  me?: string[];
  /** Colisée's orders: money in that paid for one of its sales is no refund. */
  orders?: ShopOrder[];
}

/** A refund is matched with a payment made at most this many days before it. */
const REFUND_DAYS = 180;
/** Money moved between one's own accounts at two banks leaves one and reaches the other this many days apart at most. */
const TRANSFER_DAYS = 3;

/**
 * What a search looks in: the store, the bank's text, the labels (with or without their #), and the amount written
 * both ways ("448.80", "448,80").
 */
export function searchText(row: Row) {
  const amount = Math.abs(row.amount).toFixed(2);
  const labels = row.labels.map(label => `${label} #${label}`).join(' ');
  return plain(`${row.store} ${row.description} ${labels} ${amount} ${amount.replace('.', ',')}`);
}

/**
 * A search as typed, split into its choices: "lidl or aldi" (or "lidl | aldi") finds either, and the words of one
 * choice must all be there. An amount searched for can carry its sign or its currency ("-448,80 €"). None for an empty
 * search.
 */
export function searchTerms(query: string) {
  const choices: string[][] = [[]];
  for (const word of plain(query).replace(/\|/g, ' | ').split(/\s+/)) {
    if (word === 'or' || word === '|') {
      choices.push([]);
      continue;
    }
    const term = word.replace(/^[-+−]|€/g, '');
    if (term) choices[choices.length - 1].push(term);
  }
  return choices.filter(choice => choice.length > 0);
}

/** Whether a row matches a search (see searchTerms): any row for an empty one. */
export function matchesSearch(row: Row, terms: string[][]) {
  if (terms.length === 0) return true;
  const text = searchText(row);
  return terms.some(choice => choice.every(word => text.includes(word)));
}

/**
 * The money in that gave each payment back, by the payment's id, oldest first: refunds, and paybacks linked by hand
 * (see linkPaybacks), which make it paid back rather than refunded.
 */
export function givenBack(rows: Row[]) {
  const map = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.refundOf) map.set(row.refundOf.id, [...(map.get(row.refundOf.id) ?? []), row]);
  }
  for (const list of map.values()) list.sort((first, second) => (first.date < second.date ? -1 : 1));
  return map;
}

/** A payment partly refunded or paid back: what it still costs shows under its amount. */
export const partlyGivenBack = (row: Row) => row.amount < 0 && row.refunded > 0 && row.spend >= 0.005;

/** What gave a payment back, as a heading: paid back when a payback was linked by hand to it, refunded otherwise. */
export const givenTitle = (credits: Row[] = []) =>
  credits.some(credit => credit.refundOf?.byHand) ? 'Paid back by' : 'Refunded by';

/** The bank a row comes from: older rows have none, they are Revolut's. */
export const bankOf = (row: Row) => row.bank ?? 'Revolut';

/**
 * A merge of one bank's payments only is saved under the store's key and the bank ("valentin dijkstra@Crédit
 * Coopératif"). One's own name is another account at each bank: Crédit Coopératif's "VIREMENT VERS VALENTIN DIJKSTRA"
 * goes to Revolut, Revolut's "To Valentin Dijkstra" to another bank.
 */
export const bankMergeKey = (storeKey: string, bank: string) => `${storeKey}@${bank}`;

/**
 * The day a card payment was made. A deferred debit card is booked at the start of the next month, with the day of
 * the payment in the text: "CB CAFE POP FACT 270826" was paid on 27 Aug 2026. Boursorama books a card payment a day
 * or two late and writes its day first: "CARTE 27/08/26 CAFE POP CB*1234".
 */
function paidOn({date, description}: Transaction) {
  const fact =
    /\bFACT (\d{2})(\d{2})(\d{2})\b/.exec(description) ??
    /^(?:carte|avoir|retrait dab) (\d{2})\/(\d{2})\/(\d{2})\b/i.exec(description);
  if (!fact) return date;
  const day = `20${fact[3]}-${fact[2]}-${fact[1]}`;
  return !Number.isNaN(Date.parse(day)) && day <= date && day >= addDays(date, -62) ? day : date;
}
const cents = (amount: number) => Math.round(Math.abs(amount) * 100);

/**
 * Rows grouped by a key, each group in the rows' order. The pairings below look for a match among the rows that may
 * fit (the same amount, say) rather than all of them: tens of thousands of payments made the page slow to open.
 */
function groupBy<Key>(rows: Row[], keyOf: (row: Row) => Key) {
  const groups = new Map<Key, Row[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/**
 * When a synced Revolut payment was made, from its id (the first part of its UUID counts the seconds since 1970). Its
 * day and time in the browser's time zone come from there: Revolut dates payments in UTC, so one paid just after
 * midnight in Paris would otherwise sit under the day before.
 */
function revolutMoment(transaction: Transaction) {
  if (transaction.time || (transaction.bank ?? 'Revolut') !== 'Revolut') return undefined;
  const head = /^bank:[^:]+:([0-9a-f]{8})-[0-9a-f]{4}-/.exec(transaction.id);
  if (!head) return undefined;
  const at = parseInt(head[1], 16) * 1000;
  // Only a moment near its day: an id of another shape never gives a time.
  if (Math.abs(at - Date.parse(transaction.date)) > 2 * 86_400_000) return undefined;
  return new Date(at);
}

/**
 * When the bank sync first saw a payment the bank gives no time for (Boursorama gives only the day), as "HH:MM": only
 * when that was on the payment's own day, since a later day says nothing of its time.
 */
export function seenTimeOf({date, time, seenAt}: Pick<Transaction, 'date' | 'time' | 'seenAt'>): string | undefined {
  if (time || !seenAt) return undefined;
  const seen = new Date(seenAt);
  return localDay(seen) === date ? localTime(seen) : undefined;
}

/**
 * Where a payment sits in its day, "YYYY-MM-DD HH:MM": its time, else when the bank sync first saw it (after the day's
 * other payments when that was on a later day). One with neither comes first in its day.
 */
export function momentOf({date, time, seenAt}: Pick<Transaction, 'date' | 'time' | 'seenAt'>) {
  if (time) return `${date} ${time}`;
  if (!seenAt) return date;
  const seen = new Date(seenAt);
  const day = localDay(seen);
  return day > date ? `${date} 24:00` : day === date ? `${date} ${localTime(seen)}` : date;
}

/** Oldest first, by day, then time, then id: one order for the same payments, however they were loaded. */
const chronological = (first: Row, second: Row) => {
  const firstMoment = momentOf(first);
  const secondMoment = momentOf(second);
  if (firstMoment !== secondMoment) return firstMoment < secondMoment ? -1 : 1;
  return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
};

/**
 * A payment with no category of its own takes the one picked for earlier payments of the same store and amount: two
 * monthly transfers to one account, the loan and the charges, sort themselves. Two picks at least, all the same, so
 * one gift among a store's purchases does not spread to every payment of that price.
 */
function followPicks(rows: Row[]) {
  const picks = new Map<string, CategoryKey[]>();
  const keyOf = (row: Row) => `${row.storeKey}|${row.currency}|${Math.sign(row.amount)}${cents(row.amount)}`;
  for (const row of rows) {
    if (!row.ownCategory) continue;
    picks.set(keyOf(row), [...(picks.get(keyOf(row)) ?? []), row.category]);
  }
  for (const row of rows) {
    const picked = picks.get(keyOf(row));
    if (row.ownCategory || !picked || picked.length < 2 || picked.some(category => category !== picked[0])) continue;
    row.category = picked[0];
    row.basis = 'picked';
  }
}

/**
 * Money between one's own accounts at two banks shows on both. The side that says so (a top-up, one's own name)
 * makes the other one, the same amount the other way at another bank a few days apart, a move between one's
 * accounts too: a card payment to Revolut from the other bank, say. A category picked by hand stays.
 */
function linkOwnTransfers(rows: Row[]) {
  if (new Set(rows.map(bankOf)).size < 2) return;
  const open = new Map<string, Row[]>();
  for (const row of rows) {
    // PayPal's payments pair with the bank's own way (see linkPayPal).
    if (row.category === 'own' || row.basis === 'picked' || row.bank === 'PayPal') continue;
    const key = `${row.currency}|${cents(row.amount)}`;
    const list = open.get(key) ?? [];
    list.push(row);
    open.set(key, list);
  }
  for (const own of rows) {
    if (own.category !== 'own') continue;
    const candidates = open.get(`${own.currency}|${cents(own.amount)}`) ?? [];
    const other = candidates.find(
      row =>
        Math.sign(row.amount) !== Math.sign(own.amount) &&
        bankOf(row) !== bankOf(own) &&
        Math.abs(Date.parse(row.date) - Date.parse(own.date)) <= TRANSFER_DAYS * 86_400_000,
    );
    if (!other) continue;
    other.category = 'own';
    other.basis = 'kind';
    other.viaPayPal = own.bank === 'PayPal' && other.amount < 0;
    candidates.splice(candidates.indexOf(other), 1);
  }
}

/** A PayPal payment and the bank payment behind it are this many days apart at most. */
const PAYPAL_DAYS = 4;

/**
 * PayPal, synced like a bank, names the shop of each payment, where the bank only says "PayPal". A bank payment to
 * PayPal of the same amount, up to 4 days apart, is the money that paid it: it moves between one's own accounts, and
 * the purchase counts once, at its shop. A payment in another currency matches on the shop's first word instead
 * ("Paypal *veloviewer" and "VeloViewer Ltd"). Money PayPal pays out to the bank is between one's accounts on both
 * sides: a withdrawal (PayPal's sync names it "Unknown", its statement "Retrait initié par l'utilisateur") pairs with
 * the bank's money in of as much first, so money received on PayPal the same day never takes its place. A card can
 * also name the shop instead of PayPal ("Alipay" for an AliExpress order paid with PayPal): a card payment of the
 * same amount, on the same day or the next, at a shop whose name starts with the same three letters, is that money
 * too. A category picked for the bank payment itself stays.
 */
function linkPayPal(rows: Row[]) {
  const paypal = rows.filter(row => row.bank === 'PayPal');
  if (!paypal.length) return;
  const open = rows.filter(row => row.bank !== 'PayPal' && /paypal/i.test(row.description) && !row.ownCategory);
  const linked = new Set<Row>();
  const firstWord = (row: Row) => row.storeKey.split(' ')[0];
  // The bank's lines that may fit a PayPal payment: of the same amount, or naming the same shop. Each pairs once.
  const place = new Map(open.map((row, index) => [row, index]));
  const byAmount = groupBy(open, row => cents(row.amount));
  const byWord = groupBy(open, firstWord);
  const paired = new Set<Row>();
  const near = (row: Row, payment: Row) =>
    Math.abs(Date.parse(row.date) - Date.parse(payment.date)) <= PAYPAL_DAYS * 86_400_000;
  const isWithdrawal = (payment: Row) =>
    payment.amount < 0 && (payment.kind === 'topup' || /^unknown$|retrait|withdraw/i.test(payment.description));
  const withdrawals = paypal.filter(isWithdrawal);
  // The bank sync names the money a card puts in for a purchase after the shop, like the purchase itself: that money
  // in pairs with the card's debit before the purchase can, or it would read as a refund of the purchase.
  const purchase = (row: Row) => [row.storeKey, row.currency, row.date, cents(row.amount)].join('\u0000');
  const purchases = new Set(paypal.filter(other => other.amount < 0).map(purchase));
  const isFunding = (row: Row) => row.amount > 0 && purchases.has(purchase(row));
  const fundings = paypal.filter(isFunding);
  const others = paypal.filter(row => !isWithdrawal(row) && !isFunding(row));
  for (const payment of [...withdrawals, ...fundings, ...others]) {
    const gap = (row: Row) => Math.abs(Date.parse(row.date) - Date.parse(payment.date));
    const word = firstWord(payment);
    const fits = new Set([
      ...(byAmount.get(cents(payment.amount)) ?? []),
      ...(word.length >= 4 ? (byWord.get(word) ?? []) : []),
    ]);
    // The closest in time of the bank's lines that fit.
    const twin = [...fits]
      .filter(row => !paired.has(row))
      .sort((first, second) => (place.get(first) ?? 0) - (place.get(second) ?? 0))
      .filter(row => {
        if (!near(row, payment)) return false;
        if (isWithdrawal(payment)) {
          return row.amount > 0 && row.currency === payment.currency && cents(row.amount) === cents(payment.amount);
        }
        if (row.currency === payment.currency) return cents(row.amount) === cents(payment.amount);
        return (
          row.amount < 0 && payment.amount < 0 && firstWord(row).length >= 4 && firstWord(row) === firstWord(payment)
        );
      })
      .sort((first, second) => gap(first) - gap(second))[0];
    // Money in that funds a purchase is never a refund, unless PayPal calls it one: a move between one's accounts,
    // even with a category picked for it (ticked with the purchase when sorting, say).
    const funds = isFunding(payment) && payment.kind !== 'refund';
    const keepsPick = payment.ownCategory && !funds;
    const toOwn = () => {
      payment.category = 'own';
      payment.basis = 'kind';
      payment.ownCategory = false;
    };
    // With no debit to pair (another card, the PayPal balance), it is a move all the same.
    if (!twin && funds) {
      toOwn();
      linked.add(payment);
    }
    if (!twin) continue;
    twin.category = 'own';
    twin.basis = 'kind';
    twin.viaPayPal = twin.amount < 0;
    if (Math.sign(twin.amount) !== Math.sign(payment.amount) && !keepsPick) toOwn();
    paired.add(twin);
    linked.add(payment);
  }
  // Then the card payments naming the shop, for the PayPal purchases left.
  const start = (row: Row) => row.storeKey.replace(/[^a-z]/g, '').slice(0, 3);
  const charges = rows.filter(
    row =>
      row.bank !== 'PayPal' &&
      row.amount < 0 &&
      !row.ownCategory &&
      row.category !== 'own' &&
      !/paypal/i.test(row.description),
  );
  const chargesByAmount = groupBy(charges, row => cents(row.amount));
  for (const payment of paypal) {
    if (linked.has(payment) || payment.amount >= 0 || isWithdrawal(payment) || start(payment).length < 3) continue;
    const twin = chargesByAmount
      .get(cents(payment.amount))
      ?.find(
        row =>
          !paired.has(row) &&
          row.currency === payment.currency &&
          cents(row.amount) === cents(payment.amount) &&
          Math.abs(Date.parse(row.date) - Date.parse(payment.date)) <= 86_400_000 &&
          start(row) === start(payment),
      );
    if (!twin) continue;
    twin.category = 'own';
    twin.basis = 'kind';
    twin.viaPayPal = true;
    paired.add(twin);
  }
}

/** The payment a money in gives back, as the money in names it: by its first label, else its store. */
const paidPayment = (payment: Row, byHand: boolean) => ({
  id: payment.id,
  date: payment.date,
  store: payment.store,
  name: payment.labels[0] ?? payment.store,
  byHand,
});

/**
 * Refunds: money back from a store. The bank says it is one, or a category that counts as spending was picked for
 * it; money in of exactly what a card payment at the same store cost counts too. Money in by transfer filed under a
 * spending category (a refund sent by transfer, or something sold on) gives back only a payment of that category,
 * and with labels on both, one they share: pedals sold are no refund of a racket bought at the same marketplace.
 * Otherwise it lowers that category's spending in its own week and month, and is no refund when filed by hand for
 * that payment (a sale). Oldest first, each refund is matched with the payment it gives back: the latest one at that
 * store and bank in the 180 days before, with that much not given back yet, the same amount first. That payment then
 * costs what is left, in its own week and month. Money in that paid for a sale Colisée knows (`sold`, by id) is never
 * a refund: a keyboard sold at the marketplace another one was bought at gives nothing back.
 */
/**
 * Money in linked by hand to the payment it pays back (a friend's share of a flat paid with one's card, something
 * sold on later): that payment then costs what is left, in its own week and month, as with a refund, and the money in
 * takes its category. Money in beyond what was left (a friend rounding up, something sold for more than it cost)
 * lowers the spending of its own week and month instead, as a refund matched with no payment does. A link to a
 * payment that is gone, or paid back in full already, is left aside.
 */
function linkPaybacks(rows: Row[], paybacks: Paybacks) {
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const [id, paymentId] of Object.entries(paybacks)) {
    const credit = byId.get(id);
    const payment = byId.get(paymentId);
    if (!credit || !payment || credit.amount <= 0 || payment.amount >= 0) continue;
    const left = -payment.amount - payment.refunded;
    if (left < 0.005) continue;
    payment.refunded += Math.min(credit.amount, left);
    // Rounding up by less than €1 (€18 for €17.99) is nothing.
    credit.beyond = credit.amount - left >= 1 ? credit.amount - left : 0;
    credit.refund = true;
    credit.refundOf = paidPayment(payment, true);
    if (!credit.ownCategory) {
      credit.category = payment.category;
      credit.basis = 'picked';
    }
  }
}

/**
 * A refund the bank names after the card holder shows at the shop of the payment it gives back ("Amazon", not "Other
 * account" through the holder's own name merged into it): its own name stays for merging and rules.
 */
function takeShop(credit: Row, payment: Row) {
  credit.store = payment.store;
  credit.storeKey = payment.storeKey;
}

/** The bank shows a refund Colisée knows of an order at most this many days after the shop gave it. */
const ORDER_REFUND_DAYS = 10;

/**
 * The refunds Colisée knows of an order (an item sent back from a larger order): money in of that amount, at the bank
 * that paid the order, from the day before the shop gave it to 10 days after, gives back that payment, whatever the
 * bank calls it (Revolut names a card refund after the card holder, as money from oneself). It can be a part of the
 * payment: that payment then costs what is left. Money in linked by hand, or with a category picked for it other than
 * a move between one's accounts, is left to that.
 */
function matchOrderRefunds(rows: Row[], purchases: ShopOrder[], me: string[]) {
  if (purchases.length === 0) return;
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const [id, order] of ordersByPayment(rows, purchases)) {
    const payment = byId.get(id);
    if (!payment || payment.amount >= 0 || payment.currency !== 'EUR') continue;
    for (const refund of order.refunds ?? []) {
      const credit = rows.find(
        row =>
          row.source === 'bank' &&
          row.amount > 0 &&
          !row.refundOf &&
          !(row.ownCategory && row.category !== 'own') &&
          bankOf(row) === bankOf(payment) &&
          row.currency === 'EUR' &&
          cents(row.amount) === refund.cents &&
          row.date >= addDays(refund.date, -1) &&
          row.date <= addDays(refund.date, ORDER_REFUND_DAYS),
      );
      if (!credit || credit.amount - (-payment.amount - payment.refunded) > 0.005) continue;
      payment.refunded += credit.amount;
      credit.refund = true;
      credit.refundOf = paidPayment(payment, false);
      if (namesMe(credit.description, me)) takeShop(credit, payment);
      if (!credit.ownCategory || credit.category === 'own') {
        credit.category = payment.category;
        credit.basis = 'picked';
        credit.ownCategory = false;
      }
    }
  }
}

/** A card refund named after the card holder is matched with a card payment this many days before it at most. */
const HOLDER_REFUND_DAYS = 120;

/**
 * Revolut's bank sync names a card refund after the card holder ("Valentin Jan Dijkstra"), not the shop, so it reads
 * as money from oneself. Such money in (from the bank sync, naming the holder, its category not picked by hand) that
 * gives back to the cent what is left of a card payment of the same bank in the 120 days before is that payment's
 * refund, the latest one; unless as much left another bank within a few days, a move between one's own accounts.
 * Its store filed under moves between one's accounts (merged into "Other account", say) says no more than its name,
 * and it shows at the payment's shop (see takeShop).
 * Only spending gets a refund: never a card payment left out, like a top-up of one's other account.
 */
function matchHolderRefunds(rows: Row[], me: string[]) {
  if (me.length === 0) return;
  const days = (first: string, second: string) => Math.abs(Date.parse(first) - Date.parse(second)) / 86_400_000;
  // The money out of each amount, and each bank's card payments in each currency, oldest first like the rows.
  const outByAmount = groupBy(
    rows.filter(row => row.amount < 0),
    row => cents(row.amount),
  );
  const cards = groupBy(
    rows.filter(row => row.kind === 'card' && row.amount < 0),
    row => `${bankOf(row)}\u0000${row.currency}`,
  );
  for (const credit of rows) {
    if (credit.source !== 'bank' || credit.amount <= 0 || credit.refundOf || credit.ownCategory) continue;
    if ((credit.basis === 'picked' && credit.category !== 'own') || !namesMe(credit.description, me)) continue;
    const moved = outByAmount
      .get(cents(credit.amount))
      ?.some(row => bankOf(row) !== bankOf(credit) && days(row.date, credit.date) <= TRANSFER_DAYS);
    if (moved) continue;
    const since = addDays(credit.date, -HOLDER_REFUND_DAYS);
    // The bank's card payments of the 120 days before.
    const list = cards.get(`${bankOf(credit)}\u0000${credit.currency}`) ?? [];
    let first = 0;
    let last = list.length;
    while (first < last) {
      const middle = (first + last) >> 1;
      if (list[middle].date < since) first = middle + 1;
      else last = middle;
    }
    let end = first;
    while (end < list.length && list[end].date <= credit.date) end++;
    const payment = list
      .slice(first, end)
      .filter(
        row =>
          row.kind === 'card' &&
          row.amount < 0 &&
          !LEFT_OUT.includes(row.category) &&
          bankOf(row) === bankOf(credit) &&
          row.currency === credit.currency &&
          row.date <= credit.date &&
          row.date >= since &&
          Math.abs(-row.amount - row.refunded - credit.amount) < 0.005,
      )
      .sort((first, second) => (first.date < second.date ? 1 : -1))[0];
    if (!payment) continue;
    payment.refunded += credit.amount;
    credit.refund = true;
    credit.refundOf = paidPayment(payment, false);
    credit.category = payment.category;
    credit.basis = 'kind';
    takeShop(credit, payment);
  }
}

function matchRefunds(rows: Row[], categories: Categories, sold: Set<string>) {
  const spends = (row: Row) => Boolean(categories.byKey[row.category]?.spending) && !LEFT_OUT.includes(row.category);
  const payments = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.amount >= 0 || row.pending || !spends(row)) continue;
    const key = `${bankOf(row)}|${row.currency}|${row.storeKey}`;
    const list = payments.get(key) ?? [];
    list.push(row);
    payments.set(key, list);
  }
  for (const list of payments.values()) list.sort((first, second) => (first.date < second.date ? -1 : 1));
  const credits = rows
    .filter(row => row.amount > 0 && !LEFT_OUT.includes(row.category))
    .sort((first, second) => (first.date < second.date ? -1 : 1));
  for (const credit of credits) {
    // Linked by hand already (see linkPaybacks).
    if (credit.refundOf) continue;
    if (credit.kind === 'income' && sold.has(credit.id)) continue;
    const sure = credit.kind === 'refund' || spends(credit);
    if (!sure && credit.kind !== 'income') continue;
    const since = addDays(credit.date, -REFUND_DAYS);
    const left = (row: Row) => -row.amount - row.refunded;
    const named = (row: Row) => row.labels.map(label => label.toLowerCase());
    const related = (row: Row) =>
      credit.kind !== 'income' ||
      !sure ||
      (row.category === credit.category &&
        (credit.labels.length === 0 ||
          row.labels.length === 0 ||
          named(row).some(label => named(credit).includes(label))));
    const open = (payments.get(`${bankOf(credit)}|${credit.currency}|${credit.storeKey}`) ?? []).filter(
      row =>
        row.date <= credit.date &&
        row.date >= since &&
        left(row) >= credit.amount - 0.005 &&
        related(row) &&
        // Money in that the bank does not call a refund only matches a card payment: a person paying back is no store.
        (sure || row.kind === 'card'),
    );
    const exact = open.filter(row => Math.abs(left(row) - credit.amount) < 0.005).at(-1);
    const payment = exact ?? (sure ? open.at(-1) : undefined);
    if (!payment) {
      // Money in by transfer filed by hand that gives back no payment is something sold, or someone paying: no
      // refund. A health refund, known by its words, stays one.
      credit.refund = sure && !(credit.kind === 'income' && credit.ownCategory);
      continue;
    }
    payment.refunded += credit.amount;
    credit.refund = true;
    credit.refundOf = paidPayment(payment, false);
    if (!credit.ownCategory) {
      credit.category = payment.category;
      credit.basis = payment.basis === 'picked' ? 'picked' : 'kind';
    }
  }
}

/**
 * The store one ends in once the merges are followed. A merged store takes the name of the one it is part of (a few
 * steps at most: A into B into C). A store renamed keeps its key when only the capitals change ("Edf" to "EDF").
 * Stores merged into each other in a loop all end in the same one, the first by key.
 */
function mergedStore(merges: Merges, ownStore: string, partKey: string) {
  let store = ownStore;
  let key = storeKey(ownStore);
  const path = [{key, name: ownStore}];
  for (let step = 0; step < 10 && merges[step === 0 ? partKey : key]; step += 1) {
    const name = merges[step === 0 ? partKey : key];
    const next = storeKey(name);
    if (next === key) return {store: name, key};
    const loop = path.findIndex(item => item.key === next);
    if (loop >= 0) {
      const end = path.slice(loop).reduce((first, item) => (item.key < first.key ? item : first));
      return {store: end.name, key: end.key};
    }
    path.push({key: next, name});
    store = name;
    key = next;
  }
  return {store, key};
}

/**
 * The name of a move to or from one's account at another bank: "From Crédit Coopératif", or the one already given to
 * such moves by hand when it names that bank, maybe cut short ("From Crédit coop").
 */
function moveName(way: 'From' | 'To', bank: string, merges: Merges) {
  const name = `${way} ${bankName(bank)}`;
  const start = `${way} `.toLowerCase();
  const given = Object.values(merges).find(into => {
    const said = storeKey(into);
    return said.length >= start.length + 4 && said.startsWith(start) && storeKey(name).startsWith(said);
  });
  return given ?? name;
}

/**
 * A bank names a transfer between one's own accounts after their holder, whichever account it came from: the same text
 * for money from a joint account and from one's own at another bank, so a name given by hand to that text is wrong for
 * one of them. When both sides are here (the same amount the other way at another bank, a few days apart, both naming
 * the holder), each is named after the other's bank. A move whose other side is missing keeps its name.
 */
function nameOwnMoves(rows: Row[], merges: Merges, me: string[]) {
  if (me.length === 0) return;
  const moves = rows.filter(
    row =>
      row.category === 'own' &&
      !row.refundOf &&
      row.bank !== 'PayPal' &&
      (namesMe(row.description, me) || PEA_PAYMENT.test(row.description)),
  );
  const arrivals = groupBy(
    moves.filter(row => row.amount > 0),
    row => `${row.currency}|${cents(row.amount)}`,
  );
  const named = new Set<Row>();
  const rename = (row: Row, way: 'From' | 'To', bank: string) => {
    named.add(row);
    row.ownStore = moveName(way, bank, merges);
    row.ownStoreKey = storeKey(row.ownStore);
    row.partKey = row.ownStoreKey;
    row.partName = row.ownStore;
    const {store, key} = mergedStore(merges, row.ownStore, row.partKey);
    row.store = store;
    row.storeKey = key;
  };
  for (const sent of moves) {
    if (sent.amount >= 0) continue;
    const gap = (row: Row) => Math.abs(Date.parse(row.date) - Date.parse(sent.date));
    const [received] = (arrivals.get(`${sent.currency}|${cents(sent.amount)}`) ?? [])
      .filter(row => !named.has(row) && bankOf(row) !== bankOf(sent) && gap(row) <= TRANSFER_DAYS * 86_400_000)
      .sort((first, second) => gap(first) - gap(second));
    if (!received) continue;
    const from = bankOf(sent);
    rename(sent, 'To', bankOf(received));
    rename(received, 'From', from);
  }
}

export function toRows(
  transactions: Transaction[],
  {
    rules,
    earlierRules = {},
    categories,
    merges,
    labels,
    paymentCategories,
    paybacks = {},
    me = [],
    orders = [],
  }: Sorting,
): Row[] {
  const rows: Row[] = transactions.map(transaction => {
    const ownStore = storeName(transaction.description);
    const ownStoreKey = storeKey(ownStore);
    const bank = transaction.bank ?? 'Revolut';
    // A merge of this bank's payments only comes before the store's own.
    const bankOnly = bankMergeKey(ownStoreKey, bank);
    const partKey = merges[bankOnly] ? bankOnly : ownStoreKey;
    const {store, key} = mergedStore(merges, ownStore, partKey);
    // A category picked for this payment wins over its store's, the one the store had on its day.
    const own = paymentCategories[transaction.id];
    const ownCategory = Boolean(own && categories.byKey[own]);
    const madeAt = revolutMoment(transaction);
    const day = madeAt ? localDay(madeAt) : paidOn(transaction);
    const earlier = earlierRules[key]?.find(item => day < item.until);
    const {category, basis} = ownCategory
      ? {category: own, basis: 'picked' as const}
      : categoryOf(transaction, earlier ? (earlier.category ?? undefined) : rules[key], categories, me);
    return {
      ...transaction,
      date: day,
      time: madeAt ? localTime(madeAt) : transaction.time,
      store,
      storeKey: key,
      ownStore,
      ownStoreKey,
      partKey,
      partName: partKey === ownStoreKey ? ownStore : `${ownStore} (${bank})`,
      category,
      basis,
      guessed: guessCategory(transaction, me),
      // Set below, once own transfers and refunds are known.
      counts: false,
      spend: 0,
      leftOut: false,
      refund: false,
      refundOf: null,
      refunded: 0,
      beyond: 0,
      viaPayPal: false,
      labels: labels[transaction.id] ?? [],
      ownCategory,
    };
  });
  // The pairings below take the first match they meet: the same order every time, whatever order the payments came in.
  rows.sort(chronological);
  followPicks(rows);
  linkOwnTransfers(rows);
  linkPayPal(rows);
  linkPaybacks(rows, paybacks);
  matchOrderRefunds(
    rows,
    orders.filter(order => order.side === 'purchase' && order.refunds),
    me,
  );
  matchHolderRefunds(rows, me);
  nameOwnMoves(rows, merges, me);
  const sales = orders.filter(order => order.side === 'sale' && !order.cancelled);
  matchRefunds(rows, categories, new Set(ordersByPayment(rows, sales).keys()));
  for (const row of rows) {
    row.leftOut = LEFT_OUT.includes(row.category);
    row.counts = !row.leftOut && categories.byKey[row.category].spending;
    // "0 -" keeps a payback with nothing beyond at 0, not -0.
    row.spend = !row.counts ? 0 : row.refundOf ? 0 - row.beyond : -row.amount - row.refunded;
  }
  // Newest first, each day's too: a payment the last fetch brought in lands at the top of its day.
  return rows.sort((first, second) => chronological(second, first));
}

/**
 * What some payments (a store's, a category's) cost each month, from their first month to their last, months with
 * nothing included: the last `count` months of it.
 */
export function spendByMonth(rows: Row[], count = 24) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.spend !== 0) totals.set(row.date.slice(0, 7), (totals.get(row.date.slice(0, 7)) ?? 0) + row.spend);
  }
  if (totals.size === 0) return [];
  const sorted = [...totals.keys()].sort();
  let month = sorted[0];
  const last = sorted[sorted.length - 1];
  const list: {month: string; total: number}[] = [];
  while (month <= last) {
    list.push({month, total: totals.get(month) ?? 0});
    month = shiftPeriod(month, 'month', 1);
  }
  return list.slice(-count);
}

/** Rows from one day to another, both counted. Rows are sorted newest first. */
export function rowsBetween(rows: Row[], from: string, to: string) {
  return rows.filter(row => row.date >= from && row.date <= to);
}

/** The categories most payments went to (spending, Other left out), most first: a category picker offers them first. */
export function topCategories(rows: Row[], count: number): CategoryKey[] {
  const counts = new Map<CategoryKey, number>();
  for (const row of rows) {
    if (row.spend > 0 && row.category !== 'other') counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
  }
  return [...counts]
    .sort((first, second) => second[1] - first[1])
    .slice(0, count)
    .map(([key]) => key);
}

/** The amount that fills a payment's ring all the way round. */
const FULL_RING = 200;

/**
 * How far round a payment's ring goes, from 0 to 1: its amount against 200, as a square root, so a coffee still shows
 * and a big shop does not flatten the rest.
 */
export const ringShare = (amount: number) => Math.min(1, Math.sqrt(Math.abs(amount) / FULL_RING));

/** A payment whose category Tillroll guessed with little to go on (see UNSURE), money out only: one to check. */
export const isUnsure = (row: Row) => row.amount < 0 && UNSURE.includes(row.basis);

/**
 * Whether a payment list shows a payment: spending always, the rest on request. Transfers and money in (pay, a friend
 * paying back, a transfer to someone) and the moves between one's own accounts each have their own switch.
 */
export const isListed = (row: Row, {moneyIn, own}: {moneyIn: boolean; own: boolean}) =>
  row.counts || (isOwnMove(row) ? own : moneyIn);

/** A move between one's own accounts: to or from savings (Savings) or any other (My accounts). */
export const isOwnMove = (row: Pick<Row, 'category'>) => row.category === 'own' || row.category === 'savings';

/** Money that came in (pay, a refund, a friend paying back), not from another account of one's own nor ignored. */
export const isIncoming = (row: Row) => row.amount > 0 && !row.leftOut;

/**
 * Something sold (or someone paying) put in a spending category: it lowers what the category cost instead of counting
 * as money in. No refund of a payment, nor a payback linked by hand.
 */
export const isSale = (row: Row) => isIncoming(row) && row.counts && !row.refund && !row.refundOf;

/**
 * What each day's payments add up to, negative for money out: the payments that count as spending, and the money given
 * back for them on the day it came, so a refund cancels its payment. Moves between one's accounts, money in and ignored
 * payments are not in it, and a day that comes to nothing has no total.
 */
export function totalsByDay(rows: Row[]) {
  const totals = new Map<string, number>();
  for (const row of rows) if (row.counts) totals.set(row.date, (totals.get(row.date) ?? 0) + row.amount);
  for (const [day, total] of totals) if (Math.abs(total) < 0.005) totals.delete(day);
  return totals;
}

/** A store whose category is a weak guess, waiting to be sorted by hand. */
export interface StoreToSort {
  key: string;
  name: string;
  currency: string;
  payments: number;
  /** Money out at that store, all time. */
  total: number;
  lastDate: string;
  /** A few of the bank's own texts, to recognise the store. */
  examples: string[];
  category: CategoryKey;
  basis: Basis;
}

/**
 * The stores with no category picked by hand whose guess is unsure (no clue, the broad retail merchant code, a
 * transfer to someone), money out only, biggest first: sorting those first changes the totals most. With
 * `everyGuess`, every store still on a guessed category, sure or not.
 */
export function storesToSort(rows: Row[], everyGuess = false): StoreToSort[] {
  const stores = new Map<string, StoreToSort & {votes: Map<CategoryKey, number>}>();
  for (const row of rows) {
    if (row.basis === 'picked' || row.amount >= 0) continue;
    const store = stores.get(row.storeKey) ?? {
      key: row.storeKey,
      name: row.store,
      currency: row.currency,
      payments: 0,
      total: 0,
      lastDate: row.date,
      examples: [] as string[],
      category: row.category,
      basis: row.basis,
      votes: new Map(),
    };
    store.payments += 1;
    store.total -= row.amount;
    if (row.date > store.lastDate) store.lastDate = row.date;
    if (store.examples.length < 3 && !store.examples.includes(row.description)) store.examples.push(row.description);
    const votes = (store.votes.get(row.category) ?? 0) + 1;
    store.votes.set(row.category, votes);
    // The store's category is the one most of its payments get, with what that guess comes from.
    if (votes > (store.votes.get(store.category) ?? 0) || store.category === row.category) {
      store.category = row.category;
      store.basis = row.basis;
    }
    stores.set(row.storeKey, store);
  }
  return [...stores.values()]
    .filter(store => everyGuess || UNSURE.includes(store.basis))
    .map(({votes: _votes, ...store}) => store)
    .sort((first, second) => second.total - first.total);
}
