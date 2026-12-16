import {useState} from 'react';
import {bankName} from '../banks';
import {money, parseAmount} from '../format';
import {dayLabel, today} from '../periods';
import type {SavingsAccount} from '../savings';
import {loadValuesOpen, saveValuesOpen} from '../storage';
import type {Balance, SavingsStatement, SavingsValue} from '../types';
import {accountFigures, byDate} from '../worth';
import {Info} from './Info';
import {LedgerRow} from './Ledger';
import {ValueChart} from './ValueChart';

/** An account lists this many of its latest values; the rest on request. */
const VALUES_SHOWN = 6;

/** Its part of the net worth, in words: "32% of your net worth". */
const shareWords = (share: number | null) =>
  share === null ? '' : share < 0.01 ? 'under 1% of your net worth' : `${Math.round(share * 100)}% of your net worth`;

/** A change with its sign, in green or orange. */
const Signed = ({value, currency}: {value: number; currency: string}) => (
  <span className={value >= 0 ? 'is-up-good' : 'is-down-bad'}>
    {value >= 0 ? '+' : '−'}
    {money(Math.abs(value), currency, true)}
  </span>
);

/**
 * The savings account picked, beside the meters: the day of its value and its share of the net worth, a link to type
 * its value (its form opens under it), its value over time, a money list of what was paid in and what it grew beyond
 * that, and the values typed, folded. A closed account says when it closed instead.
 */
export function AccountPanel({
  account,
  currency,
  values,
  statement,
  share,
  historyFrom,
  onValues,
  onRemoveValue,
  onRemove,
  closedOn,
}: {
  account: SavingsAccount;
  currency: string;
  /** The values typed by hand. */
  values: SavingsValue[];
  statement?: SavingsStatement;
  /** Its part of the net worth, from 0 to 1; null when it holds nothing. */
  share: number | null;
  /** The first day of its bank's payments in Tillroll: what was paid in before it is unknown. */
  historyFrom?: string;
  onValues: (values: SavingsValue[]) => void;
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
  // The form is shut, but for an account with no value typed yet: that is what it needs.
  const [typing, setTyping] = useState(!values.length && !closedOn);
  // The values typed fold as last left in this browser.
  const [valuesOpen, setValuesOpen] = useState(() => loadValuesOpen()[account.key] ?? false);
  const typed = byDate(values);
  const {sorted, latest, estimate, opened, growth, since, end, sums} = accountFigures(
    account,
    values,
    statement,
    historyFrom,
    Boolean(closedOn),
  );
  const years = new Map<string, number>();
  for (const month of account.months) {
    years.set(month.month.slice(0, 4), (years.get(month.month.slice(0, 4)) ?? 0) + month.paidIn - month.takenOut);
  }
  const valueNow = estimate && !closedOn && (
    <LedgerRow label="Value now" value={money(estimate.value, currency, true)} total={sums} />
  );

  function add() {
    const amount = parseAmount(value);
    if (amount === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    onValues([...typed.filter(item => item.date !== date), {date, value: amount}]);
    setValue('');
    setTyping(false);
  }

  return (
    <div className="account-panel">
      <div className="account-panel-head">
        <h3>{account.name}</h3>
        {onRemove && (
          <button type="button" className="link-button" onClick={onRemove}>
            Remove
          </button>
        )}
        <p className="hint">
          {closedOn ? (
            `closed on ${dayLabel(closedOn, true)}`
          ) : latest && estimate ? (
            <>
              {share !== null && `${shareWords(share)}, `}
              {estimate.isEstimate ? (
                <>
                  estimated from {dayLabel(latest.date, true)}{' '}
                  <Info>
                    {money(latest.value, currency, true)} typed on {dayLabel(latest.date, true)},{' '}
                    {estimate.moved > 0
                      ? `plus ${money(estimate.moved, currency, true)} paid in since.`
                      : `less ${money(-estimate.moved, currency, true)} taken out since.`}
                  </Info>
                </>
              ) : (
                `value on ${dayLabel(latest.date, true)}`
              )}
            </>
          ) : (
            'no value typed yet, so not in the total'
          )}
        </p>
        {!typing && (
          <button type="button" className="link-button account-type" onClick={() => setTyping(true)}>
            Type its value
          </button>
        )}
      </div>
      {typing && (
        <div className="account-form">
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
              // Asked for by its link, not on sight: an account with no value opens its form by itself.
              autoFocus={typed.length > 0}
              onChange={event => setValue(event.target.value)}
            />
            <button type="submit" className="button" disabled={!value.trim()}>
              Add
            </button>
          </form>
        </div>
      )}
      <ValueChart values={sorted} currency={currency} />
      {/* A money list, each figure once: what was paid in (year by year under it, unless the statements have the years),
          what it grew beyond that, and its value: as their total when the two add up to it, else first. */}
      {(valueNow || account.first || growth !== null) && (
        <div className="ledger savings-ledger">
          {!sums && valueNow}
          {account.first && (
            <LedgerRow
              label={`Paid in since ${dayLabel(account.first, true)}`}
              value={money(account.paidIn - account.takenOut, currency, true)}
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
          {growth !== null && since && (
            <LedgerRow
              label={
                opened
                  ? 'Grown'
                  : `Grown since ${dayLabel(since.date, true)}${closedOn && end ? ` to ${dayLabel(end.date, true)}` : ''}`
              }
              value={<Signed value={growth} currency={currency} />}
              note={opened ? undefined : 'beyond what you paid in'}
            />
          )}
          {sums && valueNow}
        </div>
      )}
      {typed.length > 0 && (
        <details
          className="fold savings-value"
          open={valuesOpen}
          onToggle={event => {
            const open = event.currentTarget.open;
            if (open === valuesOpen) return;
            setValuesOpen(open);
            saveValuesOpen(account.key, open);
          }}
        >
          <summary>Values typed ({typed.length})</summary>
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
          {!allValues && typed.length > VALUES_SHOWN && (
            <button type="button" className="link-button savings-more" onClick={() => setAllValues(true)}>
              Show all {typed.length}
            </button>
          )}
        </details>
      )}
    </div>
  );
}

/**
 * The bank picked, beside the meters: the day of its balance and its share of the net worth, its balance at each
 * month's end, and what it moved by since the last one.
 */
export function BankPanel({
  balance,
  history,
  share,
  currency,
}: {
  balance: Balance;
  /** Its balance at each month's end, oldest first, and now. */
  history: SavingsValue[];
  share: number | null;
  currency: string;
}) {
  const before = history.at(-2);
  return (
    <div className="account-panel is-bank">
      <div className="account-panel-head">
        <h3>{bankName(balance.bank)}</h3>
        <p className="hint">
          {share !== null && `${shareWords(share)}, `}
          balance on {dayLabel(balance.date, true)}
        </p>
      </div>
      <ValueChart values={history} currency={currency} name="Balance" opensOn="year" />
      <div className="ledger savings-ledger">
        <LedgerRow
          label="Balance now"
          value={`${balance.amount < 0 ? '−' : ''}${money(Math.abs(balance.amount), currency, true)}`}
        />
        {before && (
          <LedgerRow
            label={`Since ${dayLabel(before.date, true)}`}
            value={<Signed value={balance.amount - before.value} currency={currency} />}
          />
        )}
      </div>
    </div>
  );
}
