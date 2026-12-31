import {useState} from 'react';
import {interestOf, roomLeft} from '../accountRules';
import {bankName} from '../banks';
import {money, parseAmount, unitPrice} from '../format';
import {addDays, dayLabel, today} from '../periods';
import type {SavingsAccount} from '../savings';
import {CASH_COLOUR, type Holding, partsOf, PRICE_OLD_DAYS, type Shares} from '../shares';
import {loadValuesOpen, saveValuesOpen} from '../storage';
import type {Balance, SavingsStatement, SavingsValue, Trades} from '../types';
import {lineToToday, valueLine} from '../valueLine';
import {accountFigures, byDate} from '../worth';
import {HoldingRing} from './HoldingRing';
import {Info} from './Info';
import {LedgerRow} from './Ledger';
import {MoneyInput} from './MoneyInput';
import {Name} from './Name';
import {ValueChart} from './ValueChart';

/** An account lists this many of its latest values; the rest on request. */
const VALUES_SHOWN = 6;

/** Its part of the net worth, in words: "32% of your net worth". */
const shareWords = (share: number | null) =>
  share === null ? '' : share < 0.01 ? 'under 1% of your net worth' : `${Math.round(share * 100)}% of your net worth`;

/** A change with its sign, in green or orange; no change has neither. */
const Signed = ({value, currency}: {value: number; currency: string}) =>
  Math.abs(value) < 0.005 ? (
    <span>{money(0, currency, true)}</span>
  ) : (
    <span className={value > 0 ? 'is-up-good' : 'is-down-bad'}>
      {value > 0 ? '+' : '−'}
      {money(Math.abs(value), currency, true)}
    </span>
  );

const countOf = (quantity: number) => quantity.toLocaleString('en-GB', {maximumFractionDigits: 4});

/** "30 shares at €16.125, bought at €16.205": on average, when bought in several times. */
function holdingWords({quantity, price, cost}: Holding, currency: string) {
  const shares = `${countOf(quantity)} ${quantity === 1 ? 'share' : 'shares'}`;
  return `${shares} at ${unitPrice(price, currency)}, bought at ${unitPrice(cost, currency)}`;
}

/**
 * What the PEA holds: its parts as a ring, then each share with how many, its price, what it cost and what it gained or
 * lost since, then the cash left, each with its part's colour.
 */
function HoldingList({shares, currency}: {shares: Shares; currency: string}) {
  const parts = partsOf(shares);
  return (
    <section className="account-part">
      <h4>In it now</h4>
      {parts.length > 0 && <HoldingRing parts={parts} currency={currency} />}
      <div className={`ledger savings-ledger${parts.length > 0 ? ' has-dots' : ''}`}>
        {shares.holdings.map(holding => (
          <LedgerRow
            key={holding.isin}
            label={<Name>{holding.name}</Name>}
            value={money(holding.value, currency, true)}
            colour={holding.colour}
            note={
              <span className="holding-note">
                {holdingWords(holding, currency)}
                <Signed value={holding.gain} currency={currency} />
              </span>
            }
          />
        ))}
        <LedgerRow label="Cash" value={money(shares.cash, currency, true)} colour={CASH_COLOUR} />
      </div>
    </section>
  );
}

/** Every buy and sale read from the trade notices, newest first, folded; each can be taken off. */
function TradeList({trades, currency, onRemove}: {trades: Trades; currency: string; onRemove: (key: string) => void}) {
  const sorted = Object.entries(trades).sort(([first], [second]) => (first < second ? 1 : -1));
  const severalShares = new Set(sorted.map(([, trade]) => trade.isin)).size > 1;
  return (
    <details className="fold savings-value">
      <summary>Bought and sold ({sorted.length})</summary>
      <ul className="savings-values savings-trades">
        {sorted.map(([key, trade]) => {
          const day = dayLabel(trade.date, true);
          const verb = trade.side === 'buy' ? 'bought' : 'sold';
          return (
            <li key={key}>
              <span>
                {day}
                <span className="muted">
                  {verb} {countOf(trade.quantity)}
                  {severalShares && (
                    <>
                      {' '}
                      <Name>{trade.name}</Name>
                    </>
                  )}{' '}
                  at {unitPrice(trade.price, currency)}
                  {trade.fees >= 0.005 ? `, ${money(trade.fees, currency, true)} of fees` : ''}
                </span>
              </span>
              <span>{money(trade.net, currency, true)}</span>
              <button
                type="button"
                className="link-button"
                aria-label={`Take off the ${trade.side === 'buy' ? 'buy' : 'sale'} of ${day}`}
                onClick={() => onRemove(key)}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * The savings account picked, beside the meters: the day of its value and its share of the net worth, a link to type
 * its value (its form opens under it), its value over time, a money list of what was paid in and what it grew beyond
 * that, and the values typed, folded. A PEA with trades needs no value typed: it says the day of its shares' price,
 * what it holds and, folded, what was bought and sold. A closed account says when it closed instead.
 */
export function AccountPanel({
  account,
  currency,
  values,
  statement,
  shares,
  trades,
  onRemoveTrade,
  onCheckPrices,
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
  /** A PEA's shares and cash, worked out from its trades. */
  shares?: Shares | null;
  trades?: Trades;
  onRemoveTrade: (notice: string) => void;
  /** Looks up its shares' prices again. */
  onCheckPrices?: () => Promise<void>;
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
  const [checking, setChecking] = useState(false);
  // The form is shut, but for an account with no value typed yet: that is what it needs.
  const [typing, setTyping] = useState(!values.length && !closedOn && !shares);
  // The values typed fold as last left in this browser.
  const [valuesOpen, setValuesOpen] = useState(() => loadValuesOpen()[account.key] ?? false);
  // A value typed on a day its shares tell is not used (see knownValues), so not listed either.
  const workedDays = new Set(shares?.values.map(item => item.date));
  const typed = byDate(values.filter(item => !workedDays.has(item.date)));
  const {sorted, latest, estimate, opened, growth, since, end, entryFees, sums} = accountFigures(
    account,
    values,
    statement,
    historyFrom,
    Boolean(closedOn),
    shares?.values,
  );
  // Its latest value comes from its shares, not from one typed since their last price.
  const isWorked = Boolean(latest && workedDays.has(latest.date));
  const isLookedUp = Boolean(shares?.holdings.some(holding => holding.lookedUp));
  // The shares' price tells the value: typing one is only for when no price has come for a week.
  const canType = !shares || !latest || addDays(latest.date, PRICE_OLD_DAYS) < today();
  const years = new Map<string, number>();
  for (const month of account.months) {
    years.set(month.month.slice(0, 4), (years.get(month.month.slice(0, 4)) ?? 0) + month.paidIn - month.takenOut);
  }
  const limit = estimate && roomLeft(account, estimate.value);
  const interest = estimate && interestOf(account, estimate.value);
  const valueNow = estimate && !closedOn && (
    <>
      <LedgerRow label="Value now" value={money(estimate.value, currency, true)} total={sums} />
      {limit && (
        <LedgerRow
          label="Room left"
          value={limit.isFull ? <span className="is-up-good">✓ full</span> : money(limit.room, currency, true)}
          note={`its ceiling is ${money(limit.ceiling, currency)}${limit.onPayments ? ' paid in' : ''}`}
        />
      )}
      {interest && (
        <LedgerRow
          label={interest.rate === null ? 'Interest' : `Interest at ${interest.rate}%`}
          value={interest.rate === null ? 'no set rate' : `≈ ${money(interest.yearly, currency, true)}`}
          note={interest.note}
        />
      )}
    </>
  );

  async function checkPrices() {
    setChecking(true);
    await onCheckPrices?.();
    setChecking(false);
  }

  function add() {
    const amount = parseAmount(value);
    if (amount === null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    onValues([...byDate(values).filter(item => item.date !== date), {date, value: amount}]);
    setValue('');
    setTyping(false);
  }

  return (
    <div className="account-panel">
      <div className="account-panel-head">
        <h3>
          <Name>{account.name}</Name>
        </h3>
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
              {isWorked ? (
                <span className="account-dated">
                  priced on {dayLabel(latest.date, true)}{' '}
                  <Info label="About its value">
                    Its shares at their price, plus its cash.{' '}
                    {isLookedUp
                      ? 'The price is looked up once a day on Yahoo Finance.'
                      : 'No price was found for them yet, so it is the one last paid.'}
                  </Info>
                </span>
              ) : estimate.isEstimate ? (
                <span className="account-dated">
                  estimated from {dayLabel(latest.date, true)}{' '}
                  <Info>
                    {money(latest.value, currency, true)} typed on {dayLabel(latest.date, true)},{' '}
                    {estimate.moved > 0
                      ? `plus ${money(estimate.moved, currency, true)} paid in since.`
                      : `less ${money(-estimate.moved, currency, true)} taken out since.`}
                  </Info>
                </span>
              ) : (
                `value on ${dayLabel(latest.date, true)}`
              )}
            </>
          ) : (
            'no value typed yet, so not in the total'
          )}
        </p>
        {isWorked && onCheckPrices && !closedOn && (
          <button type="button" className="link-button account-type" disabled={checking} onClick={checkPrices}>
            {checking ? 'Checking the price…' : 'Check the price now'}
          </button>
        )}
        {!typing && canType && (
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
            <MoneyInput
              aria-label={`Value of ${account.name}`}
              placeholder={`Value, ${currency}`}
              value={value}
              // Asked for by its link, not on sight: an account with no value opens its form by itself.
              autoFocus={typed.length > 0}
              onValue={setValue}
            />
            <button type="submit" className="button" disabled={!value.trim()}>
              Add
            </button>
          </form>
        </div>
      )}
      <ValueChart
        values={sorted}
        line={valueLine(account, sorted, opened ?? historyFrom)}
        currency={currency}
        estimate={
          latest && estimate?.isEstimate && !closedOn
            ? {...estimate, date: today(), line: lineToToday(account, latest, today())}
            : undefined
        }
      />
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
              note={
                [
                  opened ? '' : 'beyond what you paid in',
                  entryFees >= 0.5 ? `after ${money(entryFees, currency)} of entry fees` : '',
                ]
                  .filter(Boolean)
                  .join(', ') || undefined
              }
            />
          )}
          {sums && valueNow}
        </div>
      )}
      {shares && !closedOn && <HoldingList shares={shares} currency={currency} />}
      {trades && <TradeList trades={trades} currency={currency} onRemove={onRemoveTrade} />}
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
 * month's end, the card payments still to be debited, taken off it, and what it moved by since the last month's end.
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
        <h3>
          <Name>{bankName(balance.bank)}</Name>
        </h3>
        <p className="hint">
          {share !== null && `${shareWords(share)}, `}
          balance on {dayLabel(balance.date, true)}
        </p>
      </div>
      <ValueChart values={history} currency={currency} name="Balance" opensOn="year" />
      <div className="ledger savings-ledger">
        {Boolean(balance.toDebit) && (
          <>
            <LedgerRow label="At the bank" value={money(balance.amount + (balance.toDebit ?? 0), currency, true)} />
            <LedgerRow
              label="Card payments not debited yet"
              value={`−${money(balance.toDebit ?? 0, currency, true)}`}
            />
          </>
        )}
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
