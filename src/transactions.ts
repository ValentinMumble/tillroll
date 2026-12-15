import type {Transaction} from './types';

/**
 * The owner's statement rows of a bank stop where that bank's synced history starts, per currency, so nothing counts
 * twice. The sync dates a row on the day the bank books it, so a statement's card payment compares by its debit day.
 * Rows with no bank (older ones) are Revolut's.
 */
export function withoutOverlap(transactions: Transaction[]) {
  const keyOf = (item: Transaction) => `${item.bank ?? 'Revolut'}|${item.currency}`;
  const bankStart = new Map<string, string>();
  for (const item of transactions) {
    if (item.source !== 'bank') continue;
    const start = bankStart.get(keyOf(item));
    if (!start || item.date < start) bankStart.set(keyOf(item), item.date);
  }
  return transactions.filter(item => {
    const start = bankStart.get(keyOf(item));
    return item.source !== 'statement' || !start || (item.bookedOn ?? item.date) < start;
  });
}

/** A deferred card's monthly debit, as an account's statement gives it ("Carte ...7497 (débit différé)"). */
const isCardTotal = (item: Transaction) => item.source === 'statement' && / \(débit différé\)$/.test(item.description);

/**
 * A deferred card's monthly debit leaves once the card's own statement lists the payments it paid: the card lines
 * debited in that month add up to it (to the cent). Two cards debited the same month leave together when both cards'
 * lines are in; with one card's lines only, the other card's debit stays.
 */
export function withoutCoveredTotals(transactions: Transaction[]) {
  const debitMonth = (item: Transaction) => {
    if (item.bookedOn) return item.bookedOn.slice(0, 7);
    // A total imported before the debit day was kept sits on the last day of the month before it.
    const next = new Date(`${item.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 7);
  };
  const cardLines = new Map<string, number>();
  for (const item of transactions) {
    if (item.source !== 'statement' || !item.bookedOn || isCardTotal(item)) continue;
    const key = `${item.bank}|${item.currency}|${debitMonth(item)}`;
    cardLines.set(key, (cardLines.get(key) ?? 0) + item.amount);
  }
  const totals = new Map<string, Transaction[]>();
  for (const item of transactions) {
    if (!isCardTotal(item)) continue;
    const key = `${item.bank}|${item.currency}|${debitMonth(item)}`;
    totals.set(key, [...(totals.get(key) ?? []), item]);
  }
  const covered = new Set<string>();
  for (const [key, list] of totals) {
    const lines = cardLines.get(key);
    if (lines === undefined) continue;
    const all = list.reduce((sum, item) => sum + item.amount, 0);
    const paid = Math.abs(lines - all) < 0.01 ? list : list.filter(item => Math.abs(lines - item.amount) < 0.01);
    for (const item of paid) covered.add(item.id);
  }
  return transactions.filter(item => !covered.has(item.id));
}

/** The payments a card makes: the ones a bank may list on the account and on its card. */
const CARD_KINDS = ['card', 'refund', 'atm'];

/**
 * The store's name in a card payment's text: without the day before it ("CARTE 05/12/26"), the town and country a
 * pending one has after it ("CAFE POP\NANTES\ FR"), an amount in a foreign currency or the card ("CB*1234").
 */
const cardText = (item: Transaction) =>
  item.description
    .replace(/\\.*$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^(carte|avoir|retrait dab) \d{2}\/\d{2}\/\d{2,4} /i, '')
    .replace(/ (\d+,\d{2} ?[A-Z]{3}\b.*|CB\*\S*)$/i, '')
    .trim()
    .toLowerCase();

/** One text is the other, or its start: a bank cuts the store's name to fit the card after it. */
function sameCardText(first: Transaction, second: Transaction) {
  if (!CARD_KINDS.includes(first.kind) || !CARD_KINDS.includes(second.kind)) return false;
  const [short, long] = [cardText(first), cardText(second)].sort((one, other) => one.length - other.length);
  return short !== '' && long.startsWith(short);
}

/**
 * The copies of payments two accounts of a bank both send, by id, each with the id of the copy kept. Boursorama lists
 * a card payment on the account and on its card: with the same reference while it is pending ("CAFE POP\NANTES\ FR"),
 * then each with its own once booked ("CARTE 05/12/26 CAFE PO CB*1234" on the account, "CARTE 05/12/26 CAFE POP" on the card), one a few
 * hours after the other. A synced payment's id is its account's hash, then the bank's reference (see toTransaction),
 * so twins are of two accounts, with the same day, amount and currency, and the same reference or text. Each copy
 * goes with one at most: two coffees of a day stay two. The copy kept is a booked one first, then the one seen first,
 * so it stays the same when the other comes in (its labels and category with it).
 */
export function twinsOf(transactions: Transaction[]) {
  const alike = new Map<string, Transaction[]>();
  for (const item of transactions) {
    if (item.source !== 'bank' || item.id.split(':').length < 3) continue;
    const key = `${item.bank}|${item.date}|${item.amount}|${item.currency}`;
    alike.set(key, [...(alike.get(key) ?? []), item]);
  }
  const accountOf = (item: Transaction) => item.id.split(':')[1];
  const referenceOf = (item: Transaction) => item.id.split(':').slice(2).join(':');
  const order = (item: Transaction) => `${item.pending ? 1 : 0}|${item.seenAt ?? ''}|${item.id}`;
  const twins = new Map<string, string>();
  for (const copies of alike.values()) {
    if (copies.length < 2) continue;
    const kept: {item: Transaction; accounts: string[]}[] = [];
    for (const item of copies.sort((first, second) => (order(first) < order(second) ? -1 : 1))) {
      const open = kept.filter(other => !other.accounts.includes(accountOf(item)));
      const twin =
        open.find(other => referenceOf(other.item) === referenceOf(item)) ??
        open.find(other => sameCardText(other.item, item));
      if (twin) {
        twins.set(item.id, twin.item.id);
        twin.accounts.push(accountOf(item));
      } else kept.push({item, accounts: [accountOf(item)]});
    }
  }
  return twins;
}

/** A payment two accounts of a bank both send keeps one copy (see twinsOf). */
export function withoutTwins(transactions: Transaction[]) {
  const twins = twinsOf(transactions);
  return transactions.filter(item => !twins.has(item.id));
}

/**
 * A card check moves no money: a shop making sure the card works when an order is placed or a card added (Amazon,
 * Apple, a hotel) shows as a €0 card payment. It counts for nothing, so it leaves the lists.
 */
export const withoutCardChecks = (transactions: Transaction[]) =>
  transactions.filter(item => Math.abs(item.amount) >= 0.005);
