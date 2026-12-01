import {type CSSProperties, useState} from 'react';
import {BANKS, bankLetter} from '../banks';
import {money} from '../format';
import {ChartTip} from './ChartTip';
import {BankBadge} from './BankBadge';

/** One place money is: a bank's accounts together, or a savings account. */
export interface WorthPart {
  key: string;
  name: string;
  /** The bank's letter before the name, when known. */
  bank: string | null;
  amount: number;
  /** Worked out from a value typed and the payments since (≈). */
  estimated: boolean;
  /** Where the amount comes from ("Balance on 1 Dec 2026"), in its tooltip and on hover in the list. */
  detail: string;
}

/** A month's end: what was in the bank and in savings. */
export interface WorthMonth {
  /** Its name in the tooltip ("November 2026") and under its column, every few months. */
  title: string;
  label: string;
  bank: number;
  savings: number;
}

/**
 * Each part's colour: the bank's blue or the savings' gold, a lighter shade for each next part of its side, in the
 * order the sides list them (not by amount), so a part keeps its colour when another outgrows it.
 */
function shade(side: 'bank' | 'savings', index: number) {
  const base = side === 'bank' ? 'var(--bar)' : 'var(--saved)';
  return `color-mix(in srgb, ${base} ${Math.max(45, 100 - index * 25)}%, var(--surface))`;
}

const share = (amount: number, total: number) => (total > 0 ? Math.round((Math.max(0, amount) / total) * 100) : 0);

/**
 * Where the money is: one bar split by part, the bank's in blue and the savings' in gold, each part with a tooltip,
 * then the two sides with their total and share, and each part with its amount and share.
 */
export function WorthSplit({bank, savings, currency}: {bank: WorthPart[]; savings: WorthPart[]; currency: string}) {
  // The part under the pointer (or tapped), with a tooltip like the charts'.
  const [hovered, setHovered] = useState<string | null>(null);
  const sides = [
    {side: 'bank' as const, title: 'In the bank', parts: bank},
    {side: 'savings' as const, title: 'In savings', parts: savings},
  ].filter(item => item.parts.length > 0);
  const whole = [...bank, ...savings].reduce((sum, part) => sum + Math.max(0, part.amount), 0);
  if (whole <= 0) return null;
  // The parts drawn, in order, each with the middle of its stretch of the bar, in percent, for its tooltip.
  let before = 0;
  const drawn = sides.flatMap(({side, title, parts}) =>
    parts
      .map((part, index) => ({part, side: title, kind: side, colour: shade(side, index)}))
      .filter(({part}) => part.amount > 0)
      .map(item => {
        const middle = ((before + item.part.amount / 2) / whole) * 100;
        before += item.part.amount;
        return {...item, middle};
      }),
  );
  const tipped = drawn.find(item => item.part.key === hovered);
  return (
    <div className="worth-split">
      <div className="worth-bar-wrap" onPointerLeave={() => setHovered(null)}>
        {/* The lists under it say it all: the bar and its tooltips are for the eye. */}
        <div className="worth-bar" aria-hidden="true">
          {drawn.map(({part, kind, colour}) => (
            <span
              key={part.key}
              className={`worth-bar-part is-${kind}${hovered === part.key ? ' is-hovered' : ''}`}
              style={{flexGrow: part.amount, '--part': colour} as CSSProperties}
              onPointerEnter={event => {
                if (event.pointerType === 'mouse') setHovered(part.key);
              }}
              // A tap shows it on a phone, and hides it again.
              onClick={() => setHovered(shown => (shown === part.key ? null : part.key))}
            >
              {/* Its bank's letter, as its badge shows it, hidden where the part is too narrow for it. */}
              {part.bank && (
                <span className={`worth-bar-initial bank-badge is-${BANKS[part.bank]?.tone ?? 'other'}`}>
                  {bankLetter(part.bank)}
                </span>
              )}
            </span>
          ))}
        </div>
        {tipped && (
          <ChartTip
            edge={tipped.middle < 15 ? 'start' : tipped.middle > 85 ? 'end' : null}
            left={`${tipped.middle}%`}
            bottom="calc(100% + 6px)"
          >
            <strong>{tipped.part.name}</strong>
            <span>
              {tipped.part.estimated && '≈ '}
              {money(tipped.part.amount, currency, true)} · {share(tipped.part.amount, whole)}% of it all
            </span>
            <span>{tipped.side}</span>
            <span>{tipped.part.detail}</span>
          </ChartTip>
        )}
      </div>
      <div className="worth-sides">
        {sides.map(({side, title, parts}) => {
          const total = parts.reduce((sum, part) => sum + part.amount, 0);
          return (
            <section key={side} className="worth-side" aria-label={title}>
              <h3 className="worth-side-head">
                <span>{title}</span>
                <span className="worth-amount">
                  {money(total, currency)} <span className="muted">· {share(total, whole)}%</span>
                </span>
              </h3>
              <ul className="worth-parts">
                {parts.map((part, index) => (
                  <li key={part.key} title={`${money(part.amount, currency, true)}: ${part.detail}`}>
                    <span className="worth-dot" style={{'--part': shade(side, index)} as CSSProperties} />
                    {part.bank && <BankBadge bank={part.bank} />}
                    <span className="worth-name">{part.name}</span>
                    <span className={`worth-amount${part.amount < 0 ? ' is-negative' : ''}`}>
                      {part.estimated && '≈ '}
                      {money(part.amount, currency)} <span className="muted">· {share(part.amount, whole)}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The net worth at each month's end, each column the bank's money (blue) with the savings (gold) on top, 2px apart, on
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
