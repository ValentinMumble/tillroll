import {UNSURE} from './categories';
import {shiftPeriod} from './periods';
import type {Row} from './rows';
import {plain} from './text';

/*
 * What tells rows apart and picks some of them: by search, by day, to show.
 */

/** The bank a row comes from: older rows have none, they are Revolut's. */
export const bankOf = (row: Row) => row.bank ?? 'Revolut';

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
