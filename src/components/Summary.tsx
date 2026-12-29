import type {CSSProperties, ReactNode} from 'react';
import {money} from '../format';
import {type Grain, periodLabel, shiftPeriod} from '../periods';
import {type Report, timeAndMoney, waitingForPay} from '../report';
import {goalMet, putAsideSplit} from '../savings';
import {Delta} from './Delta';
import {PaceCompare} from './PaceCompare';
import {LedgerRow} from './Ledger';
import {LevelMeter} from './LevelMeter';
import {PaceReels} from './PaceReels';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
  /** Shows the payments money in adds up. */
  onMoneyIn: () => void;
  /** The month's savings goal, if any: its savings line says how it does against it. */
  savingsGoal?: number | null;
  /** The income tax to put aside for the period, when pay took none (see taxPutAsideBy); 0 otherwise. */
  incomeTax?: number;
  /** The most lines and small headings the money list has in any period of this length: room is kept for them. */
  room?: {lines: number; heads: number};
  /** The banks' balances (see Balances), beside the total on a wide screen, at the end on a phone. */
  balances?: ReactNode;
  /** New payments are on their way: the level columns jump about meanwhile. */
  isSyncing?: boolean;
}

/**
 * The receipt, on a black screen: what the period kept of what came in, very large, with the two as level columns
 * beside it (see LevelMeter), then what it comes from side by side (money in, what was spent and how it compares) and a list of what follows it, each figure once: what went to
 * savings, and what that left in the bank. Under it, apart, what to put aside: the savings goal and, last as it comes
 * and goes, the income tax pay took none of, each ticked once what went to savings covers it. The list keeps room for
 * the most lines it can have, so nothing under it moves from one period to the next. Then the spending day by day against the period
 * before's, and two tape reels (time against money), or one grey line with the day when there are none. The balances beside; the biggest categories are the knobs under it. While a period still waits for its pay (or nothing came in), what it kept means nothing yet: the large number is
 * what it cost, and nothing is left to count.
 */
export function Summary({
  report,
  grain,
  currency,
  toSavings,
  onMoneyIn,
  savingsGoal = null,
  incomeTax = 0,
  room = {lines: 0, heads: 0},
  balances,
  isSyncing = false,
}: Props) {
  const {current, baseline, ongoing} = report;
  const pace = report.pace;
  const left = pace ? pace.days - pace.spent.length : 0;
  // What the period kept of what came in (Money in and out's figure), or spent beyond it.
  const kept = current.moneyIn - current.total;
  const showKept = current.moneyIn >= 0.5 && !waitingForPay(report);
  // Moves to savings are not spending, so what was kept holds them: what stays in the bank is the rest (less than
  // nothing: the bank paid for some of them). The income tax pay did not take and the savings goal are what to put
  // aside, not more money out; the goal comes on top of the tax.
  const moved = Math.abs(toSavings) >= 0.5;
  const tax = incomeTax >= 0.5 ? incomeTax : 0;
  const targets = tax > 0 || savingsGoal !== null;
  // The tax comes first from what stayed in the bank (none while the period waits for its pay), then from savings.
  const split = putAsideSplit(showKept ? kept : toSavings, toSavings, tax);
  // Shown with the savings line, even when nothing moved, so the list keeps its lines from one period to the next.
  const leftOver = showKept && (moved || targets) ? kept - toSavings : null;
  // What was sold and put in a category lowers what was spent, so it is not in the money in: a line under it says so.
  const sold = report.sales.reduce((sum, row) => sum + row.amount, 0);
  const spentWords = ongoing ? 'Spent so far' : 'Spent';
  const reels = Boolean(pace && timeAndMoney(pace, ongoing, grain, currency).whole);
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
  const moneyInLink = (words: string) => (
    <button
      type="button"
      className="figure-link"
      title={
        sold >= 0.5
          ? `Show the payments it adds up. The ${money(sold, currency)} of sales are taken off what you spent instead`
          : 'Show the payments it adds up'
      }
      onClick={onMoneyIn}
    >
      {words} <span aria-hidden="true">→</span>
    </button>
  );
  // What follows what was kept: savings and what stayed in the bank, then, apart, what to put aside.
  const after = (
    <>
      {(moved || targets) && (
        <LedgerRow
          label={toSavings < 0 ? 'Taken from savings' : 'To savings'}
          value={moved ? `${toSavings < 0 ? '+' : '−'}${money(Math.abs(toSavings), currency)}` : money(0, currency)}
        />
      )}
      {leftOver !== null && (
        <LedgerRow
          label={leftOver < 0 ? 'Taken from the bank' : 'Left in the bank'}
          value={`${leftOver <= -0.5 ? '−' : ''}${money(Math.abs(leftOver), currency)}`}
          balance={leftOver}
          total
        />
      )}
      {targets && <p className="ledger-head">Put aside</p>}
      {savingsGoal !== null && (
        <Target label="Savings goal" amount={savingsGoal} done={split.towardGoal} currency={currency} />
      )}
      {/* Last: it comes and goes from one month to the next, and the goal stays in its place. */}
      {tax > 0 && <Target label="Income tax" amount={tax} done={split.taxCovered} currency={currency} />}
    </>
  );
  // This period's spending day by day against the one before's, small beside the large number; a period over is drawn
  // whole, its tooltip naming both ("Nov", "Oct").
  const word = grain === 'week' ? 'week' : grain === 'year' ? 'year' : 'month';
  const names = ongoing
    ? {now: `This ${word}`, before: `Last ${word}`}
    : {
        now: periodLabel(report.period, grain, true),
        before: periodLabel(shiftPeriod(report.period, grain, -1), grain, true),
      };
  const compare = pace && <PaceCompare pace={pace} currency={currency} names={names} ongoing={ongoing} />;
  return (
    <div className="summary" style={{'--lines': room.lines, '--heads': room.heads} as CSSProperties}>
      <div className="summary-main">
        {showKept ? (
          <>
            {/* The period is in the bar above: the eyebrow only says what the number is. */}
            <p className="eyebrow">{kept < 0 ? 'Spent beyond money in' : ongoing ? 'Kept so far' : 'Kept'}</p>
            {/* The number and its lines on the left; the small chart beside them, as tall. */}
            <div className="summary-top">
              <div className="summary-figures">
                <div className="summary-number">
                  <Hero value={`${kept < 0 ? '−' : ''}${money(Math.abs(kept), currency)}`} />
                  <LevelMeter moneyIn={current.moneyIn} spent={current.total} isSyncing={isSyncing} />
                </div>
                <dl className="screen-pair">
                  <div className="is-linked">
                    <dt>{moneyInLink('Money in')}</dt>
                    <dd className="is-in">{money(current.moneyIn, currency)}</dd>
                    {sold >= 0.5 && (
                      <dd className="screen-note">
                        +{money(sold, currency)} of sales
                        <span className="visually-hidden">, taken off what you spent</span>
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt>{spentWords}</dt>
                    <dd>{`${current.total < 0 ? '+' : ''}${money(Math.abs(current.total), currency)}`}</dd>
                    {comparison && <dd className="screen-note">{comparison}</dd>}
                  </div>
                </dl>
                {(moved || targets) && <div className="ledger summary-ledger">{after}</div>}
              </div>
              {compare}
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">{spentWords}</p>
            <div className="summary-top">
              <div className="summary-figures">
                <div className="summary-number">
                  <Hero value={money(current.total, currency)} />
                </div>
                {comparison && <p className="summary-note">{comparison}</p>}
                {(current.moneyIn >= 0.5 || moved || targets) && (
                  <div className="ledger summary-ledger">
                    {current.moneyIn >= 0.5 && (
                      <LedgerRow
                        label={moneyInLink(ongoing ? 'Money in so far' : 'Money in')}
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
        {/* The reels count the days: this line only when there are none. */}
        {ongoing && pace && !reels && (
          <p className="summary-pace">
            Day {pace.spent.length} of {pace.days} ·{' '}
            {left === 0 ? 'the last day' : left === 1 ? '1 day left' : `${left} days left`}
          </p>
        )}
        {pace && <PaceReels pace={pace} ongoing={ongoing} grain={grain} currency={currency} />}
      </div>
      {balances}
    </div>
  );
}

/** The large figure, as large as its length lets it be on one line (see .hero). */
function Hero({value}: {value: string}) {
  return (
    <div className="hero-room">
      <p className="hero" style={{'--digits': value.length} as CSSProperties}>
        {value}
      </p>
    </div>
  );
}

/**
 * Something to put aside, against what covers it (see putAsideSplit), on one line: ✓ and its amount once covered, else
 * ✗ and how far it got ("€800 of €1,200").
 */
function Target({label, amount, done, currency}: {label: string; amount: number; done: number; currency: string}) {
  const met = goalMet(done, amount);
  return (
    <LedgerRow
      label={
        <>
          <span className={`target-mark ${met ? 'is-met' : 'is-missed'}`} aria-hidden="true">
            {met ? '✓' : '✗'}
          </span>
          {label}
          <span className="visually-hidden">{met ? ', put aside' : ', not yet put aside'}</span>
        </>
      }
      value={
        met
          ? money(amount, currency)
          : `${done < -0.5 ? '−' : ''}${money(Math.abs(done), currency)} of ${money(amount, currency)}`
      }
    />
  );
}
