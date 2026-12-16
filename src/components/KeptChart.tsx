import {type ReactNode, useState} from 'react';
import {compactMoney, money} from '../format';
import {type Grain, MONTHS, periodEnd, periodLabel, periodStart, shortMonth, today} from '../periods';
import type {Report} from '../report';
import {goalFor, goalMet, goalWords, putAsideSplit, type SavingsAccount, savedParts} from '../savings';
import type {SavingsGoals} from '../types';
import {ChartSpan} from './ChartSpan';
import {ChartTip} from './ChartTip';
import {GoalRing} from './GoalRing';
import {LedgerRow} from './Ledger';
import {WithNames} from './Name';
import {SavingsGoal} from './SavingsGoal';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  /** The savings accounts, with the payments that moved money to and from them: each column's share of what it kept. */
  savings: SavingsAccount[];
  /** How much to put in savings each month, by the month it starts, and its change (see SavingsGoal). */
  savingsGoals: SavingsGoals;
  /** The income tax a month puts aside (see taxPutAsideBy): its savings goal comes on top of it. */
  taxFor: (month: string) => number;
  onSavingsGoal: (month: string, amount: number | null) => void;
  /** How far back its columns go, shared with the month chart (see ChartSpan). */
  span: number;
  onSpan: (span: number) => void;
  /** Under the chart: how the year stands against its goals (see GoalLine). */
  children?: ReactNode;
}

/**
 * What each month (or year) kept: one bar each, green up, or orange down when it spent more than came in, on one scale
 * with each side as tall as its biggest bar needs, and the amount under it in short ("€1.5K", "−€312"). Under a month
 * with a savings goal, a ring filled by how much of it went to savings. Its tooltip is a money list: what came in, what
 * was spent, what was kept, and where that went (savings, account by account, and the bank). Past a year of columns only
 * the labelled ones say their amount, so they never run into each other.
 */
export function KeptChart({
  report,
  grain,
  currency,
  savings,
  savingsGoals,
  taxFor,
  onSavingsGoal,
  span,
  onSpan,
  children,
}: Props) {
  // The column under the pointer (or tapped), with a tooltip like the month chart's.
  const [hovered, setHovered] = useState<number | null>(null);
  if (grain === 'week' || report.series.every(item => item.moneyIn < 0.5)) return null;
  const isMonths = report.chartGrain === 'month';
  const columns = report.series.map(item => {
    const from = periodStart(item.period, report.chartGrain);
    const to = periodEnd(item.period, report.chartGrain);
    // What went to each savings account in the period, less what came back, without the moves ignored by hand.
    const parts = savedParts(savings, from, to);
    const kept = item.moneyIn - item.total;
    const saved = parts.reduce((sum, part) => sum + part.net, 0);
    // A month's savings goal (none for a year: the goal is a month's), on top of the income tax it puts aside: the part
    // of the tax what stayed in the bank did not cover comes out of the savings first (see putAsideSplit).
    const goal = isMonths ? goalFor(savingsGoals, item.period) : null;
    const {towardGoal} = putAsideSplit(kept, saved, goal !== null ? taxFor(item.period) : 0);
    return {...item, kept, saved, bank: kept - saved, parts, goal, towardGoal};
  });
  const highest = Math.max(0, ...columns.map(item => item.kept));
  const lowest = Math.max(0, ...columns.map(item => -item.kept));
  const rows = highest + lowest < 0.5 ? '1fr 0fr' : `minmax(0, ${highest}fr) minmax(0, ${lowest}fr)`;
  const height = (value: number, side: number) => `${(Math.abs(value) / Math.max(side, 1)) * 100}%`;
  const anyGoal = columns.some(item => item.goal !== null);
  // A year of columns at most: each has its label and its amount; past it every third, counted back from the last one.
  const isShort = columns.length <= 13;
  const labelled = (index: number) => isShort || (columns.length - 1 - index) % 3 === 0;
  const label = (period: string) =>
    !isMonths ? period : isShort ? MONTHS[Number(period.slice(5)) - 1] : shortMonth(period);
  const total = columns.reduce((sum, item) => sum + item.kept, 0);
  const unit = isMonths ? 'month' : 'year';
  return (
    <section className="card kept">
      <header className="card-head">
        <h2>Each {unit}</h2>
        <span className={`view-total ${total >= 0 ? 'is-up-good' : 'is-down-bad'}`}>
          {total >= 0 ? '+' : '−'}
          {money(Math.abs(total), currency)}
        </span>
        <span className="hint">
          {total >= 0 ? 'kept' : 'short'} over {columns.length} {unit}
          {columns.length === 1 ? '' : 's'}
        </span>
        <ChartSpan grain={report.chartGrain} span={span} onChange={onSpan} />
        <SavingsGoal goals={savingsGoals} thisMonth={today().slice(0, 7)} currency={currency} onSave={onSavingsGoal} />
      </header>
      <div
        className={`flow-chart${columns.length > 8 && isShort ? ' is-dense' : ''}${columns.length > 26 ? ' is-long' : ''}${anyGoal ? ' has-goals' : ''}`}
        aria-hidden="true"
        onPointerLeave={() => setHovered(null)}
      >
        {columns.map((item, index) => (
          <span
            key={item.period}
            className={`flow-column${item.period === report.period ? ' is-marked' : ''}${item.partial ? ' is-partial' : ''}${hovered === index ? ' is-hovered' : ''}`}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHovered(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHovered(shown => (shown === index ? null : index))}
          >
            <span className="flow-plot" style={{gridTemplateRows: rows}}>
              <span className="flow-half">
                {item.kept >= 0.5 && <span className="flow-bar is-kept" style={{height: height(item.kept, highest)}} />}
                {hovered === index && (
                  <ChartTip
                    className="ledger-tip"
                    column={index}
                    columns={columns.length}
                    bottom={`calc(${height(Math.max(item.kept, 0), highest)} + 8px)`}
                  >
                    <strong>{periodLabel(item.period, report.chartGrain)}</strong>
                    <LedgerRow
                      label={item.partial === 'ongoing' ? 'Came in so far' : 'Came in'}
                      value={money(item.moneyIn, currency)}
                    />
                    <LedgerRow label="Spent" value={`−${money(item.total, currency)}`} />
                    <LedgerRow
                      label={item.kept >= 0 ? 'Kept' : 'Short'}
                      value={money(Math.abs(item.kept), currency)}
                      total
                      note={
                        item.moneyIn >= 0.5 && item.kept > 0
                          ? `${Math.round((item.kept / item.moneyIn) * 100)}% of what came in`
                          : undefined
                      }
                    />
                    {(Math.abs(item.saved) >= 0.5 || item.goal !== null) && (
                      <LedgerRow
                        label={item.saved > -0.5 ? 'To savings' : 'Taken from savings'}
                        value={money(Math.abs(item.saved), currency)}
                        note={
                          <WithNames
                            text={[
                              ...item.parts.map(part =>
                                item.parts.length === 1
                                  ? part.name
                                  : `${part.name} ${part.net < 0 ? '−' : ''}${money(Math.abs(part.net), currency)}`,
                              ),
                              item.goal !== null ? goalWords(item.towardGoal, item.goal, currency) : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                            names={item.parts.map(part => part.name)}
                          />
                        }
                      />
                    )}
                    {Math.abs(item.saved) >= 0.5 && (
                      <LedgerRow
                        label={item.bank >= 0 ? 'Left in the bank' : 'Taken from the bank'}
                        value={`${item.bank <= -0.5 ? '−' : ''}${money(Math.abs(item.bank), currency)}`}
                      />
                    )}
                  </ChartTip>
                )}
              </span>
              <span className="flow-half is-below">
                {item.kept <= -0.5 && (
                  <span className="flow-bar is-short" style={{height: height(item.kept, lowest)}} />
                )}
              </span>
            </span>
            <span className="flow-amount">
              {labelled(index) && Math.abs(item.kept) >= 0.5
                ? `${item.kept < 0 ? '−' : ''}${compactMoney(Math.round(Math.abs(item.kept)), currency)}`
                : ''}
            </span>
            {anyGoal && (
              <span className="flow-goal">
                {item.goal !== null && (
                  <GoalRing share={item.towardGoal / item.goal} met={goalMet(item.towardGoal, item.goal)} />
                )}
              </span>
            )}
            <span className="flow-label">{labelled(index) ? label(item.period) : ''}</span>
          </span>
        ))}
      </div>
      {/* The same in words, for a screen reader. */}
      <ul className="visually-hidden">
        {columns.map(item => (
          <li key={item.period}>
            {periodLabel(item.period, report.chartGrain)}: {item.kept >= 0 ? 'kept' : 'short by'}{' '}
            {money(Math.abs(item.kept), currency)}
            {item.goal !== null && `, ${goalWords(item.towardGoal, item.goal, currency)}`}
            {item.partial === 'ongoing' ? ', so far' : ''}
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
