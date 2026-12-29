import type {SavingsAccount} from './savings';
import {SHARES_ACCOUNT} from './shares';

/**
 * What the law or the bank sets for a savings account: its ceiling and its interest rate, checked on 29 December 2026.
 * The State can change the LDDS's and the Livret A's rate each 1 February and 1 August (service-public.gouv.fr).
 */

type Named = Pick<SavingsAccount, 'key' | 'name'>;

const isLdds = ({key, name}: Named) => key === 'livret' && name === 'LDDS';
const isLivretA = ({name}: Named) => /^livret a\b/i.test(name);
const isNef = ({name}: Named) => /\bnef\b/i.test(name);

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

/** An account's interest rate and what its value now earns in a year; null when its rate is not known. */
export function interestOf(account: Named, value: number): Interest | null {
  const held = Math.max(0, value);
  if (isLdds(account) || isLivretA(account)) {
    return {rate: 1.7, yearly: held * 0.017, note: 'a year, no tax, rate since 1 aug 2026'};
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
