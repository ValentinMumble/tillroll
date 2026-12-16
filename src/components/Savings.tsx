import {useState} from 'react';
import {BANK_NAMES, bankName} from '../banks';
import {money, parseAmount} from '../format';
import {periodEnd, periodLabel, shiftPeriod, shortMonth, today} from '../periods';
import type {Row} from '../rows';
import {
  addedAccountKey,
  balanceOn,
  bankBalances,
  byBank,
  dailySpending,
  inOrder,
  type SavingsAccount,
  savingsAccounts,
  valueOn,
} from '../savings';
import {SHARES_ACCOUNT, sharesOf} from '../shares';
import type {Balance, Prices, SavingsRecord, SavingsStatements, SavingsValues, Trades} from '../types';
import {accountFigures, knownValues} from '../worth';
import {AccountPanel, BankPanel} from './AccountPanel';
import {Info} from './Info';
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
  /** The accounts' keys in the order chosen, and its change (see AccountOrder). */
  order: string[];
  onOrder: (order: string[]) => void;
}

/** Its bank: the one the money moved from, or the one its name says for an account added by hand. */
const bankOf = (account: SavingsAccount) =>
  account.bank ?? BANK_NAMES.find(bank => account.name.toLowerCase().includes(bank.toLowerCase())) ?? null;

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
            <span>{account.name}</span>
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
        One no payment shows, like a livret at another bank: its name and its value today. Payments that name it count
        as money paid in.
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
        <input
          className="text-input"
          inputMode="decimal"
          aria-label="Its value today"
          placeholder={`Value today, ${currency}`}
          value={value}
          onChange={event => setValue(event.target.value)}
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
 * was paid in, what it grew; see WorthMeters and AccountPanel). Under them its statements, the net worth month by month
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
  order,
  onOrder,
}: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  // The PEA's trades are in euros: another currency's page has none.
  const tradeList = currency === 'EUR' ? Object.values(trades) : [];
  const accounts = inOrder(savingsAccounts(rows, today().slice(0, 7), values, holders, statements, tradeList), order);
  const sharesAccount = accounts.find(account => account.key === SHARES_ACCOUNT);
  const worked = sharesAccount ? sharesOf(sharesAccount, tradeList, prices) : null;
  const sharesIn = (account: SavingsAccount) => (account.key === SHARES_ACCOUNT ? worked : null);
  // Each bank's first payment in Tillroll (rows come newest first).
  const firstDays = new Map<string, string>();
  for (const row of rows) firstDays.set(row.bank ?? 'Revolut', row.date);
  const historyFrom = (account: SavingsAccount) => (account.bank ? firstDays.get(account.bank) : undefined);
  const known = (account: SavingsAccount) =>
    knownValues(values[account.key]?.values ?? [], statements[account.key], sharesIn(account)?.values);
  // Each account's value now, estimated from its latest value typed. One with no value yet is left out of the total.
  // An account emptied (its value now under €1, its last move money taken out, or with no move a value before it, like
  // a flat once paid out) is closed: it has no meter, and moves to the closed accounts' fold; its past stays in the net
  // worth's months and in what was put aside.
  const open = accounts
    .map(account => ({
      account,
      figures: accountFigures(
        account,
        values[account.key]?.values ?? [],
        statements[account.key],
        historyFrom(account),
        false,
        sharesIn(account)?.values,
      ),
    }))
    .filter(({account, figures: {estimate, sorted}}) => {
      if (!estimate || Math.abs(estimate.value) >= 1) return true;
      // Emptied: its last move took money out, or with no move, it had value before (a flat once paid out).
      const emptied = account.flows[0] ? account.flows[0].amount > 0 : sorted.some(item => item.value >= 1);
      return !emptied;
    });
  // The closed ones, with the day each was emptied: its first value under €1 after its last one above, or its last move.
  const closed = accounts
    .filter(account => !open.some(item => item.account === account))
    .map(account => {
      const list = known(account);
      const lastHeld = list.findLastIndex(item => item.value >= 1);
      const emptiedOn = list[lastHeld + 1]?.date ?? account.flows[0]?.date ?? list.at(-1)?.date ?? today();
      return {account, closedOn: emptiedOn};
    });
  const savedTotal = open.reduce((sum, {figures}) => sum + (figures.estimate?.value ?? 0), 0);
  const isValued = open.some(({figures}) => figures.estimate);
  const isEstimate = open.some(({figures}) => figures.estimate?.isEstimate);

  // The net worth: each bank's balance in this currency (see bankBalances), and the savings.
  const banks = bankBalances(balances, currency);
  const bankTotal = [...banks.values()].reduce((sum, balance) => sum + balance.amount, 0);
  const worth = bankTotal + savedTotal;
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
  // Freedom days: how long what one owns would last at the usual spending, and what this month added to them.
  const perDay = dailySpending(rows, today());
  const freedom = perDay && worth >= perDay ? Math.floor(worth / perDay) : null;
  const freedomGained = freedom !== null && perDay && gained !== null ? Math.round(gained / perDay) : 0;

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
    })),
    ...bankList.map(balance => ({
      key: bankMeter(balance.bank),
      name: bankName(balance.bank),
      bank: balance.bank,
      side: 'bank' as const,
      amount: balance.amount,
      estimated: false,
      grown: null,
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
          No savings found yet: money moved to an assurance vie, a livret or Revolut's savings shows here. An account no
          payment shows can be added below.
        </p>
      )}
      <div className="folds worth-folds">
        {shownAccount && shownStatement && (
          <details className="fold" key={shownAccount.key}>
            <summary>{shownAccount.name}: its statements, fund by fund</summary>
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
        {(banks.size > 0 || isValued) && <span className="view-total">{money(worth, currency)}</span>}
        {isEstimate && <Info>Worked out from the latest value known of each account and the payments since.</Info>}
        {(gained !== null || freedom !== null) && (
          <p className="hint worth-hint">
            {gained !== null && Math.abs(gained) >= 0.5 && (
              <span>
                <span className={gained > 0 ? 'is-up-good' : 'is-down-bad'}>
                  {gained > 0 ? '▲' : '▼'} {money(Math.abs(gained), currency)}
                </span>{' '}
                in {periodLabel(thisMonth, 'month').split(' ')[0]}
              </span>
            )}
            {freedom !== null && perDay && (
              <span>
                {freedom.toLocaleString('en-GB')} days of freedom{' '}
                <Info label="About freedom days">
                  How long all this would last if no money came in: it divided by what a usual day costs,{' '}
                  {money(perDay, currency)} (your spending over the last 12 months). Saving or spending less adds days
                  {freedomGained
                    ? `: this month ${freedomGained > 0 ? 'added' : 'took'} ${Math.abs(freedomGained).toLocaleString('en-GB')}`
                    : ''}
                  .
                </Info>
              </span>
            )}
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
