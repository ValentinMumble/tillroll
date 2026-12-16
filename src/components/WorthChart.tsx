import {useState} from 'react';
import {money} from '../format';
import {ChartTip} from './ChartTip';

/** A month's end: what was in the bank and in savings. */
export interface WorthMonth {
  /** Its name in the tooltip ("November 2026") and under its column, every few months. */
  title: string;
  label: string;
  bank: number;
  savings: number;
}

/**
 * The net worth at each month's end, each column the bank's money (grey) with the savings (green) on top, 2px apart, on
 * one scale; the biggest says its total. A side under nothing (an overdraft) draws nothing: its tooltip says it.
 */
export function WorthChart({months, currency}: {months: WorthMonth[]; currency: string}) {
  // The column under the pointer (or tapped), with a tooltip like the month chart's.
  const [hovered, setHovered] = useState<number | null>(null);
  const totals = months.map(month => Math.max(0, month.bank) + Math.max(0, month.savings));
  const top = Math.max(1, ...totals);
  const best = totals.indexOf(Math.max(...totals));
  const hasSavings = months.some(month => month.savings > 0);
  return (
    <figure className="stat-bars worth-chart" aria-label="Net worth at each month's end">
      <div className="stat-bars-plot" onPointerLeave={() => setHovered(null)}>
        {months.map((month, index) => (
          <div
            key={month.title}
            className="stat-bar"
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHovered(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHovered(shown => (shown === index ? null : index))}
          >
            <span className="stat-bar-value">{index === best ? money(month.bank + month.savings, currency) : ''}</span>
            <span className="worth-stack" style={{height: `${(totals[index] / top) * 100}%`}}>
              {month.savings > 0 && <span className="worth-stack-savings" style={{flexGrow: month.savings}} />}
              {month.bank > 0 && <span className="worth-stack-bank" style={{flexGrow: month.bank}} />}
            </span>
            <span className="stat-bar-label">{month.label}</span>
            {hovered === index && (
              // Above the column: past the label row under it and the column's own height in the plot row.
              <ChartTip
                column={index}
                columns={months.length}
                bottom={`calc(24px + (100% - 34px) * ${totals[index] / top})`}
              >
                <strong>{month.title}</strong>
                <span>{money(month.bank + month.savings, currency)}</span>
                <span>In the bank {money(month.bank, currency)}</span>
                {hasSavings && <span>In savings {money(month.savings, currency)}</span>}
              </ChartTip>
            )}
          </div>
        ))}
      </div>
      {hasSavings && (
        <div className="chart-keys">
          <p className="chart-key">
            <span className="chart-key-swatch is-bank" aria-hidden="true" />
            In the bank
          </p>
          <p className="chart-key">
            <span className="chart-key-swatch is-saved" aria-hidden="true" />
            In savings
          </p>
        </div>
      )}
    </figure>
  );
}
