import {type PointerEvent, useId, useState} from 'react';
import {type CareerYear, yearEstimate} from '../career';
import {eur, percent, WITHHELD_FROM} from '../careerText';
import {monotonePath} from '../curve';
import type {Payslip, TaxNotices, TaxRate} from '../types';
import {ChartTip} from './ChartTip';
import {LedgerRow} from './Ledger';

/** Room above the highest line, in percent of the height, so a line never runs along the top edge. */
const HEADROOM = 8;

/**
 * Each year's salary (gross, `--bar-strong`) and income tax (`--up`) as two lines on one scale, each over a fill fading
 * to nothing, like the overview's day by day: the tax reads as the share of the pay it is. The tax is the year's
 * notice's, else what pay took; the years taxed as a couple sit on a light band ("taxed together": their notice's tax
 * is the household's); the year still going without a notice ends the tax line dashed, at the estimate taxed alone
 * (see yearEstimate). A year under the pointer, or tapped, gets a guide, dots and a money list: the gross, the taxable
 * pay, the tax and its share of the taxable income (the notice's, benefits too, when it has one).
 */
export function SalaryTaxChart({
  years,
  payslips,
  taxNotices,
  taxRate,
}: {
  years: CareerYear[];
  payslips: Payslip[];
  taxNotices: TaxNotices;
  taxRate: TaxRate | null;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const estimate = yearEstimate(payslips, taxRate);
  const columns = years.map(year => {
    const notice = taxNotices[year.year];
    const estimated = !notice && estimate?.year === year.year;
    const tax = notice ? notice.tax : estimated ? (estimate?.tax ?? 0) : year.tax;
    const source = notice
      ? notice.joint
        ? 'the notice, for the two of you'
        : 'the notice'
      : estimated
        ? 'estimated, taxed alone'
        : year.year < WITHHELD_FROM
          ? 'no notice: paid apart'
          : 'taken from pay, no notice yet';
    // A notice's tax is on all the year's income (benefits too): its share is of the notice's taxable income.
    const base = notice && !notice.joint && notice.taxable ? notice.taxable : year.taxable;
    return {...year, tax, joint: Boolean(notice?.joint), estimated, source, base};
  });
  if (columns.length < 2) return null;
  const last = columns.length - 1;
  const top = Math.max(1, ...columns.map(column => Math.max(column.gross, column.tax))) * (1 + HEADROOM / 100);
  const x = (index: number) => (index / last) * 100;
  const y = (value: number) => 100 - (value / top) * 100;
  const salary = monotonePath(columns.map((column, index) => ({x: x(index), y: y(column.gross)})));
  // The tax line through the years with a known tax, then dashed to the estimate.
  const known = columns.flatMap((column, index) => (column.estimated ? [] : [{x: x(index), y: y(column.tax)}]));
  const tax = monotonePath(known);
  const estimatedAt = columns.findIndex(column => column.estimated);
  const lastKnown = known.at(-1);
  const toEstimate =
    estimatedAt > 0 && lastKnown
      ? monotonePath([lastKnown, {x: x(estimatedAt), y: y(columns[estimatedAt].tax)}])
      : null;
  const joint = columns.flatMap((column, index) => (column.joint ? [index] : []));
  const step = columns.length > 8 ? 2 : 1;
  /** The year under the pointer, from where it is across the chart. */
  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setHovered(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
  }
  const shown = hovered === null ? null : columns[hovered];
  return (
    <figure className="salary-tax" aria-label="Salary and income tax, year by year, on one scale">
      <div
        className="salary-tax-plot"
        role="img"
        aria-label={`Gross salary from ${eur(columns[0].gross)} in ${columns[0].year} to ${eur(columns[last].gross)} in ${columns[last].year}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHovered(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`salary-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="salary-tax-fill-salary" />
              <stop offset="100%" className="salary-tax-fill-none" />
            </linearGradient>
            <linearGradient id={`tax-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="salary-tax-fill-tax" />
              <stop offset="100%" className="salary-tax-fill-none" />
            </linearGradient>
          </defs>
          {joint.length > 0 && (
            <rect
              className="salary-tax-band"
              x={Math.max(0, x(joint[0]) - 50 / last)}
              width={Math.min(100, x(joint.at(-1) ?? 0) + 50 / last) - Math.max(0, x(joint[0]) - 50 / last)}
              y="0"
              height="100"
            />
          )}
          <path className="salary-tax-area" d={`${salary} L 100 100 L 0 100 Z`} fill={`url(#salary-${id})`} />
          {lastKnown && (
            <path className="salary-tax-area" d={`${tax} L ${lastKnown.x} 100 L 0 100 Z`} fill={`url(#tax-${id})`} />
          )}
          <path className="salary-tax-line is-salary" d={salary} vectorEffect="non-scaling-stroke" />
          <path className="salary-tax-line is-tax" d={tax} vectorEffect="non-scaling-stroke" />
          {toEstimate && (
            <path className="salary-tax-line is-estimated" d={toEstimate} vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {joint.length > 0 && (
          <span className="salary-tax-band-label" style={{left: `${(x(joint[0]) + x(joint.at(-1) ?? 0)) / 2}%`}}>
            taxed together
          </span>
        )}
        {shown === null ? (
          <>
            <span className="salary-tax-dot is-salary" style={{left: '100%', top: `${y(columns[last].gross)}%`}} />
            <span
              className={`salary-tax-dot is-tax${columns[last].estimated ? ' is-estimated' : ''}`}
              style={{left: '100%', top: `${y(columns[last].tax)}%`}}
            />
          </>
        ) : (
          hovered !== null && (
            <>
              <span className="salary-tax-cursor" style={{left: `${x(hovered)}%`}} />
              <span className="salary-tax-dot is-salary" style={{left: `${x(hovered)}%`, top: `${y(shown.gross)}%`}} />
              <span
                className={`salary-tax-dot is-tax${shown.estimated ? ' is-estimated' : ''}`}
                style={{left: `${x(hovered)}%`, top: `${y(shown.tax)}%`}}
              />
              <ChartTip
                className="ledger-tip"
                edge={x(hovered) < 20 ? 'start' : x(hovered) > 80 ? 'end' : null}
                left={`${x(hovered)}%`}
                bottom={`calc(${100 - y(shown.gross)}% + 10px)`}
              >
                <strong>
                  {shown.year}
                  {shown.payslips < 12 && ` (${shown.payslips === 1 ? '1 payslip' : `${shown.payslips} payslips`})`}
                </strong>
                <LedgerRow label="Gross salary" value={eur(shown.gross)} />
                <LedgerRow label="Taxable" value={eur(shown.taxable)} />
                <LedgerRow
                  label={`Income tax (${shown.source})`}
                  value={shown.tax >= 0.5 ? eur(shown.tax) : '–'}
                  swatch="tax"
                  total
                />
                {shown.tax >= 0.5 && !shown.joint && (
                  <span className="ledger-tip-note">
                    {percent(shown.tax, shown.base)} of the taxable {shown.base === shown.taxable ? 'pay' : 'income'}
                  </span>
                )}
              </ChartTip>
            </>
          )
        )}
      </div>
      <div className="salary-tax-axis" aria-hidden="true">
        {columns.map((column, index) =>
          (last - index) % step === 0 ? (
            <span
              key={column.year}
              className={index === 0 ? 'is-first' : index === last ? 'is-last' : undefined}
              style={{left: `${x(index)}%`}}
            >
              {column.year}
            </span>
          ) : null,
        )}
      </div>
      <div className="chart-keys">
        <p className="chart-key">
          <span className="chart-key-tick is-salary" aria-hidden="true" />
          Gross salary
        </p>
        <p className="chart-key">
          <span className="chart-key-tick is-tax" aria-hidden="true" />
          Income tax
        </p>
        {joint.length > 0 && (
          <p className="chart-key">
            <span className="chart-key-swatch is-together" aria-hidden="true" />
            Taxed together: the household's tax
          </p>
        )}
        {toEstimate && (
          <p className="chart-key">
            <span className="chart-key-tick is-estimated" aria-hidden="true" />
            Estimated
          </p>
        )}
      </div>
    </figure>
  );
}
