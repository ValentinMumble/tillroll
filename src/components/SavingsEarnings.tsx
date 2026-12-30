import type {CSSProperties, ReactNode} from 'react';
import {interestOf} from '../accountRules';
import type {Earned, Earnings} from '../earnings';
import {money} from '../format';
import {dayLabel} from '../periods';
import type {SavingsAccount} from '../savings';
import {Info} from './Info';
import {Name} from './Name';

/** An open account with what it earned; null when its values do not tell. */
export interface EarningAccount {
  account: SavingsAccount;
  earnings: Earnings | null;
}

const rateWords = (rate: number) => `${rate <= -0.05 ? '−' : ''}${Math.abs(rate).toFixed(1)}%`;

const signed = (amount: number, currency: string) => `${amount <= -0.5 ? '−' : ''}${money(Math.abs(amount), currency)}`;

const LIVRET_A = <Name>Livret A</Name>;

/** How far from a Livret A, in words: "€310 more than a Livret A", green, or less, orange. */
function Compared({difference, currency}: {difference: number; currency: string}) {
  if (Math.abs(difference) < 0.5) return <span className="muted">the same as a {LIVRET_A}</span>;
  const isMore = difference > 0;
  return (
    <span className={isMore ? 'is-up-good' : 'is-down-bad'}>
      {money(Math.abs(difference), currency)} {isMore ? 'more' : 'less'} than a {LIVRET_A}
    </span>
  );
}

/** One of the two rates of an account: its name, a bar as long as the rate (none for a loss), the rate. */
const RateBar = ({label, earned, largest}: {label: ReactNode; earned: Earned; largest: number}) => (
  <div className="earning-rate">
    <span className="earning-label">{label}</span>
    <span className="earning-track" aria-hidden="true">
      <span style={{'--part': Math.max(0, earned.rate ?? 0) / largest} as CSSProperties} />
    </span>
    <span className={(earned.rate ?? 0) <= -0.05 ? 'is-down-bad' : undefined}>{rateWords(earned.rate ?? 0)}</span>
  </div>
);

/** What an account without enough values says instead: its set rate when it has one, and what is missing. */
function missingWords(account: SavingsAccount) {
  const rate = interestOf(account, 0)?.rate;
  return `${rate ? `its set rate is ${rate}% a year; ` : ''}type an older value too to see what it earned`;
}

/**
 * What the savings really earn, folded under the meters: its line says how far they are from a Livret A in all; opened,
 * each account has its yearly rate and a Livret A's on the same money, as two bars on one scale for all, and both in
 * euros. Nothing when no account has the values to tell.
 */
export function SavingsEarnings({accounts, currency}: {accounts: EarningAccount[]; currency: string}) {
  const known = accounts.flatMap(({earnings}) => earnings ?? []);
  if (known.length === 0) return null;
  const difference = known.reduce((sum, {own, livretA}) => sum + own.amount - livretA.amount, 0);
  const largest = Math.max(0.1, ...known.flatMap(({own, livretA}) => [own.rate ?? 0, livretA.rate ?? 0]));
  return (
    <details className="fold">
      <summary>
        <span>
          What your savings earn: <Compared difference={difference} currency={currency} />
        </span>
      </summary>
      <div className="earnings">
        <ul>
          {accounts.map(({account, earnings}) => (
            <li key={account.key}>
              <h4>
                <Name>{account.name}</Name>
              </h4>
              {earnings ? (
                <>
                  {earnings.own.rate !== null && earnings.livretA.rate !== null ? (
                    <div className="earning-rates">
                      <RateBar label="a year" earned={earnings.own} largest={largest} />
                      <RateBar label={LIVRET_A} earned={earnings.livretA} largest={largest} />
                    </div>
                  ) : (
                    <p className="muted">too early for a yearly rate</p>
                  )}
                  <p className="muted">
                    {signed(earnings.own.amount, currency)} since {dayLabel(earnings.from, true)}, a {LIVRET_A}{' '}
                    {signed(earnings.livretA.amount, currency)}
                  </p>
                  {known.length > 1 && (
                    <p>
                      <Compared difference={earnings.own.amount - earnings.livretA.amount} currency={currency} />
                    </p>
                  )}
                </>
              ) : (
                <p className="muted">{missingWords(account)}</p>
              )}
            </li>
          ))}
        </ul>
        <p className="hint">
          The same money on the same days in a {LIVRET_A}, at its rate then.{' '}
          <Info label="About what your savings earn">
            Fees taken off, before any tax. A yearly rate needs three months. A livret's interest counts day by day,
            even before it is paid on 31 December, and the {LIVRET_A} here has no ceiling.
          </Info>
        </p>
      </div>
    </details>
  );
}
