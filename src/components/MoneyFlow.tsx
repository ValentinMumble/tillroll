import {useState} from 'react';
import type {Categories} from '../categories';
import {money} from '../format';
import {compactPeriodLabel, type Grain, periodLabel} from '../periods';
import {type Report, usualMoneyIn, waitingForPay} from '../report';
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
  /** How far back its columns go, shared with the month chart (see ChartSpan). */
  span: number;
  onSpan: (span: number) => void;
}

/**
 * Money in and out: what was kept, with its share of what came in. For a month or a year, where it went (see FlowChart,
 * which names what came in, each category and savings); for all time, a money list: what came in (pay, money from
 * others; not refunds or moves between one's own accounts), what was spent, what went to savings and what is left. Each
 * figure once. Under it, what each of the chart's periods kept: a bar up, or down when the period spent more than came
 * in, its tooltip a money list too.
 */
export function MoneyFlow({report, grain, currency, categories, toSavings, span, onSpan}: Props) {
  // The kept column under the pointer (or tapped), with a tooltip like the month chart's.
  const [hoveredKept, setHoveredKept] = useState<number | null>(null);
  const {moneyIn, total: spent} = report.current;
  const columns = report.series.map(item => ({...item, kept: item.moneyIn - item.total}));
  if (grain === 'week' || columns.every(item => item.moneyIn < 0.5)) return null;
  const kept = moneyIn - spent;
  // Where it went, for a month or a year that had money in.
  const showFlow = grain !== 'all' && moneyIn >= 0.5;
  const top = Math.max(1, ...columns.map(item => Math.abs(item.kept)));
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
        aria-label="What each period kept, or spent beyond what came in"
        onPointerLeave={() => setHoveredKept(null)}
      >
        {columns.map((item, index) => (
          <span
            key={item.period}
            className={`flow-column${item.period === report.period ? ' is-marked' : ''}${item.partial ? ' is-partial' : ''}`}
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHoveredKept(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHoveredKept(shown => (shown === index ? null : index))}
          >
            <span className="flow-half">
              {item.kept > 0 && <span className="flow-bar is-kept" style={{height: `${(item.kept / top) * 100}%`}} />}
              {hoveredKept === index && (
                <ChartTip
                  className="ledger-tip"
                  column={index}
                  columns={columns.length}
                  bottom={`calc(${item.kept > 0 ? (item.kept / top) * 100 : 0}% + 8px)`}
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
                </ChartTip>
              )}
            </span>
            <span className="flow-half is-below">
              {item.kept < 0 && <span className="flow-bar is-short" style={{height: `${(-item.kept / top) * 100}%`}} />}
            </span>
            {/* Every third label, counted back from the last one, so the last never runs into another. */}
            <span className="flow-label">
              {(columns.length - 1 - index) % 3 === 0 ? compactPeriodLabel(item.period, report.chartGrain) : ''}
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}
