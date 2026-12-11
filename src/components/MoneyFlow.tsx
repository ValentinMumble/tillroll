import {useState} from 'react';
import type {Categories} from '../categories';
import {compactMoney, money} from '../format';
import {compactPeriodLabel, type Grain, periodEnd, periodLabel, periodStart, today} from '../periods';
import {type Report, usualMoneyIn, waitingForPay} from '../report';
import {countsAsSaved, goalFor, goalWords, putAsideSplit, type SavingsAccount} from '../savings';
import type {SavingsGoals} from '../types';
import {ChartSpan} from './ChartSpan';
import {ChartTip} from './ChartTip';
import {FlowChart} from './FlowChart';
import {LedgerRow} from './Ledger';
import {SavingsGoal} from './SavingsGoal';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  categories: Categories;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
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
}

/**
 * Money in and out: what was kept, with its share of what came in. For a month or a year, where it went (see FlowChart,
 * which names what came in, each category and savings); for all time, a money list: what came in (pay, money from
 * others; not refunds or moves between one's own accounts), what was spent, what went to savings and what is left. Each
 * figure once. Under it, what each of the chart's periods kept: a bar up, or down when the period spent more than came
 * in, its tooltip a money list too. What was kept went to savings or stayed in the bank: the savings' part in gold
 * against the middle line, the bank's beyond it (up when it grew, down when it paid for the savings or the spending).
 * Each side of the line is as tall as its biggest column needs. A line joins what each column kept, dot to dot. Under each column, what it kept in short, in whole
 * euros ("€1.5K", "−€312"): every column up to a year of them, then only the ones with a label, so they never run
 * into each other.
 */
export function MoneyFlow({
  report,
  grain,
  currency,
  categories,
  toSavings,
  savings,
  savingsGoals,
  taxFor,
  onSavingsGoal,
  span,
  onSpan,
}: Props) {
  // The kept column under the pointer (or tapped), with a tooltip like the month chart's.
  const [hoveredKept, setHoveredKept] = useState<number | null>(null);
  const {moneyIn, total: spent} = report.current;
  const columns = report.series.map(item => {
    const from = periodStart(item.period, report.chartGrain);
    const to = periodEnd(item.period, report.chartGrain);
    // What went to each savings account in the period, less what came back, without the moves ignored by hand.
    const parts = savings
      .map(account => ({
        name: account.name,
        net: account.moves
          .filter(row => countsAsSaved(row) && row.date >= from && row.date <= to)
          .reduce((sum, row) => sum - row.amount, 0),
      }))
      .filter(part => Math.abs(part.net) >= 0.5);
    const kept = item.moneyIn - item.total;
    const saved = parts.reduce((sum, part) => sum + part.net, 0);
    // A month's savings goal (none for a year: the goal is a month's), on top of the income tax it puts aside: the part
    // of the tax what stayed in the bank did not cover comes out of the savings first (see putAsideSplit).
    const goal = report.chartGrain === 'month' ? goalFor(savingsGoals, item.period) : null;
    const split = putAsideSplit(kept, saved, goal !== null ? taxFor(item.period) : 0);
    return {...item, kept, saved, bank: kept - saved, parts, goal, split};
  });
  if (grain === 'week' || columns.every(item => item.moneyIn < 0.5)) return null;
  const kept = moneyIn - spent;
  // Where it went, for a month or a year that had money in.
  const showFlow = grain !== 'all' && moneyIn >= 0.5;
  const up = (item: (typeof columns)[number]) => Math.max(item.saved, 0) + Math.max(item.bank, 0);
  const down = (item: (typeof columns)[number]) => Math.max(-item.saved, 0) + Math.max(-item.bank, 0);
  // One scale for both sides of the middle line: each side is as tall as its biggest column needs, so a year with a
  // small dip leaves no empty band under the line.
  const highest = Math.max(
    0,
    ...columns.map(item => Math.max(up(item), item.goal === null ? 0 : item.goal + item.split.fromSavings)),
  );
  const lowest = Math.max(0, ...columns.map(down));
  const rows =
    highest + lowest < 0.5 ? '1fr 0fr auto auto' : `minmax(0, ${highest}fr) minmax(0, ${lowest}fr) auto auto`;
  const above = (value: number) => `${(Math.abs(value) / Math.max(highest, 1)) * 100}%`;
  const below = (value: number) => `${(Math.abs(value) / Math.max(lowest, 1)) * 100}%`;
  // What each column kept, as a line across them on the bars' scale, under the middle line where a month spent more than
  // came in. A column still going (or only partly in the data) joins it dashed.
  const keptLine =
    highest + lowest >= 0.5
      ? columns.map((item, index) => ({
          period: item.period,
          x: ((index + 0.5) / columns.length) * 100,
          y: ((highest - item.kept) / (highest + lowest)) * 100,
          partial: Boolean(item.partial),
        }))
      : [];
  const anySaved = columns.some(item => Math.abs(item.saved) >= 0.5);
  const anyGoal = columns.some(item => item.goal !== null);
  // Every third label, counted back from the last one, so the last never runs into another.
  const labelled = (index: number) => (columns.length - 1 - index) % 3 === 0;
  const amountShown = (index: number) => columns.length <= 13 || labelled(index);
  const usualIn = usualMoneyIn(report);
  const waiting = waitingForPay(report);
  const words = grain === 'year' ? 'this year' : grain === 'all' ? 'over all time' : 'this month';
  return (
    <section className="card flow">
      <header className="card-head">
        <h2>Money in and out</h2>
        <span className={`view-total${waiting ? '' : kept >= 0 ? ' is-up-good' : ' is-down-bad'}`}>
          {kept >= 0 ? '+' : '−'}
          {money(Math.abs(kept), currency)}
        </span>
        <span className="hint">
          {waiting
            ? `so far ${words}: about ${money(usualIn, currency)} usually comes in, not yet this time`
            : moneyIn < 0.5
              ? `nothing came in ${words}`
              : kept >= 0
                ? `kept ${words}, ${Math.round((kept / moneyIn) * 100)}% of what came in`
                : `spent beyond what came in ${words}`}
        </span>
        <ChartSpan grain={report.chartGrain} span={span} onChange={onSpan} />
      </header>
      {/* The flow names each of these with its amount: they stand alone only where there is no flow (all time). */}
      {!showFlow && (
        <div className="ledger flow-ledger">
          <LedgerRow label="Came in" value={money(moneyIn, currency)} />
          <LedgerRow label="Spent" value={`−${money(spent, currency)}`} />
          {Math.abs(toSavings) >= 0.5 && (
            <LedgerRow
              label={toSavings < 0 ? 'Taken from savings' : 'To savings'}
              value={`${toSavings < 0 ? '+' : '−'}${money(Math.abs(toSavings), currency)}`}
            />
          )}
          <LedgerRow
            label={kept - toSavings < 0 ? 'Taken from the bank' : 'Left in the bank'}
            value={money(Math.abs(kept - toSavings), currency)}
            total
          />
        </div>
      )}
      {showFlow && (
        <FlowChart
          moneyIn={moneyIn}
          pay={report.series.find(item => item.period === report.period)?.pay ?? 0}
          spent={report.current.categories}
          toSavings={toSavings}
          currency={currency}
          categories={categories}
        />
      )}
      <div className="flow-caption">
        <p className="chart-caption">
          Kept, {report.chartGrain === 'year' ? 'year' : 'month'} by {report.chartGrain === 'year' ? 'year' : 'month'}
        </p>
        <SavingsGoal goals={savingsGoals} thisMonth={today().slice(0, 7)} currency={currency} onSave={onSavingsGoal} />
      </div>
      <div
        className={`flow-chart${columns.length > 8 && columns.length <= 13 ? ' is-dense' : ''}`}
        role="img"
        aria-label="What each period kept, or spent beyond what came in, and how much of it went to savings"
        onPointerLeave={() => setHoveredKept(null)}
      >
        {columns.map((item, index) => (
          <span
            key={item.period}
            className={`flow-column${item.period === report.period ? ' is-marked' : ''}${item.partial ? ' is-partial' : ''}${hoveredKept === index ? ' is-hovered' : ''}`}
            style={{gridTemplateRows: rows}}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHoveredKept(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHoveredKept(shown => (shown === index ? null : index))}
          >
            <span className="flow-half">
              {item.bank >= 0.5 && <span className="flow-bar is-kept" style={{height: above(item.bank)}} />}
              {item.saved >= 0.5 && <span className="flow-bar is-saved" style={{height: above(item.saved)}} />}
              {item.goal !== null && (
                <span className="flow-goal" style={{bottom: above(item.goal + item.split.fromSavings)}} />
              )}
              {hoveredKept === index && (
                <ChartTip
                  className="ledger-tip"
                  column={index}
                  columns={columns.length}
                  bottom={`calc(${above(up(item))} + 8px)`}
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
                      swatch="saved"
                      note={[
                        ...item.parts.map(part =>
                          item.parts.length === 1
                            ? part.name
                            : `${part.name} ${part.net < 0 ? '−' : ''}${money(Math.abs(part.net), currency)}`,
                        ),
                        item.goal !== null ? goalWords(item.split.towardGoal, item.goal, currency) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    />
                  )}
                  {Math.abs(item.saved) >= 0.5 && (
                    <>
                      <LedgerRow
                        label={item.bank >= 0 ? 'Left in the bank' : 'Taken from the bank'}
                        value={money(Math.abs(item.bank), currency)}
                        swatch={item.bank >= 0 ? 'kept' : 'short'}
                      />
                    </>
                  )}
                </ChartTip>
              )}
            </span>
            <span className="flow-half is-below">
              {item.saved <= -0.5 && <span className="flow-bar is-taken" style={{height: below(item.saved)}} />}
              {item.bank <= -0.5 && <span className="flow-bar is-short" style={{height: below(item.bank)}} />}
            </span>
            <span className="flow-amount">
              {amountShown(index) && Math.abs(item.kept) >= 0.5
                ? `${item.kept < 0 ? '−' : ''}${compactMoney(Math.round(Math.abs(item.kept)), currency)}`
                : ''}
            </span>
            <span className="flow-label">
              {labelled(index) ? compactPeriodLabel(item.period, report.chartGrain) : ''}
            </span>
          </span>
        ))}
        {keptLine.length > 1 && (
          <span className="flow-line" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {keptLine.slice(1).map((point, index) => {
                const from = keptLine[index];
                return (
                  <line
                    key={point.period}
                    className={from.partial || point.partial ? 'is-partial' : undefined}
                    x1={from.x}
                    y1={from.y}
                    x2={point.x}
                    y2={point.y}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            {keptLine.map((point, index) => (
              <span
                key={point.period}
                className={`flow-line-dot${hoveredKept === index ? ' is-hovered' : ''}`}
                style={{left: `${point.x}%`, top: `${point.y}%`}}
              />
            ))}
          </span>
        )}
      </div>
      {(keptLine.length > 1 || anySaved || anyGoal) && (
        <div className="chart-keys">
          {keptLine.length > 1 && (
            <p className="chart-key">
              <span className="chart-key-kept" aria-hidden="true" />
              Kept
            </p>
          )}
          {anyGoal && (
            <p className="chart-key">
              <span className="chart-key-goal" aria-hidden="true" />
              Savings goal
            </p>
          )}
          {anySaved && (
            <>
              <p className="chart-key">
                <span className="chart-key-swatch is-saved" aria-hidden="true" />
                To savings
              </p>
              <p className="chart-key">
                <span className="chart-key-swatch is-kept" aria-hidden="true" />
                Left in the bank
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
