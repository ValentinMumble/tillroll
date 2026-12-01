import {type ReactNode, useState} from 'react';
import {type Categories, colourStyle} from '../categories';
import {money} from '../format';
import {daysBetween, type Grain, today} from '../periods';
import {type Report, timeAndMoney, waitingForPay} from '../report';
import {Delta} from './Delta';
import {ChartTip} from './ChartTip';
import {PaceCompare} from './PaceCompare';
import {LedgerRow} from './Ledger';
import {PaceRings} from './PaceRings';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  categories: Categories;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
  /** The income tax to put aside for the period, when pay took none (see TaxStatus); 0 otherwise. */
  incomeTax?: number;
  /** The banks' balances (see Balances), beside the total on a wide screen, at the end on a phone. */
  balances?: ReactNode;
}

/**
 * The receipt: what the period kept of what came in, large, then the money list it comes from and what follows it, each
 * figure once: money in, what was spent (with how it compares and the payments under it), what went to savings, the
 * income tax to put aside in a month pay took none, and what is left once those are out. The donut (time against
 * money) with a short key, the balances and the income tax beside, and a strip of the categories' colours, each as
 * long as its share. While a period still waits for its pay (or nothing came in), what it kept means nothing yet: the
 * large number is what it cost, and nothing is left to count.
 */
export function Summary({report, grain, currency, categories, toSavings, incomeTax = 0, balances}: Props) {
  const {current, baseline, ongoing} = report;
  const parts = [...current.categories]
    .filter(([, value]) => value >= 0.5)
    .sort((first, second) => second[1] - first[1]);
  const labelOf = (key: string) => categories.byKey[key]?.label ?? key;
  // The part under the pointer (or tapped), with a tooltip like the month chart's above its middle.
  const [hovered, setHovered] = useState<string | null>(null);
  const stripTotal = parts.reduce((sum, [, value]) => sum + value, 0);
  const middles = new Map<string, number>();
  parts.reduce((before, [key, value]) => {
    middles.set(key, ((before + value / 2) / stripTotal) * 100);
    return before + value;
  }, 0);
  const tipValue = hovered ? (current.categories.get(hovered) ?? 0) : 0;
  const tipMiddle = hovered ? (middles.get(hovered) ?? 50) : 50;
  const days = daysBetween(report.from, ongoing ? today() : report.to);
  const pace = report.pace;
  const left = pace ? pace.days - pace.spent.length : 0;
  // What the period kept of what came in (Money in and out's figure), or spent beyond it.
  const kept = current.moneyIn - current.total;
  const showKept = current.moneyIn >= 0.5 && !waitingForPay(report);
  // Moves to savings are not spending, so what was kept holds them; so does the income tax pay did not take. What is
  // left once they are out (less than nothing: short).
  const moved = Math.abs(toSavings) >= 0.5;
  const tax = incomeTax >= 0.5 ? incomeTax : 0;
  const leftOver = showKept && (moved || tax > 0) ? kept - toSavings - tax : null;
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
  // Under what was spent: how it compares, and the payments with what a day cost.
  const spendingNote = (
    <>
      {comparison}
      {comparison && ' · '}
      {current.payments === 1 ? '1 payment' : `${current.payments} payments`}, {money(current.total / days, currency)} a
      day
    </>
  );
  // What follows what was kept: savings, the income tax to put aside, what is left.
  const after = (
    <>
      {moved && (
        <LedgerRow
          label={toSavings < 0 ? 'Taken from savings' : 'To savings'}
          value={`${toSavings < 0 ? '+' : '−'}${money(Math.abs(toSavings), currency)}`}
        />
      )}
      {tax > 0 && <LedgerRow label="Income tax to put aside" value={`−${money(tax, currency)}`} swatch="tax" />}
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
                    note={spendingNote}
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
                <p className="summary-note">{spendingNote}</p>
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
      {parts.length > 0 && (
        <div className="spend-strip-wrap">
          <div
            className="spend-strip"
            role="img"
            aria-label={`Spending by category, biggest first: ${parts.map(([key]) => labelOf(key)).join(', ')}`}
            onPointerLeave={() => setHovered(null)}
          >
            {parts.map(([key, value]) => (
              <span
                key={key}
                style={{...colourStyle(categories.colours[key]), flexGrow: value}}
                onPointerEnter={event => {
                  if (event.pointerType === 'mouse') setHovered(key);
                }}
                // A tap shows it on a phone, and hides it again.
                onClick={() => setHovered(shown => (shown === key ? null : key))}
              >
                {/* Shown only when the part is wide enough for it (see .spend-strip-icon). */}
                <span className="spend-strip-icon" aria-hidden="true">
                  {categories.byKey[key]?.icon}
                </span>
              </span>
            ))}
          </div>
          {hovered && (
            <ChartTip
              className="spend-tip"
              edge={tipMiddle < 12 ? 'start' : tipMiddle > 88 ? 'end' : null}
              left={`${tipMiddle}%`}
            >
              <strong>
                {categories.byKey[hovered]?.icon} {labelOf(hovered)}
              </strong>
              <span>
                {money(tipValue, currency)} · {Math.round((tipValue / stripTotal) * 100)}% of the spending
              </span>
            </ChartTip>
          )}
        </div>
      )}
    </div>
  );
}
