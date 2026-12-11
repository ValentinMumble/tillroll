import {useState} from 'react';
import type {Categories} from '../categories';
import {money} from '../format';
import {compactPeriodLabel, type Grain, periodEnd, periodLabel, periodStart} from '../periods';
import {type Report, usualMoneyIn, waitingForPay} from '../report';
import {countsAsSaved, type SavingsAccount} from '../savings';
import {ChartSpan} from './ChartSpan';
import {ChartTip} from './ChartTip';
import {FlowChart} from './FlowChart';
import {LedgerRow} from './Ledger';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  categories: Categories;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
  /** The savings accounts, with the payments that moved money to and from them: each column's share of what it kept. */
  savings: SavingsAccount[];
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
 */
export function MoneyFlow({report, grain, currency, categories, toSavings, savings, span, onSpan}: Props) {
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
    return {...item, kept, saved, bank: kept - saved, parts};
  });
  if (grain === 'week' || columns.every(item => item.moneyIn < 0.5)) return null;
  const kept = moneyIn - spent;
  // Where it went, for a month or a year that had money in.
  const showFlow = grain !== 'all' && moneyIn >= 0.5;
  const up = (item: (typeof columns)[number]) => Math.max(item.saved, 0) + Math.max(item.bank, 0);
  const down = (item: (typeof columns)[number]) => Math.max(-item.saved, 0) + Math.max(-item.bank, 0);
  const top = Math.max(1, ...columns.map(item => Math.max(up(item), down(item))));
  const height = (value: number) => `${(Math.abs(value) / top) * 100}%`;
  const anySaved = columns.some(item => Math.abs(item.saved) >= 0.5);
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
            label={kept - toSavings < 0 ? 'Short' : 'Left'}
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
      <p className="chart-caption">
        Kept, {report.chartGrain === 'year' ? 'year' : 'month'} by {report.chartGrain === 'year' ? 'year' : 'month'}
      </p>
      <div
        className="flow-chart"
        role="img"
        aria-label="What each period kept, or spent beyond what came in, and how much of it went to savings"
        onPointerLeave={() => setHoveredKept(null)}
      >
        {columns.map((item, index) => (
          <span
            key={item.period}
            className={`flow-column${item.period === report.period ? ' is-marked' : ''}${item.partial ? ' is-partial' : ''}${hoveredKept === index ? ' is-hovered' : ''}`}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHoveredKept(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHoveredKept(shown => (shown === index ? null : index))}
          >
            <span className="flow-half">
              {item.bank >= 0.5 && <span className="flow-bar is-kept" style={{height: height(item.bank)}} />}
              {item.saved >= 0.5 && <span className="flow-bar is-saved" style={{height: height(item.saved)}} />}
              {hoveredKept === index && (
                <ChartTip
                  className="ledger-tip"
                  column={index}
                  columns={columns.length}
                  bottom={`calc(${height(up(item))} + 8px)`}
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
                  {Math.abs(item.saved) >= 0.5 && (
                    <>
                      <LedgerRow
                        label={item.saved > 0 ? 'To savings' : 'Taken from savings'}
                        value={money(Math.abs(item.saved), currency)}
                        swatch="saved"
                        note={item.parts
                          .map(part =>
                            item.parts.length === 1
                              ? part.name
                              : `${part.name} ${part.net < 0 ? '−' : ''}${money(Math.abs(part.net), currency)}`,
                          )
                          .join(' · ')}
                      />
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
              {item.saved <= -0.5 && <span className="flow-bar is-taken" style={{height: height(item.saved)}} />}
              {item.bank <= -0.5 && <span className="flow-bar is-short" style={{height: height(item.bank)}} />}
            </span>
            {/* Every third label, counted back from the last one, so the last never runs into another. */}
            <span className="flow-label">
              {(columns.length - 1 - index) % 3 === 0 ? compactPeriodLabel(item.period, report.chartGrain) : ''}
            </span>
          </span>
        ))}
      </div>
      {anySaved && (
        <div className="chart-keys">
          <p className="chart-key">
            <span className="chart-key-swatch is-saved" aria-hidden="true" />
            To savings
          </p>
          <p className="chart-key">
            <span className="chart-key-swatch is-kept" aria-hidden="true" />
            Left in the bank
          </p>
        </div>
      )}
    </section>
  );
}
