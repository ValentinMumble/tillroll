import {bankName, PEA_PAYMENT} from '../banks';
import {namesMe} from '../categories';
import {mergedStore} from '../merges';
import {bankOf} from '../rowPicks';
import type {Row} from '../rows';
import {storeKey} from '../stores';
import type {Merges} from '../types';
import {cents, groupBy, TRANSFER_DAYS} from './shared';

/*
 * Moves between one's own accounts at two banks: the two sides paired, then named after each other's bank.
 */

/**
 * Money between one's own accounts at two banks shows on both. The side that says so (a top-up, one's own name)
 * makes the other one, the same amount the other way at another bank a few days apart, a move between one's
 * accounts too: a card payment to Revolut from the other bank, say. A category picked by hand stays.
 */
export function linkOwnTransfers(rows: Row[]) {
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
export function nameOwnMoves(rows: Row[], merges: Merges, me: string[]) {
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
