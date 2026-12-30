import type {Row} from '../rows';
import {cents, groupBy} from './shared';

/*
 * PayPal and the bank behind it: each purchase counts once.
 */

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
export function linkPayPal(rows: Row[]) {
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
