import {roomLeft} from '../accountRules';
import {bankName} from '../banks';
import {money} from '../format';
import {dayLabel, today} from '../periods';
import {bankBalances, byBank} from '../savings';
import type {Balance} from '../types';
import {bankOf, type SavingsNow} from '../worth';
import {BankBadge} from './BankBadge';
import {Name} from './Name';

interface Props {
  /** The bank accounts' balances at their last sync. */
  balances: Balance[];
  currency: string;
  /** The savings accounts and what they hold now; null with no bank balance to show them with. */
  savings: SavingsNow | null;
  /** The savings view, with the net worth. */
  onSavings: () => void;
}

/**
 * What is in the bank right now, in the receipt beside its total (at its end on a phone): all of it, then each bank's
 * balance (its accounts together, in whole euros, the cents on hover) with the card payments taken off it before their
 * debit. Under a line, as they are not in that total, the savings the same way:
 * what they hold in all, then each open account with a value. Their name opens the savings view.
 */
export function Balances({balances, savings, currency, onSavings}: Props) {
  const banks = [...bankBalances(balances, currency).values()].sort(byBank);
  if (banks.length === 0) return null;
  const total = banks.reduce((sum, balance) => sum + balance.amount, 0);
  const held = savings?.total;
  const accounts = (savings?.open ?? []).flatMap(({account, figures: {estimate}}) =>
    estimate
      ? [{account, bank: bankOf(account), value: estimate.value, isFull: roomLeft(account, estimate.value)?.isFull}]
      : [],
  );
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
      <div className={`balances-savings${typeof held === 'number' ? ' is-valued' : ''}`}>
        <button type="button" className="link-button" onClick={onSavings}>
          Savings →
        </button>
        {typeof held === 'number' && <p className="balances-total">{money(held, currency, true)}</p>}
        {accounts.length > 0 && (
          <ul className="balance-lines">
            {accounts.map(({account, bank, value, isFull}) => (
              <li key={account.key} title={`${account.name}: ${money(value, currency, true)}`}>
                <span className="balance-bank">
                  {bank ? (
                    <BankBadge bank={bank} />
                  ) : (
                    <span className="bank-badge" aria-hidden="true">
                      &nbsp;
                    </span>
                  )}
                  <Name>{account.name}</Name>
                </span>
                {isFull && <small className="balance-full is-up-good">✓ full</small>}
                <span className="balance-amount">{money(value, currency)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
