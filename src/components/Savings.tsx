import {useState} from 'react';
import {roomLeft} from '../accountRules';
import {bankName} from '../banks';
import {earningsOf} from '../earnings';
import {money, parseAmount} from '../format';
import {periodEnd, periodLabel, shiftPeriod, shortMonth, today} from '../periods';
import type {Row} from '../rows';
import {addedAccountKey, balanceOn, bankBalances, byBank, type SavingsAccount, valueOn} from '../savings';
import type {Balance, Prices, SavingsRecord, SavingsStatements, SavingsValues, Trades} from '../types';
import {bankOf, knownValues, savingsNow} from '../worth';
import {AccountPanel, BankPanel} from './AccountPanel';
import {Info} from './Info';
import {MoneyInput} from './MoneyInput';
import {Name} from './Name';
import {SavingsEarnings} from './SavingsEarnings';
import {StatementSection} from './StatementSection';
import {WorthChart, type WorthMonth} from './WorthChart';
import {type WorthMeter, WorthMeters} from './WorthMeters';

interface Props {
  /** The payments of one currency, newest first. */
  rows: Row[];
  currency: string;
  values: SavingsValues;
  /** An assurance vie's statements read from their PDFs, by account. */
  statements: SavingsStatements;
  /** The shares bought and sold in the PEA, and their prices: its value is worked out from them. */
  trades: Trades;
  prices: Prices;
  /** The account holders each bank names, as the bank connections give them. */
  holders: Record<string, string[]>;
  /** The bank accounts' balances at their last sync, for the net worth. */
  balances: Balance[];
  /** An account's values typed by hand, all of them, or an account added by hand. */
  onSave: (account: string, record: SavingsRecord | null) => void;
  /** A value typed taken off (by its day), or with null an account added by hand, with an Undo. */
  onRemove: (account: string, date: string | null) => void;
  /** A trade taken off, by its notice, with an Undo. */
  onRemoveTrade: (notice: string) => void;
  /** Looks up the shares' prices again; none for a visitor, whose shares have no price looked up. */
  onCheckPrices?: () => Promise<void>;
  /** The accounts' keys in the order chosen, and its change (see AccountOrder). */
  order: string[];
  onOrder: (order: string[]) => void;
}

/**
 * The open accounts' order, for their meters and the savings everywhere: a link that opens the list
 * of them, each with ↑ and ↓ to move it, saved at each move.
 */
function AccountOrder({accounts, onOrder}: {accounts: SavingsAccount[]; onOrder: (order: string[]) => void}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => setOpen(true)}>
        Reorder accounts
      </button>
    );
  }
  const keys = accounts.map(account => account.key);
  function move(index: number, step: number) {
    const next = [...keys];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onOrder(next);
  }
  return (
    <div className="account-order">
      <ol>
        {accounts.map((account, index) => (
          <li key={account.key}>
            <span>
              <Name>{account.name}</Name>
            </span>
            <button
              type="button"
              className="order-button"
              aria-label={`Move ${account.name} up`}
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="order-button"
              aria-label={`Move ${account.name} down`}
              disabled={index === accounts.length - 1}
              onClick={() => move(index, 1)}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="link-button" onClick={() => setOpen(false)}>
        Done
      </button>
    </div>
  );
}

/** An account no payment shows, like a livret at another bank: a link that opens its name and its value today. */
function AddAccount({currency, onAdd}: {currency: string; onAdd: (name: string, value: number | null) => void}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => setOpen(true)}>
        Add an account
      </button>
    );
  }
  return (
    <form
      className="savings-add"
      onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim(), parseAmount(value));
        setName('');
        setValue('');
        setOpen(false);
      }}
    >
      <p className="muted">
        One no payment shows, like a livret at another bank: its name and its value today. Transfers that name it, or
        that you label with its name, count as money paid in or taken out.
      </p>
      <div className="savings-form is-account">
        <input
          className="text-input"
          aria-label="Name of the account"
          placeholder="Livret La Nef"
          value={name}
          maxLength={60}
          autoFocus
          onChange={event => setName(event.target.value)}
        />
        <MoneyInput
          aria-label="Its value today"
          placeholder={`Value today, ${currency}`}
          value={value}
          onValue={setValue}
        />
        <button type="submit" className="button" disabled={!name.trim()}>
          Add
        </button>
      </div>
      <button type="button" className="link-button" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </form>
  );
}

/**
 * The net worth: the total, what this month added and the days it would last, then a meter per account, the savings
 * (an assurance vie, a livret, Revolut's savings) and the banks, the one picked beside them (its value over time, what
 * was paid in, what it grew; see WorthMeters and AccountPanel). Under them what the savings earn, its statements, the net worth month by month
 * and the closed accounts, folded, and the links to add an account and to reorder them.
 */
export function Savings({
  rows,
  currency,
  values,
  statements,
  trades,
  prices,
  holders,
  balances,
  onSave,
  onRemove,
  onRemoveTrade,
  onCheckPrices,
  order,
  onOrder,
}: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  // Each account's value now, estimated from its latest value typed. A closed one has no meter, and moves to the closed
  // accounts' fold; its past stays in the net worth's months and in what was put aside.
  const {accounts, open, total, sharesIn, historyFrom} = savingsNow(
    rows,
    currency,
    {values, statements, trades, prices, holders},
    order,
  );
  const known = (account: SavingsAccount) =>
    knownValues(values[account.key]?.values ?? [], statements[account.key], sharesIn(account)?.values);
  // The closed ones, with the day each was emptied: its first value under €1 after its last one above, or its last move.
  const closed = accounts
    .filter(account => !open.some(item => item.account === account))
    .map(account => {
      const list = known(account);
      const lastHeld = list.findLastIndex(item => item.value >= 1);
      const emptiedOn = list[lastHeld + 1]?.date ?? account.flows[0]?.date ?? list.at(-1)?.date ?? today();
      return {account, closedOn: emptiedOn};
    });
  const isEstimate = open.some(({figures}) => figures.estimate?.isEstimate);

  // The net worth: each bank's balance in this currency (see bankBalances), and the savings.
  const banks = bankBalances(balances, currency);
  const bankTotal = [...banks.values()].reduce((sum, balance) => sum + balance.amount, 0);
  const worth = bankTotal + (total ?? 0);
  const bankOn = (date: string) =>
    [...banks.values()].reduce((sum, balance) => sum + balanceOn(balance, rows, date), 0);
  // An account known from its first payment on (see sharesOf) held nothing before it.
  const notOpen = (account: SavingsAccount, date: string) =>
    Boolean(sharesIn(account) && account.first && date < account.first);
  const savingsOn = (date: string) =>
    accounts.reduce(
      (sum, account) => sum + (notOpen(account, date) ? 0 : (valueOn(account, known(account), date) ?? 0)),
      0,
    );
  // At each month's end, from the first payment, over two years at most; this month's is today's.
  const thisMonth = today().slice(0, 7);
  const firstMonth = rows.at(-1)?.date.slice(0, 7) ?? thisMonth;
  const months: string[] = [];
  for (let month = thisMonth; month >= firstMonth && months.length < 24; month = shiftPeriod(month, 'month', -1)) {
    months.unshift(month);
  }
  const monthDay = (month: string) => (month === thisMonth ? today() : periodEnd(month, 'month'));
  const history: WorthMonth[] =
    banks.size > 0
      ? months.map((month, index) => ({
          title: periodLabel(month, 'month'),
          // Every third month, counted back from the last one, so the last label never runs into another.
          label: (months.length - 1 - index) % 3 === 0 ? shortMonth(month) : '',
          bank: bankOn(monthDay(month)),
          savings: savingsOn(monthDay(month)),
        }))
      : [];
  // What this month added: the chart's last two points, the end of last month and today.
  const [lastMonthEnd, now] = history.slice(-2);
  const gained = lastMonthEnd && now ? now.bank + now.savings - lastMonthEnd.bank - lastMonthEnd.savings : null;

  const bankMeter = (bank: string) => `bank:${bank}`;
  const bankList = [...banks.values()].sort(byBank);
  const meters: WorthMeter[] = [
    ...open.map(({account, figures}) => ({
      key: account.key,
      name: account.name,
      bank: bankOf(account),
      side: 'savings' as const,
      amount: figures.estimate?.value ?? null,
      estimated: Boolean(figures.estimate?.isEstimate),
      grown: figures.growth,
      isFull: Boolean(figures.estimate && roomLeft(account, figures.estimate.value)?.isFull),
    })),
    ...bankList.map(balance => ({
      key: bankMeter(balance.bank),
      name: bankName(balance.bank),
      bank: balance.bank,
      side: 'bank' as const,
      amount: balance.amount,
      estimated: false,
      grown: null,
      isFull: false,
    })),
  ];
  // The one picked, the first at first; one taken off leaves its place to the first again.
  const shown = meters.find(meter => meter.key === picked) ?? meters[0];
  const shownAccount = open.find(({account}) => account.key === shown?.key)?.account;
  const shownBank = bankList.find(balance => bankMeter(balance.bank) === shown?.key);
  const shareOf = (amount: number | null | undefined) => (amount && amount >= 1 && worth >= 1 ? amount / worth : null);
  const shownStatement = shownAccount && statements[shownAccount.key];

  const panel = (account: SavingsAccount, closedOn?: string) => (
    <AccountPanel
      key={account.key}
      account={account}
      historyFrom={historyFrom(account)}
      currency={currency}
      values={values[account.key]?.values ?? []}
      statement={statements[account.key]}
      shares={sharesIn(account)}
      trades={sharesIn(account) ? trades : undefined}
      onRemoveTrade={onRemoveTrade}
      onCheckPrices={onCheckPrices}
      share={closedOn ? null : shareOf(shown?.amount)}
      onValues={list =>
        onSave(account.key, account.added ? {name: account.name, values: list} : list.length ? {values: list} : null)
      }
      onRemoveValue={date => onRemove(account.key, date)}
      onRemove={account.added ? () => onRemove(account.key, null) : undefined}
      closedOn={closedOn}
    />
  );

  function addAccount(name: string, value: number | null) {
    const key = addedAccountKey(name, Object.keys(values));
    onSave(key, {name, values: value === null ? [] : [{date: today(), value}]});
    setPicked(key);
  }

  // What opens on request: under the meters on a computer, under the account picked on a phone.
  const more = (
    <div className="worth-more">
      {accounts.length === 0 && (
        <p className="empty">
          No savings found yet: money moved to an assurance vie, a livret or <Name>Revolut</Name>'s savings shows here.
          An account no payment shows can be added below.
        </p>
      )}
      <div className="folds worth-folds">
        {/* The Livret A is in euros, so only their page has it to compare with. */}
        {currency === 'EUR' && (
          <SavingsEarnings
            accounts={open.map(({account, figures}) => ({account, earnings: earningsOf(account, figures)}))}
            currency={currency}
          />
        )}
        {shownAccount && shownStatement && (
          <details className="fold" key={shownAccount.key}>
            <summary>
              <span>
                <Name>{shownAccount.name}</Name>: its statements, fund by fund
              </span>
            </summary>
            <StatementSection statement={shownStatement} currency={currency} />
          </details>
        )}
        {history.length > 1 && (
          <details className="fold">
            <summary>Net worth, month by month</summary>
            <WorthChart months={history} currency={currency} />
          </details>
        )}
        {/* Emptied accounts, folded: out of the total, their past still in the months. */}
        {closed.length > 0 && (
          <details className="fold savings-closed">
            <summary>
              Closed accounts ({closed.length}){' '}
              <Info label="About closed accounts">
                Emptied, so out of the total. Their past values still count in the net worth's months.
              </Info>
            </summary>
            {closed.map(({account, closedOn}) => (
              <div className="closed-account" key={account.key}>
                {panel(account, closedOn)}
                {statements[account.key] && (
                  <StatementSection statement={statements[account.key]} currency={currency} />
                )}
              </div>
            ))}
          </details>
        )}
      </div>
      <div className="worth-actions">
        <AddAccount currency={currency} onAdd={addAccount} />
        {open.length > 1 && <AccountOrder accounts={open.map(({account}) => account)} onOrder={onOrder} />}
      </div>
    </div>
  );

  return (
    <section className="card net-worth">
      <header className="card-head">
        <h2>{banks.size > 0 ? 'Net worth' : 'Savings'}</h2>
        {(banks.size > 0 || total !== null) && <span className="view-total">{money(worth, currency)}</span>}
        {isEstimate && <Info>Worked out from the latest value known of each account and the payments since.</Info>}
        {gained !== null && Math.abs(gained) >= 0.5 && (
          <p className="hint">
            <span className={gained > 0 ? 'is-up-good' : 'is-down-bad'}>
              {gained > 0 ? '▲' : '▼'} {money(Math.abs(gained), currency)}
            </span>{' '}
            in {periodLabel(thisMonth, 'month').split(' ')[0]}
          </p>
        )}
      </header>
      {shown ? (
        <div className="mixer-desk worth-desk">
          <WorthMeters meters={meters} picked={shown.key} onPick={setPicked} currency={currency} />
          <div className="worth-account" id="worth-account" aria-live="polite">
            {shownAccount && panel(shownAccount)}
            {shownBank && (
              <BankPanel
                key={shownBank.bank}
                balance={shownBank}
                history={months.map(month => ({
                  date: monthDay(month),
                  value: balanceOn(shownBank, rows, monthDay(month)),
                }))}
                share={shareOf(shownBank.amount)}
                currency={currency}
              />
            )}
          </div>
          {more}
        </div>
      ) : (
        more
      )}
    </section>
  );
}
