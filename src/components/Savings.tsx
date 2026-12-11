import {useState} from 'react';
import {BANK_NAMES, bankName} from '../banks';
import {money, parseAmount} from '../format';
import {addDays, dayLabel, periodEnd, periodLabel, shiftPeriod, shortMonth, today} from '../periods';
import type {Row} from '../rows';
import {
  addedAccountKey,
  balanceOn,
  bankBalances,
  byBank,
  estimateNow,
  growthBetween,
  type SavingsAccount,
  savingsAccounts,
  valueOn,
} from '../savings';
import type {Balance, SavingsRecord, SavingsStatement, SavingsStatements, SavingsValue, SavingsValues} from '../types';
import {BankBadge} from './BankBadge';
import {LedgerRow} from './Ledger';
import {type WorthMonth, type WorthPart, WorthChart, WorthSplit} from './NetWorth';
import {PutAside} from './PutAside';
import {StatementSection} from './StatementSection';
import {ValueChart} from './ValueChart';

interface Props {
  /** The payments of one currency, newest first. */
  rows: Row[];
  currency: string;
  values: SavingsValues;
  /** An assurance vie's statements read from their PDFs, by account. */
  statements: SavingsStatements;
  /** The account holders each bank names, as the bank connections give them. */
  holders: Record<string, string[]>;
  /** The bank accounts' balances at their last sync, for the net worth. */
  balances: Balance[];
  /** An account's values typed by hand, all of them, or an account added by hand. */
  onSave: (account: string, record: SavingsRecord | null) => void;
  /** A value typed taken off (by its day), or with null an account added by hand, with an Undo. */
  onRemove: (account: string, date: string | null) => void;
  /** How far back the "put aside" chart goes, shared with the overview's charts (see ChartSpan). */
  chartSpan: number;
  onChartSpan: (span: number) => void;
}

/** An account lists this many of its latest values; the rest on request. */
const VALUES_SHOWN = 6;

/** The values typed for an account, oldest first. */
const byDate = (values: SavingsValue[]) => [...values].sort((first, second) => (first.date < second.date ? -1 : 1));

/** An account's values: the ones typed, and its statements' (a value typed on the same day wins), oldest first. */
function knownValues(typed: SavingsValue[], statement?: SavingsStatement) {
  const fromStatements = (statement?.values ?? [])
    .filter(item => item.value > 0 && !typed.some(other => other.date === item.date))
    .map(item => ({date: item.date, value: item.value}));
  return byDate([...typed, ...fromStatements]);
}

/** Its bank: the one the money moved from, or the one its name says for an account added by hand. */
const bankOf = (account: SavingsAccount) =>
  account.bank ?? BANK_NAMES.find(bank => account.name.toLowerCase().includes(bank.toLowerCase())) ?? null;

/**
 * One account: its value now, what it grew beyond what was paid in, what was paid in year by year, its value over
 * time, what its statements tell (an assurance vie's), and the values typed by hand, folded. A closed account says
 * when it closed instead of a value now.
 */
function AccountCard({
  account,
  currency,
  values,
  statement,
  onValues,
  historyFrom,
  onRemoveValue,
  onRemove,
  closedOn,
}: {
  account: SavingsAccount;
  currency: string;
  values: SavingsValue[];
  statement?: SavingsStatement;
  onValues: (values: SavingsValue[]) => void;
  /** The first day of its bank's payments in Tillroll: what was paid in before it is unknown. */
  historyFrom?: string;
  /** A value typed taken off, by its day. */
  onRemoveValue: (date: string) => void;
  /** An account added by hand can be taken off. */
  onRemove?: () => void;
  /** The day a closed account was emptied (see Savings). */
  closedOn?: string;
}) {
  const [date, setDate] = useState(today());
  const [value, setValue] = useState('');
  const [allValues, setAllValues] = useState(false);
  const years = new Map<string, number>();
  for (const month of account.months) {
    years.set(month.month.slice(0, 4), (years.get(month.month.slice(0, 4)) ?? 0) + month.paidIn - month.takenOut);
  }
  // The values typed, and its statements': the chart and the growth use both.
  const typed = byDate(values);
  const sorted = knownValues(typed, statement);
  const latest = sorted[sorted.length - 1];
  // Statements that start at nothing saw the account open: what it grew counts from its first payment.
  const opened = statement?.values.some(item => item.value === 0) && account.first ? account.first : null;
  // Values from before the bank's payments Tillroll has (older statements) draw the chart, but what was paid in
  // between them is unknown: what it grew counts from the first value inside those payments.
  const counted = historyFrom ? sorted.filter(item => item.date >= historyFrom) : sorted;
  const since = opened ? {date: addDays(opened, -1), value: 0} : counted[0];
  // A closed account grew up to its last value, not to the nothing left once emptied.
  const end = closedOn ? sorted.findLast(item => item.value >= 1) : latest;
  const growth =
    end && since && end.date > since.date && (opened || counted.length > 1) ? growthBetween(account, since, end) : null;
  const estimate = latest ? estimateNow(account, latest) : null;
  // Grown from the first payment: what was paid in and what it grew add up to its value, a receipt with its total.
  const sums = Boolean(!closedOn && opened && estimate && growth !== null && account.first);
  const bank = bankOf(account);
  const paidIn =
    account.first &&
    `paid in since ${dayLabel(account.first, true)}` +
      (account.takenOut > 0
        ? ` (${money(account.paidIn, currency)} in, ${money(account.takenOut, currency)} taken out)`
        : '');

  function add() {
    const amount = parseAmount(value);
    if (amount === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    onValues([...typed.filter(item => item.date !== date), {date, value: amount}]);
    setValue('');
  }

  return (
    <section className="card savings-card">
      <header className="card-head">
        <h2>
          {bank && <BankBadge bank={bank} />}
          {account.name}
        </h2>
        {closedOn ? (
          <span className="hint">closed on {dayLabel(closedOn, true)}</span>
        ) : latest && estimate ? (
          <>
            {!sums && <span className="view-total">{money(estimate.value, currency, true)}</span>}
            <span className="hint">
              {estimate.isEstimate
                ? `estimate: ${money(latest.value, currency, true)} on ${dayLabel(latest.date, true)}, ` +
                  (estimate.moved > 0
                    ? `plus ${money(estimate.moved, currency, true)} paid in since`
                    : `less ${money(-estimate.moved, currency, true)} taken out since`)
                : `${sums ? 'value ' : ''}on ${dayLabel(latest.date, true)}`}
            </span>
          </>
        ) : paidIn ? (
          <>
            <span className="view-total">{money(account.paidIn - account.takenOut, currency)}</span>
            <span className="hint">{paidIn}</span>
          </>
        ) : (
          <span className="hint">added by hand: no payment shows money moved to it</span>
        )}
        {onRemove && (
          <button type="button" className="link-button" onClick={onRemove}>
            Remove
          </button>
        )}
      </header>
      {/* A money list, each figure once: what was paid in (year by year under it, unless the statements' table has the
          years; the months are in Put aside), what it grew beyond that, and its value when the two add up to it. */}
      {latest && (paidIn || growth !== null) && (
        <div className="ledger savings-ledger">
          {paidIn && account.first && (
            <LedgerRow
              label={`Paid in since ${dayLabel(account.first, true)}`}
              value={money(account.paidIn - account.takenOut, currency)}
              note={
                [
                  account.takenOut > 0
                    ? `${money(account.paidIn, currency)} in, ${money(account.takenOut, currency)} taken out`
                    : '',
                  statement
                    ? ''
                    : [...years]
                        .sort((first, second) => (first[0] < second[0] ? -1 : 1))
                        .map(([year, total]) => `${year} ${money(total, currency)}`)
                        .join(' · '),
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
            />
          )}
          {growth !== null && (
            <LedgerRow
              label={
                opened
                  ? 'Grown'
                  : `Grown since ${dayLabel(since.date, true)}${closedOn && end ? ` to ${dayLabel(end.date, true)}` : ''}`
              }
              value={
                <span className={growth >= 0 ? 'is-up-good' : 'is-down-bad'}>
                  {growth >= 0 ? '+' : '−'}
                  {money(Math.abs(growth), currency, true)}
                </span>
              }
              note={opened ? undefined : 'beyond what you paid in'}
            />
          )}
          {sums && estimate && <LedgerRow label="Value now" value={money(estimate.value, currency, true)} total big />}
        </div>
      )}
      <ValueChart values={sorted} currency={currency} />
      {statement && <StatementSection statement={statement} currency={currency} />}
      {/* The values typed by hand, folded once there are some: open while there is none to type the first, and always
          on the assurance vie, whose value is typed most often. */}
      <details className="fold savings-value" open={typed.length === 0 || account.key === 'assurance-vie'}>
        <summary>{typed.length ? `Values typed (${typed.length})` : 'Type its value'}</summary>
        {growth === null && (
          <p className="muted">
            {latest
              ? 'Add an older value too, from a yearly statement: Tillroll then shows how much it grew, beyond what you paid in.'
              : 'Type its value now and then, from its app or its yearly statement: Tillroll then shows how much it grew, beyond what you paid in.'}
          </p>
        )}
        <form
          className="savings-form"
          onSubmit={event => {
            event.preventDefault();
            add();
          }}
        >
          <input
            className="text-input"
            type="date"
            aria-label={`Day of the value of ${account.name}`}
            value={date}
            max={today()}
            onChange={event => setDate(event.target.value)}
          />
          <input
            className="text-input"
            inputMode="decimal"
            aria-label={`Value of ${account.name}`}
            placeholder={`Value, ${currency}`}
            value={value}
            onChange={event => setValue(event.target.value)}
          />
          <button type="submit" className="button" disabled={!value.trim()}>
            Add
          </button>
        </form>
        {typed.length > 0 && (
          <ul className="savings-values">
            {/* The latest values, newest first; the rest on request. */}
            {[...typed]
              .reverse()
              .slice(0, allValues ? undefined : VALUES_SHOWN)
              .map(item => (
                <li key={item.date}>
                  <span>{dayLabel(item.date, true)}</span>
                  <span>{money(item.value, currency, true)}</span>
                  <button
                    type="button"
                    className="link-button"
                    aria-label={`Take off the value of ${dayLabel(item.date, true)}`}
                    onClick={() => onRemoveValue(item.date)}
                  >
                    ×
                  </button>
                </li>
              ))}
          </ul>
        )}
        {!allValues && typed.length > VALUES_SHOWN && (
          <button type="button" className="link-button savings-more" onClick={() => setAllValues(true)}>
            Show all {typed.length}
          </button>
        )}
      </details>
    </section>
  );
}

/**
 * Savings: each account money is put aside in (an assurance vie, a livret, Revolut's savings), what went in and out
 * month by month and year by year, and its value when typed by hand, with how much it grew beyond what was paid in.
 */
export function Savings({
  rows,
  currency,
  values,
  statements,
  holders,
  balances,
  onSave,
  onRemove,
  chartSpan,
  onChartSpan,
}: Props) {
  const accounts = savingsAccounts(rows, today().slice(0, 7), values, holders, statements);
  // Each bank's first payment in Tillroll (rows come newest first).
  const firstDays = new Map<string, string>();
  for (const row of rows) firstDays.set(row.bank ?? 'Revolut', row.date);
  const known = (account: SavingsAccount) => knownValues(values[account.key]?.values ?? [], statements[account.key]);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  // The total: each account's value now, estimated from its latest value typed. One with no value yet is left out,
  // and named.
  // An account emptied (its value now under €1, its last move money taken out, or with no move a value before it, like
  // a flat once paid out) is closed: it leaves the total's list, and its card moves to the closed accounts' fold; its
  // past stays in the net worth's months and in what was put aside.
  const latest = accounts
    .map(account => {
      const typed = known(account).at(-1);
      return {account, typed, estimate: typed ? estimateNow(account, typed) : null};
    })
    .filter(({account, estimate}) => {
      if (!estimate || Math.abs(estimate.value) >= 1) return true;
      // Emptied: its last move took money out, or with no move, it had value before (a flat once paid out).
      const emptied = account.flows[0] ? account.flows[0].amount > 0 : known(account).some(item => item.value >= 1);
      return !emptied;
    });
  const open = latest.map(item => item.account);
  // The closed ones, with the day each was emptied: its first value under €1 after its last one above, or its last move.
  const closed = accounts
    .filter(account => !open.includes(account))
    .map(account => {
      const list = known(account);
      const lastHeld = list.findLastIndex(item => item.value >= 1);
      const emptiedOn = list[lastHeld + 1]?.date ?? account.flows[0]?.date ?? list.at(-1)?.date ?? today();
      return {account, closedOn: emptiedOn};
    });
  const valued = latest.filter(item => item.estimate !== null);
  const missing = latest.filter(item => item.estimate === null).map(item => item.account.name);
  const total = valued.reduce((sum, item) => sum + (item.estimate?.value ?? 0), 0);
  const estimated = valued.some(item => item.estimate?.isEstimate);
  const newest = valued
    .map(item => item.typed?.date ?? '')
    .sort()
    .at(-1);

  // The net worth: each bank's balance in this currency (see bankBalances), and the savings.
  const banks = bankBalances(balances, currency);
  const bankOn = (date: string) =>
    [...banks.values()].reduce((sum, balance) => sum + balanceOn(balance, rows, date), 0);
  const savingsOn = (date: string) =>
    accounts.reduce((sum, account) => sum + (valueOn(account, known(account), date) ?? 0), 0);
  // At each month's end, from the first payment, over two years at most; this month's is today's.
  const thisMonth = today().slice(0, 7);
  const firstMonth = rows.at(-1)?.date.slice(0, 7) ?? thisMonth;
  const worthMonths: string[] = [];
  for (let month = thisMonth; month >= firstMonth && worthMonths.length < 24; month = shiftPeriod(month, 'month', -1)) {
    worthMonths.unshift(month);
  }
  const history: WorthMonth[] =
    banks.size > 0
      ? worthMonths.map((month, index) => {
          const date = month === thisMonth ? today() : periodEnd(month, 'month');
          return {
            title: periodLabel(month, 'month'),
            // Every third month, counted back from the last one, so the last label never runs into another.
            label: (worthMonths.length - 1 - index) % 3 === 0 ? shortMonth(month) : '',
            bank: bankOn(date),
            savings: savingsOn(date),
          };
        })
      : [];
  const bankTotal = [...banks.values()].reduce((sum, balance) => sum + balance.amount, 0);
  // Where the money is now: each bank, then each savings account, in the order they always come (see WorthSplit).
  const bankParts: WorthPart[] = [...banks.values()].sort(byBank).map(balance => ({
    key: balance.bank,
    name: bankName(balance.bank),
    bank: balance.bank,
    amount: balance.amount,
    estimated: false,
    detail: `Balance on ${dayLabel(balance.date, true)}`,
  }));
  const savingsParts: WorthPart[] = valued.map(({account, typed, estimate}) => ({
    key: account.key,
    name: account.name,
    bank: bankOf(account),
    amount: estimate?.value ?? 0,
    estimated: Boolean(estimate?.isEstimate),
    detail: estimate?.isEstimate
      ? `${money(typed?.value ?? 0, currency, true)} typed on ${dayLabel(typed?.date ?? today(), true)}, and the payments since`
      : `Typed on ${dayLabel(typed?.date ?? today(), true)}`,
  }));

  const card = (account: SavingsAccount, closedOn?: string) => (
    <AccountCard
      key={account.key}
      account={account}
      historyFrom={account.bank ? firstDays.get(account.bank) : undefined}
      currency={currency}
      values={values[account.key]?.values ?? []}
      statement={statements[account.key]}
      onValues={list =>
        onSave(account.key, account.added ? {name: account.name, values: list} : list.length ? {values: list} : null)
      }
      onRemoveValue={date => onRemove(account.key, date)}
      onRemove={account.added ? () => onRemove(account.key, null) : undefined}
      closedOn={closedOn}
    />
  );

  function addAccount() {
    const amount = parseAmount(value);
    if (!name.trim()) return;
    const key = addedAccountKey(name.trim(), Object.keys(values));
    onSave(key, {name: name.trim(), values: amount === null ? [] : [{date: today(), value: amount}]});
    setName('');
    setValue('');
  }

  return (
    <div className="savings">
      {/* One card for what you have: the total, where it is (the bank and the savings, each account), month by month. */}
      {(banks.size > 0 || valued.length > 0) && (
        <section className="card savings-total net-worth">
          <header className="card-head">
            <h2>{banks.size > 0 ? 'Net worth' : 'Total savings'}</h2>
            <span className="view-total">{money(bankTotal + total, currency, true)}</span>
            <span className="hint">
              {estimated
                ? '≈ worked out from the latest value typed and the payments since'
                : newest
                  ? `Savings' latest value on ${dayLabel(newest, true)}`
                  : ''}
            </span>
          </header>
          <WorthSplit bank={bankParts} savings={savingsParts} currency={currency} />
          {missing.length > 0 && (
            <p className="hint">Left out, with no value typed yet: {missing.join(', ')}. Type one in its card below.</p>
          )}
          {history.length > 1 && <WorthChart months={history} currency={currency} />}
        </section>
      )}
      <PutAside accounts={accounts} thisMonth={thisMonth} currency={currency} span={chartSpan} onSpan={onChartSpan} />
      {accounts.length === 0 && (
        <section className="card">
          <h2>Savings</h2>
          <p className="empty">
            No savings found: money moved to an assurance vie, a livret or Revolut's savings shows here. An account no
            payment shows can be added below.
          </p>
        </section>
      )}
      {open.map(account => card(account))}
      {/* Emptied accounts, folded under the open ones: out of the total, their past still in the months above. */}
      {closed.length > 0 && (
        <details className="fold savings-closed">
          <summary>Closed accounts ({closed.length})</summary>
          <p className="hint">Emptied, so out of the total. Their past values still count in the months above.</p>
          {closed.map(({account, closedOn}) => card(account, closedOn))}
        </details>
      )}
      <section className="card savings-add">
        <h2>Add an account</h2>
        <p className="hint">
          One no payment shows, like a livret at another bank: its name and its value today. Payments that name it count
          as money paid in.
        </p>
        <form
          className="savings-form is-account"
          onSubmit={event => {
            event.preventDefault();
            addAccount();
          }}
        >
          <input
            className="text-input"
            aria-label="Name of the account"
            placeholder="Livret La Nef"
            value={name}
            maxLength={60}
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
        </form>
      </section>
    </div>
  );
}
