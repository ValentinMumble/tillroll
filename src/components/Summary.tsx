import type {ReactNode} from 'react';
import {money} from '../format';
import type {Grain} from '../periods';
import {type Report, timeAndMoney, waitingForPay} from '../report';
import {Delta} from './Delta';
import {PaceCompare} from './PaceCompare';
import {LedgerRow} from './Ledger';
import {PaceRings} from './PaceRings';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
  /** The income tax to put aside for the period, when pay took none (see TaxStatus); 0 otherwise. */
  incomeTax?: number;
  /** The banks' balances (see Balances), beside the total on a wide screen, at the end on a phone. */
  balances?: ReactNode;
}

/**
 * The receipt: what the period kept of what came in, large, then the money list it comes from and what follows it, each
 * figure once: money in, what was spent (with how it compares under it), what went to savings, the
 * income tax to put aside in a month pay took none, and what is left once those are out. Beside it the spending day by
 * day against the period before's; under it the rings (time against money) with a short key, or one grey line with the
 * day when there are none. The balances and the income tax beside; the categories are in the Top categories card under
 * it. While a period still waits for its pay (or nothing came in), what it kept means nothing yet: the large number is
 * what it cost, and nothing is left to count.
 */
export function Summary({report, grain, currency, toSavings, incomeTax = 0, balances}: Props) {
  const {current, baseline, ongoing} = report;
  const pace = report.pace;
  const left = pace ? pace.days - pace.spent.length : 0;
  // What the period kept of what came in (Money in and out's figure), or spent beyond it.
  const kept = current.moneyIn - current.total;
  const showKept = current.moneyIn >= 0.5 && !waitingForPay(report);
  // Moves to savings are not spending, so what was kept holds them; so does the income tax pay did not take. The tax
  // can be paid from savings: what went to savings covers it, and only the rest still comes out of what was kept.
  // What is left once they are out (less than nothing: short).
  const moved = Math.abs(toSavings) >= 0.5;
  const tax = incomeTax >= 0.5 ? incomeTax : 0;
  const taxInSavings = Math.min(tax, Math.max(toSavings, 0));
  const taxLeft = tax - taxInSavings;
  const leftOver = showKept && (moved || tax > 0) ? kept - toSavings - taxLeft : null;
  const spentWords = ongoing ? 'Spent so far' : 'Spent';
  const rings = Boolean(pace && timeAndMoney(pace, ongoing, grain, currency).whole);
  // Against the period before, in short ("▼ €1,033 vs last month"): the small chart beside it shows "at this point",
  // the arrow and its colour say less or more, and a screen reader hears the word.
  const comparison =
    baseline &&
    (Math.abs(current.total - baseline.total) < 1 ? (
      `The same as ${baseline.short}`
    ) : (
      <>
        <Delta value={current.total - baseline.total} currency={currency} compact />
        <span className="visually-hidden">{current.total > baseline.total ? ' more' : ' less'}</span> vs{' '}
        {baseline.short}
      </>
    ));
  // What follows what was kept: savings, the income tax to put aside, what is left.
  const after = (
    <>
      {moved && (
        <LedgerRow
          label={toSavings < 0 ? 'Taken from savings' : 'To savings'}
          value={`${toSavings < 0 ? '+' : '−'}${money(Math.abs(toSavings), currency)}`}
        />
      )}
      {tax > 0 && (
        <LedgerRow
          label="Income tax"
          value={taxLeft >= 0.5 ? `−${money(taxLeft, currency)}` : `${money(tax, currency)} in savings`}
          swatch="tax"
          note={
            taxLeft >= 0.5 && taxInSavings >= 0.5
              ? `${money(taxInSavings, currency)} of ${money(tax, currency)} in savings`
              : undefined
          }
        />
      )}
      {leftOver !== null && (
        <LedgerRow label={leftOver < 0 ? 'Short' : 'Left'} value={money(Math.abs(leftOver), currency)} total />
      )}
    </>
  );
  // This period's spending day by day against the one before's, small beside the large number.
  const compare = ongoing && pace && (
    <PaceCompare
      pace={pace}
      currency={currency}
      word={grain === 'week' ? 'week' : grain === 'year' ? 'year' : 'month'}
    />
  );
  return (
    <div className="summary">
      <div className="summary-main">
        {showKept ? (
          <>
            {/* The period is in the bar above: the eyebrow only says what the number is. */}
            <p className="eyebrow">{kept < 0 ? 'Spent beyond money in' : ongoing ? 'Kept so far' : 'Kept'}</p>
            {/* The number and its lines on the left; the small chart beside them, as tall. */}
            <div className="summary-top">
              <div className="summary-figures">
                <p className="hero">
                  {kept < 0 && '−'}
                  {money(Math.abs(kept), currency)}
                </p>
                <div className="ledger summary-ledger">
                  <LedgerRow label="Money in" value={money(current.moneyIn, currency)} />
                  <LedgerRow
                    label={spentWords}
                    value={`${current.total < 0 ? '+' : '−'}${money(Math.abs(current.total), currency)}`}
                    note={comparison || undefined}
                  />
                  {after}
                </div>
              </div>
              {compare}
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">{spentWords}</p>
            <div className="summary-top">
              <div className="summary-figures">
                <p className="hero">{money(current.total, currency)}</p>
                {comparison && <p className="summary-note">{comparison}</p>}
                {(current.moneyIn >= 0.5 || moved || tax > 0) && (
                  <div className="ledger summary-ledger">
                    {current.moneyIn >= 0.5 && (
                      <LedgerRow
                        label={ongoing ? 'Money in so far' : 'Money in'}
                        value={money(current.moneyIn, currency)}
                      />
                    )}
                    {after}
                  </div>
                )}
              </div>
              {compare}
            </div>
          </>
        )}
        {/* The rings' key counts the days: this line only when there are no rings. */}
        {ongoing && pace && !rings && (
          <p className="summary-pace">
            Day {pace.spent.length} of {pace.days} ·{' '}
            {left === 0 ? 'the last day' : left === 1 ? '1 day left' : `${left} days left`}
          </p>
        )}
        {pace && <PaceRings pace={pace} ongoing={ongoing} grain={grain} currency={currency} />}
      </div>
      {balances}
    </div>
  );
}
