import type {Categories} from '../categories';
import {money} from '../format';
import {type Grain, periodLabel, periodOf, today} from '../periods';
import {type Report, usualMoneyIn, waitingForPay} from '../report';
import {FlowChart} from './FlowChart';
import {LedgerRow} from './Ledger';

interface Props {
  report: Report;
  grain: Grain;
  currency: string;
  categories: Categories;
  /** What the period put in savings accounts, less what it took back. */
  toSavings: number;
}

/**
 * Money in and out of the period: what was kept, with its share of what came in. For a month or a year, where it went
 * (see FlowChart, which names what came in, each category and savings); for all time, a money list: what came in (pay,
 * money from others; not refunds or moves between one's own accounts), what was spent, what went to savings and what is
 * left. Each figure once.
 */
export function MoneyFlow({report, grain, currency, categories, toSavings}: Props) {
  if (grain === 'week' || report.series.every(item => item.moneyIn < 0.5)) return null;
  const {moneyIn, total: spent} = report.current;
  const kept = moneyIn - spent;
  // Where it went, for a month or a year that had money in.
  const showFlow = grain !== 'all' && moneyIn >= 0.5;
  const usualIn = usualMoneyIn(report);
  const waiting = waitingForPay(report);
  const isNow = report.period === periodOf(today(), grain);
  const title =
    grain === 'all'
      ? 'All time'
      : isNow
        ? grain === 'year'
          ? 'This year'
          : 'This month'
        : periodLabel(report.period, grain);
  return (
    <section className="card flow">
      <header className="card-head">
        <h2>{title}</h2>
        <span className={`view-total${waiting ? '' : kept >= 0 ? ' is-up-good' : ' is-down-bad'}`}>
          {kept >= 0 ? '+' : '−'}
          {money(Math.abs(kept), currency)}
        </span>
        <span className="hint">
          {waiting
            ? `so far: about ${money(usualIn, currency)} usually comes in, not yet this time`
            : moneyIn < 0.5
              ? 'nothing came in'
              : kept >= 0
                ? `kept, ${Math.round((kept / moneyIn) * 100)}% of what came in`
                : 'spent beyond what came in'}
        </span>
      </header>
      {/* The flow names each of these with its amount: they stand alone only where there is no flow (all time). */}
      {showFlow ? (
        <FlowChart
          moneyIn={moneyIn}
          pay={report.series.find(item => item.period === report.period)?.pay ?? 0}
          spent={report.current.categories}
          toSavings={toSavings}
          currency={currency}
          categories={categories}
        />
      ) : (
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
            value={`${kept - toSavings <= -0.5 ? '−' : ''}${money(Math.abs(kept - toSavings), currency)}`}
            balance={kept - toSavings}
            total
          />
        </div>
      )}
    </section>
  );
}
