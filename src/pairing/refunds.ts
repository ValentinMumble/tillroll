import {type Categories, LEFT_OUT, namesMe} from '../categories';
import {ordersByPayment} from '../orders';
import {addDays} from '../periods';
import {bankOf} from '../rowPicks';
import type {Row} from '../rows';
import type {Paybacks, ShopOrder} from '../types';
import {cents, groupBy, TRANSFER_DAYS} from './shared';

/*
 * Money that comes back: each refund and payback with the payment it gives back.
 */

/** The payment a money in gives back, as the money in names it: by its first label, else its store. */
const paidPayment = (payment: Row, byHand: boolean) => ({
  id: payment.id,
  date: payment.date,
  store: payment.store,
  name: payment.labels[0] ?? payment.store,
  byHand,
});

/**
 * Money in linked by hand to the payment it pays back (a friend's share of a flat paid with one's card, something
 * sold on later): that payment then costs what is left, in its own week and month, as with a refund, and the money in
 * takes its category. Money in beyond what was left (a friend rounding up, something sold for more than it cost)
 * lowers the spending of its own week and month instead, as a refund matched with no payment does. A link to a
 * payment that is gone, or paid back in full already, is left aside.
 */
export function linkPaybacks(rows: Row[], paybacks: Paybacks) {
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
export function matchOrderRefunds(rows: Row[], purchases: ShopOrder[], me: string[]) {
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
 * Revolut's bank sync names a card refund after the card holder ("Jean Marc Dupont"), not the shop, so it reads
 * as money from oneself. Such money in (from the bank sync, naming the holder, its category not picked by hand) that
 * gives back to the cent what is left of a card payment of the same bank in the 120 days before is that payment's
 * refund, the latest one; unless as much left another bank within a few days, a move between one's own accounts.
 * Its store filed under moves between one's accounts (merged into "Other account", say) says no more than its name,
 * and it shows at the payment's shop (see takeShop).
 * Only spending gets a refund: never a card payment left out, like a top-up of one's other account.
 */
export function matchHolderRefunds(rows: Row[], me: string[]) {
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

/** A refund is matched with a payment made at most this many days before it. */
const REFUND_DAYS = 180;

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
export function matchRefunds(rows: Row[], categories: Categories, sold: Set<string>) {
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
