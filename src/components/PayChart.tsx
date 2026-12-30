import {useState} from 'react';
import {eur, rateNowOf, rateText, WITHHELD_FROM} from '../careerText';
import {periodLabel, shiftPeriod, shortMonth} from '../periods';
import type {Payslip, TaxRate} from '../types';
import {ChartSpan} from './ChartSpan';
import {ChartTip} from './ChartTip';
import {LedgerRow} from './Ledger';

/** A column of the pay chart: a month, or a year's payslips averaged a month. */
interface PayColumn {
  key: string;
  /** Under the column, when there is room. */
  label: string;
  title: string;
  gross: number;
  base: number | null;
  contributions: number;
  tax: number;
  netBeforeTax: number;
  net: number;
  extras: {label: string; amount: number}[];
  /** No income tax was taken from pay before 2019. */
  taxedApart: boolean;
  /** The month's income tax rate. */
  rate: number | null;
}

/** Each payslip a column, back `span` years from the latest. */
function monthColumns(payslips: Payslip[], span: number): PayColumn[] {
  const latest = payslips.at(-1)?.month ?? '';
  const from = shiftPeriod(latest, 'month', 1 - span * 12);
  const shown = payslips.filter(payslip => payslip.month >= from);
  const every = span === 1 ? 2 : span * 3;
  return shown.map((payslip, index) => ({
    key: payslip.month + payslip.employer,
    label: (shown.length - 1 - index) % every === 0 ? shortMonth(payslip.month) : '',
    title: periodLabel(payslip.month, 'month'),
    gross: payslip.gross,
    base: payslip.base,
    contributions: payslip.contributions,
    tax: payslip.tax,
    netBeforeTax: payslip.netBeforeTax,
    net: payslip.net,
    extras: payslip.extras,
    taxedApart: payslip.month < WITHHELD_FROM,
    rate: payslip.taxRate,
  }));
}

/**
 * The pay, month by month (back 1, 2 or 3 years; the years are in the salary and tax chart): a column as tall as the
 * gross,
 * split into what was left after income tax (`--down`, at the bottom), the income tax (`--up`) and the contributions
 * (`--cat-grey`, on top), 2px apart; so the green's top is the net after tax and the red's the net. A mark across it
 * (`--ink`) at the base salary: above it, bonuses, on-call, overtime, the holiday bonus, back pay. Its tooltip names
 * each, with the net before and after tax.
 */
export function PayChart({payslips, taxRate}: {payslips: Payslip[]; taxRate: TaxRate | null}) {
  const rateNow = rateNowOf(payslips, taxRate);
  const [hovered, setHovered] = useState<number | null>(null);
  const [span, setSpan] = useState(2);
  const columns = monthColumns(payslips, span);
  const top = Math.max(1, ...columns.map(column => column.gross));
  const best = columns.findIndex(column => column.gross === top);
  return (
    <section className="card career-pay">
      <header className="card-head">
        <h2>Pay, month by month</h2>
        <ChartSpan grain="month" span={span} onChange={setSpan} />
        {rateNow && <span className="hint career-rate-now">Income tax rate: {rateNow.words}</span>}
      </header>
      <figure
        className="stat-bars career-chart"
        aria-label="Gross pay month by month: net after tax, income tax and contributions"
      >
        <div className="stat-bars-plot" onPointerLeave={() => setHovered(null)}>
          {columns.map((column, index) => {
            const kept = Math.max(0, column.gross - column.contributions - column.tax);
            const named = column.extras.reduce((sum, extra) => sum + extra.amount, 0);
            const above = column.base === null ? 0 : column.gross - column.base;
            // What the payslip adds or takes beside the pay: meal vouchers, transport, sick pay paid ahead.
            const aside = column.netBeforeTax - (column.gross - column.contributions);
            return (
              <div
                key={column.key}
                className="stat-bar"
                onPointerEnter={event => {
                  if (event.pointerType === 'mouse') setHovered(index);
                }}
                // A tap shows it on a phone, and hides it again.
                onClick={() => setHovered(open => (open === index ? null : index))}
              >
                <span className="stat-bar-value">{index === best ? eur(column.gross) : ''}</span>
                <span className="career-stack" style={{height: `${(column.gross / top) * 100}%`}}>
                  <span className="career-stack-contributions" style={{flexGrow: column.contributions}} />
                  {column.tax > 0 && <span className="career-stack-tax" style={{flexGrow: column.tax}} />}
                  <span className="career-stack-kept" style={{flexGrow: kept}} />
                </span>
                {column.base !== null && column.base < column.gross - 0.5 && (
                  <span className="career-ticks" aria-hidden="true">
                    <span className="career-tick" style={{bottom: `${(column.base / top) * 100}%`}} />
                  </span>
                )}
                <span className="stat-bar-label">{column.label}</span>
                {hovered === index && (
                  // A receipt: what makes the gross, then what comes off it, down to the net after tax.
                  <ChartTip
                    className="ledger-tip"
                    column={index}
                    columns={columns.length}
                    bottom={`calc(24px + (100% - 34px) * ${column.gross / top})`}
                  >
                    <strong>{column.title}</strong>
                    {column.base !== null && column.base <= column.gross + 0.5 && (
                      <>
                        <LedgerRow label="Base salary" value={eur(column.base)} />
                        {column.extras.map(extra => (
                          <LedgerRow key={extra.label} label={extra.label} value={`+${eur(extra.amount)}`} />
                        ))}
                        {above - named >= 1 && (
                          <LedgerRow label="Back pay, holiday pay" value={`+${eur(above - named)}`} />
                        )}
                      </>
                    )}
                    <LedgerRow label="Gross" value={eur(column.gross)} total />
                    <LedgerRow label="Contributions" value={`−${eur(column.contributions)}`} swatch="contributions" />
                    {Math.abs(aside) >= 1 && (
                      <LedgerRow
                        label="Meal vouchers, allowances"
                        value={`${aside > 0 ? '+' : '−'}${eur(Math.abs(aside))}`}
                      />
                    )}
                    <LedgerRow label="Net" value={eur(column.netBeforeTax)} total />
                    <LedgerRow
                      label={
                        column.taxedApart
                          ? 'Income tax, paid apart'
                          : column.tax > 0
                            ? column.rate !== null
                              ? `Income tax at ${rateText(column.rate)}`
                              : 'Income tax'
                            : 'No income tax taken'
                      }
                      value={column.tax >= 0.5 ? `−${eur(column.tax)}` : ''}
                      swatch="tax"
                    />
                    <LedgerRow label="Net after tax" value={eur(column.net)} total swatch="kept" />
                  </ChartTip>
                )}
              </div>
            );
          })}
        </div>
        <div className="chart-keys">
          <p className="chart-key">
            <span className="chart-key-swatch is-kept" aria-hidden="true" />
            Net after tax
          </p>
          <p className="chart-key">
            <span className="chart-key-swatch is-tax" aria-hidden="true" />
            Income tax
          </p>
          <p className="chart-key">
            <span className="chart-key-swatch is-contributions" aria-hidden="true" />
            Contributions
          </p>
          <p className="chart-key">
            <span className="chart-key-tick" aria-hidden="true" />
            Base salary
          </p>
        </div>
      </figure>
    </section>
  );
}
