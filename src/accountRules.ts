import {dayLabel, today} from './periods';
import type {SavingsAccount} from './savings';
import {SHARES_ACCOUNT} from './shares';

/**
 * What the law or the bank sets for a savings account: its ceiling and its interest rate, checked on 29 December 2026.
 * The State can change the LDDS's and the Livret A's rate each 1 February and 1 August (service-public.gouv.fr): a new
 * one goes at the end of LIVRET_A_RATES.
 */

type Named = Pick<SavingsAccount, 'key' | 'name'>;

const isLdds = ({key, name}: Named) => key === 'livret' && name === 'LDDS';
const isLivretA = ({name}: Named) => /^livret a\b/i.test(name);
const isNef = ({name}: Named) => /\bnef\b/i.test(name);

/** The Livret A's yearly rate in percent, from the day each one started; the LDDS always has the same. */
const LIVRET_A_RATES: {from: string; rate: number}[] = [
  {from: '2007-08-01', rate: 3},
  {from: '2008-02-01', rate: 3.5},
  {from: '2008-08-01', rate: 4},
  {from: '2009-02-01', rate: 2.5},
  {from: '2009-05-01', rate: 1.75},
  {from: '2009-08-01', rate: 1.25},
  {from: '2010-08-01', rate: 1.75},
  {from: '2011-02-01', rate: 2},
  {from: '2011-08-01', rate: 2.25},
  {from: '2013-02-01', rate: 1.75},
  {from: '2013-08-01', rate: 1.25},
  {from: '2014-08-01', rate: 1},
  {from: '2015-08-01', rate: 0.75},
  {from: '2020-02-01', rate: 0.5},
  {from: '2022-02-01', rate: 1},
  {from: '2022-08-01', rate: 2},
  {from: '2023-02-01', rate: 3},
  {from: '2025-02-01', rate: 2.4},
  {from: '2025-08-01', rate: 1.7},
  {from: '2026-02-01', rate: 1.5},
  {from: '2026-08-01', rate: 1.7},
];

/** The first day the Livret A's rate is known here, and the days it changed since. */
export const LIVRET_A_DAYS = LIVRET_A_RATES.map(({from}) => from);

/** The Livret A's rate on a day (the oldest known before that), and since when. */
export const livretARate = (date: string) => LIVRET_A_RATES.findLast(({from}) => from <= date) ?? LIVRET_A_RATES[0];

/** The most an LDDS and a Livret A can hold, in euros: a payment over it is refused, only interest can go past it. */
const LDDS_CEILING = 12_000;
const LIVRET_A_CEILING = 22_950;

/** The most that can be paid in a PEA over its life: what it grows does not count, nor does money taken out. */
const PEA_CEILING = 150_000;

/**
 * What can still be paid in an account with a ceiling, from its value now; null for one without: an assurance vie and
 * a bank's own livret (La Nef's) have none. It is full once less than a euro fits.
 */
export function roomLeft(account: Named & Pick<SavingsAccount, 'paidIn'>, value: number) {
  if (account.key === SHARES_ACCOUNT) {
    const room = Math.max(0, PEA_CEILING - account.paidIn);
    return {ceiling: PEA_CEILING, room, isFull: room < 1, onPayments: true};
  }
  if (!isLdds(account) && !isLivretA(account)) return null;
  const ceiling = isLdds(account) ? LDDS_CEILING : LIVRET_A_CEILING;
  const room = Math.max(0, ceiling - value);
  return {ceiling, room, isFull: room < 1, onPayments: false};
}

export interface Interest {
  /** The yearly rate in percent; null when none is set (it follows its funds or its shares). */
  rate: number | null;
  /** What its value now earns in a year at that rate, before any tax. */
  yearly: number;
  /** What to know of it, in short. */
  note: string;
}

/**
 * An account's interest rate and what its value earns in a year, now or on another day (La Nef's only at today's rate);
 * null when its rate is not known.
 */
export function interestOf(account: Named, value: number, date = today()): Interest | null {
  const held = Math.max(0, value);
  if (isLdds(account) || isLivretA(account)) {
    const {rate, from} = livretARate(date);
    return {rate, yearly: (held * rate) / 100, note: `a year, no tax, rate since ${dayLabel(from, true)}`};
  }
  if (isNef(account)) {
    // La Nef pays 0.5% on the first €15,000, 0.1% on the rest.
    const yearly = Math.min(held, 15_000) * 0.005 + Math.max(0, held - 15_000) * 0.001;
    return {rate: 0.5, yearly, note: 'a year, before tax, 0.1% above €15,000'};
  }
  if (account.key === 'assurance-vie') return {rate: null, yearly: 0, note: 'it follows its funds'};
  if (account.key === SHARES_ACCOUNT) return {rate: null, yearly: 0, note: 'it follows its shares'};
  return null;
}
