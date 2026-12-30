import {addDays, localDay, localTime} from './periods';
import type {Row} from './rows';
import type {Transaction} from './types';

/*
 * When a payment was made: its day and time, from what each bank gives.
 */

/**
 * The day a card payment was made. A deferred debit card is booked at the start of the next month, with the day of
 * the payment in the text: "CB CAFE POP FACT 270826" was paid on 27 Aug 2026. Boursorama books a card payment a day
 * or two late and writes its day first: "CARTE 27/08/26 CAFE POP CB*1234".
 */
export function paidOn({date, description}: Transaction) {
  const fact =
    /\bFACT (\d{2})(\d{2})(\d{2})\b/.exec(description) ??
    /^(?:carte|avoir|retrait dab) (\d{2})\/(\d{2})\/(\d{2})\b/i.exec(description);
  if (!fact) return date;
  const day = `20${fact[3]}-${fact[2]}-${fact[1]}`;
  return !Number.isNaN(Date.parse(day)) && day <= date && day >= addDays(date, -62) ? day : date;
}

/**
 * When a synced Revolut payment was made, from its id (the first part of its UUID counts the seconds since 1970). Its
 * day and time in the browser's time zone come from there: Revolut dates payments in UTC, so one paid just after
 * midnight in Paris would otherwise sit under the day before.
 */
export function revolutMoment(transaction: Transaction) {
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
export const chronological = (first: Row, second: Row) => {
  const firstMoment = momentOf(first);
  const secondMoment = momentOf(second);
  if (firstMoment !== secondMoment) return firstMoment < secondMoment ? -1 : 1;
  return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
};
