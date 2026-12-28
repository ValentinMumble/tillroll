import {bankName} from '../banks';
import {money} from '../format';
import {dayLabel, today} from '../periods';
import {bankBalances, byBank} from '../savings';
import type {Balance} from '../types';
import {BankBadge} from './BankBadge';
import {Name} from './Name';

interface Props {
  /** The bank accounts' balances at their last sync. */
  balances: Balance[];
  currency: string;
  /** What the savings accounts hold now (see savingsNow); null when none has a value. */
  savings: number | null;
  /** The savings view, with the net worth. */
  onSavings: () => void;
}

/**
 * What is in the bank right now, in the receipt beside its total (at its end on a phone): all of it, then each bank's
 * balance (its accounts together, in whole euros, the cents on hover) with the card payments taken off it before their
 * debit. Under a line, as they are not in that total, the savings: what they hold, and the way to them.
 */
export function Balances({balances, savings, currency, onSavings}: Props) {
  const banks = [...bankBalances(balances, currency).values()].sort(byBank);
  if (banks.length === 0) return null;
  const total = banks.reduce((sum, balance) => sum + balance.amount, 0);
  const oldest = banks.map(balance => balance.date).sort()[0];
  return (
    <section className="receipt-balances" aria-labelledby="balances-title">
      <p className="eyebrow" id="balances-title">
        Balances · {oldest >= today() ? 'today' : `on ${dayLabel(oldest)}`}
      </p>
      <p className="balances-total">{money(total, currency, true)}</p>
      <ul className="balance-lines">
        {banks.map(balance => (
          <li key={balance.bank} title={`${bankName(balance.bank)}: ${money(balance.amount, currency, true)}`}>
            <span className="balance-bank">
              <BankBadge bank={balance.bank} />
              <Name>{bankName(balance.bank)}</Name>
            </span>
            {Boolean(balance.toDebit) && (
              <small className="balance-card">−{money(balance.toDebit ?? 0, currency)} on card</small>
            )}
            <span className={`balance-amount${balance.amount < 0 ? ' is-negative' : ''}`}>
              {money(balance.amount, currency)}
            </span>
          </li>
        ))}
      </ul>
      {savings === null ? (
        <button type="button" className="link-button balances-savings" onClick={onSavings}>
          Savings →
        </button>
      ) : (
        <button
          type="button"
          className="balances-savings is-valued"
          title={`Savings: ${money(savings, currency, true)}`}
          onClick={onSavings}
        >
          <span className="link-button">Savings →</span>
          <span className="balance-amount">{money(savings, currency)}</span>
        </button>
      )}
    </section>
  );
}
