import {type PointerEvent, useId, useRef, useState} from 'react';
import {
  baseGrowth,
  benefitsBetween,
  byMonth,
  type CareerYear,
  careerGaps,
  careerJobs,
  careerRaises,
  careerYears,
  lengthOf,
  yearEstimate,
} from '../career';
import {monotonePath} from '../curve';
import {money, parseAmount} from '../format';
import {payslipKey} from '../payslip';
import {dayLabel, periodLabel, shiftPeriod, shortMonth} from '../periods';
import type {Payslip, Payslips, TaxNotices, TaxRate} from '../types';
import {ChartSpan} from './ChartSpan';
import {LedgerRow} from './Ledger';
import {ChartTip} from './ChartTip';

interface Props {
  payslips: Payslips;
  /** The income tax rate typed from impots.gouv.fr. */
  taxRate: TaxRate | null;
  onTaxRate: (rate: number | null) => void;
  /** The tax notices' figures, by the year of the income. */
  taxNotices: TaxNotices;
  busy: boolean;
  /** Payslip PDFs picked: read on the device (see readPayslip). */
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
}

/** Payslips are in euros: French ones. */
const EUR = 'EUR';
const eur = (value: number) => money(value, EUR);

/** Income tax was taken from pay from January 2019 on (prélèvement à la source); before, it was paid apart. */
const WITHHELD_FROM = '2019';

/** A month's name alone ("November"), under its year's heading. */
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {month: 'long', timeZone: 'UTC'});

/** A rate as France writes it: "9,8 %" reads 9.8%. */
const rateText = (rate: number) => `${rate.toLocaleString('en-GB', {maximumFractionDigits: 2})}%`;

/** The income tax rate now: the one typed from impots.gouv.fr, else the latest payslip's; null before 2019. */
function rateNowOf(payslips: Payslip[], taxRate: TaxRate | null) {
  const latest = payslips.at(-1);
  if (!latest || latest.month < WITHHELD_FROM) return null;
  return taxRate
    ? {
        rate: taxRate.rate,
        words: `${rateText(taxRate.rate)} now, from impots.gouv.fr on ${dayLabel(taxRate.set, true)}`,
      }
    : {rate: latest.taxRate ?? 0, words: `${rateText(latest.taxRate ?? 0)} on the ${monthName(latest.month)} payslip`};
}

const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '');

/** The button that picks payslip and tax notice PDFs, several at once: each goes where it belongs. */
function AddPayslips({
  busy,
  onAdd,
  small = false,
  label = 'Add payslips',
}: Pick<Props, 'busy' | 'onAdd'> & {small?: boolean; label?: string}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={small ? 'button is-quiet career-add' : 'button'}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? 'Reading…' : label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept=".pdf,application/pdf"
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) onAdd(files);
        }}
      />
    </>
  );
}

/** A column of the pay chart: a month, or a year's payslips averaged a month. */
interface PayColumn {
  key: string;
  /** Under the column, when there is room. */
  label: string;
  title: string;
  /** How many payslips it averages (1 for a month). */
  payslips: number;
  gross: number;
  base: number | null;
  contributions: number;
  tax: number;
  netBeforeTax: number;
  net: number;
  extras: {label: string; amount: number}[];
  /** No income tax was taken from pay before 2019. */
  taxedApart: boolean;
  /** The month's income tax rate (none for a year). */
  rate: number | null;
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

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
    payslips: 1,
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

/** Each year a column, its payslips averaged a month (a year with few of them compares with a full one). */
function yearColumns(payslips: Payslip[], notices: TaxNotices): PayColumn[] {
  const years = [...new Set(payslips.map(payslip => payslip.month.slice(0, 4)))];
  // Every year's label while they fit, else every other one counted back from the last.
  const step = years.length > 8 ? 2 : 1;
  return years.map((year, index) => {
    const ofYear = payslips.filter(payslip => payslip.month.startsWith(year));
    const extras = new Map<string, number>();
    for (const extra of ofYear.flatMap(payslip => payslip.extras)) {
      extras.set(extra.label, (extras.get(extra.label) ?? 0) + extra.amount);
    }
    const bases = ofYear.flatMap(payslip => (payslip.base === null ? [] : [payslip.base]));
    // Before 2019 the tax was paid apart: a notice of one's own (not a couple's) gives it, spread over the year's pay.
    const notice = notices[year];
    const apart = year < WITHHELD_FROM && notice && !notice.joint ? notice.tax / ofYear.length : 0;
    return {
      key: year,
      label: (years.length - 1 - index) % step === 0 ? year : '',
      title: year,
      payslips: ofYear.length,
      gross: average(ofYear.map(payslip => payslip.gross)),
      base: bases.length > 0 ? average(bases) : null,
      contributions: average(ofYear.map(payslip => payslip.contributions)),
      tax: average(ofYear.map(payslip => payslip.tax)) + apart,
      netBeforeTax: average(ofYear.map(payslip => payslip.netBeforeTax)),
      net: average(ofYear.map(payslip => payslip.net)) - apart,
      // A year's extras in all, not a month's.
      extras: [...extras].map(([label, amount]) => ({label, amount})),
      taxedApart: year < WITHHELD_FROM,
      rate: null,
    };
  });
}

/**
 * The pay, month by month (back 1, 2 or 3 years) or year by year (a month's average): a column as tall as the gross,
 * split into what was left after income tax (`--down`, at the bottom), the income tax (`--up`) and the contributions
 * (`--cat-grey`, on top), 2px apart; so the green's top is the net after tax and the red's the net. A mark across it
 * (`--ink`) at the base salary: above it, bonuses, on-call, overtime, the holiday bonus, back pay. Its tooltip names
 * each, with the net before and after tax.
 */
function PayChart({
  payslips,
  taxRate,
  taxNotices,
}: {
  payslips: Payslip[];
  taxRate: TaxRate | null;
  taxNotices: TaxNotices;
}) {
  const rateNow = rateNowOf(payslips, taxRate);
  const [hovered, setHovered] = useState<number | null>(null);
  const [mode, setMode] = useState<'months' | 'years'>('months');
  const [span, setSpan] = useState(2);
  const columns = mode === 'months' ? monthColumns(payslips, span) : yearColumns(payslips, taxNotices);
  const top = Math.max(1, ...columns.map(column => column.gross));
  const best = columns.findIndex(column => column.gross === top);
  return (
    <section className="card career-pay">
      <header className="card-head">
        <h2>Pay</h2>
        <div className="segmented is-small" role="group" aria-label="Pay by">
          {(['months', 'years'] as const).map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => {
                setMode(item);
                setHovered(null);
              }}
            >
              {item === 'months' ? 'Month by month' : 'Year by year'}
            </button>
          ))}
        </div>
        {mode === 'months' && <ChartSpan grain="month" span={span} onChange={setSpan} />}
        {rateNow && <span className="hint career-rate-now">Income tax rate: {rateNow.words}</span>}
      </header>
      <figure
        className="stat-bars career-chart"
        aria-label={`Gross pay ${mode === 'months' ? 'month by month' : 'a month, year by year'}: net after tax, income tax and contributions`}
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
                    className="career-tip"
                    column={index}
                    columns={columns.length}
                    bottom={`calc(24px + (100% - 34px) * ${column.gross / top})`}
                  >
                    <strong>
                      {column.title}
                      {mode === 'years' &&
                        `, a month (${column.payslips === 1 ? '1 payslip' : `${column.payslips} payslips`})`}
                    </strong>
                    {column.base !== null && column.base <= column.gross + 0.5 && (
                      <>
                        <LedgerRow label="Base salary" value={eur(column.base)} />
                        {mode === 'months' &&
                          column.extras.map(extra => (
                            <LedgerRow key={extra.label} label={extra.label} value={`+${eur(extra.amount)}`} />
                          ))}
                        {(mode === 'years' ? above : above - named) >= 1 && (
                          <LedgerRow
                            label={mode === 'years' ? 'Bonuses and the rest' : 'Back pay, holiday pay'}
                            value={`+${eur(mode === 'years' ? above : above - named)}`}
                          />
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
                            ? mode === 'months' && column.rate !== null
                              ? `Income tax at ${rateText(column.rate)}`
                              : 'Income tax'
                            : 'No income tax taken'
                      }
                      value={column.tax >= 0.5 ? `−${eur(column.tax)}` : ''}
                      swatch="tax"
                    />
                    <LedgerRow label="Net after tax" value={eur(column.net)} total swatch="kept" />
                    {mode === 'years' && column.extras.length > 0 && (
                      <span className="career-tip-note">
                        In the year: {column.extras.map(extra => `${extra.label} ${eur(extra.amount)}`).join(', ')}
                      </span>
                    )}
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

/**
 * Each job, newest first, with each raise of its base salary (when, from, to, by how much) and the stretches with no
 * payslip between them; first, how the base salary grew since the first payslip.
 */
function JobList({payslips, taxNotices}: {payslips: Payslip[]; taxNotices: TaxNotices}) {
  const latest = payslips.at(-1)?.month ?? '';
  const raises = careerRaises(payslips);
  const growth = baseGrowth(payslips);
  const items = [
    ...careerJobs(payslips).map(job => ({kind: 'job' as const, from: job.from, job})),
    ...careerGaps(payslips).map(gap => ({kind: 'gap' as const, from: gap.from, gap})),
  ].sort((first, second) => (first.from < second.from ? 1 : -1));
  return (
    <section className="card career-jobs">
      <header className="card-head">
        <h2>Jobs</h2>
      </header>
      {growth && (
        <p className="career-growth">
          Base salary {eur(growth.from.base ?? 0)} in {periodLabel(growth.from.month, 'month')},{' '}
          {eur(growth.to.base ?? 0)} now: <strong>×{growth.times.toFixed(1)}</strong>, about{' '}
          <span className="is-up-good">+{Math.round(growth.yearly * 100)}%</span> a year
        </p>
      )}
      <ol className="career-job-list">
        {items.map(item => {
          if (item.kind === 'gap') {
            // Out of work with benefits, as the tax notices show: Pôle Emploi, France Travail since 2024.
            const benefits = benefitsBetween(item.gap, payslips, taxNotices);
            return (
              <li key={`gap-${item.from}`} className="career-gap">
                {benefits > 0 ? (item.gap.to < '2024' ? 'Pôle Emploi' : 'France Travail') : 'No payslip'} ·{' '}
                {periodLabel(item.gap.from, 'month')} to {periodLabel(item.gap.to, 'month')} ·{' '}
                {lengthOf(item.gap.from, item.gap.to)}
                {benefits > 0 && ` · about ${eur(benefits)} of unemployment benefits, from the tax notices`}
              </li>
            );
          }
          const {job} = item;
          const raise = job.lastGross - job.firstGross;
          return (
            <li key={`${job.from}-${job.employer}`} className="career-job">
              <p className="career-job-title">
                <strong>{job.job ?? 'A job'}</strong> <span className="muted">at {job.employer}</span>
              </p>
              <p className="career-job-when">
                {periodLabel(job.from, 'month')} to {job.to === latest ? 'now' : periodLabel(job.to, 'month')} ·{' '}
                {lengthOf(job.from, job.to)}
              </p>
              <p className="career-job-pay">
                {Math.abs(raise) < 1 ? (
                  <>{eur(job.lastGross)} base a month</>
                ) : (
                  <>
                    {eur(job.firstGross)} → {eur(job.lastGross)} base a month{' '}
                    <span className={raise > 0 ? 'is-up-good' : 'is-down-bad'}>
                      {raise > 0 ? '+' : '−'}
                      {percent(Math.abs(raise), job.firstGross)}
                    </span>
                  </>
                )}
              </p>
              {raises.some(
                raise => raise.employer === job.employer && raise.month >= job.from && raise.month <= job.to,
              ) && (
                <ul className="career-raises">
                  {raises
                    .filter(
                      raise => raise.employer === job.employer && raise.month >= job.from && raise.month <= job.to,
                    )
                    .reverse()
                    .map(raise => (
                      <li key={raise.month}>
                        <span>{periodLabel(raise.month, 'month')}</span>
                        <span>
                          {eur(raise.from)} → {eur(raise.to)}{' '}
                          <span className="is-up-good">+{percent(raise.to - raise.from, raise.from)}</span>
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Year by year, what the tax return starts from: the gross, the taxable pay (net imposable, the salary line the tax
 * office fills in), the income tax taken from pay and its share of the taxable, and what was paid.
 */
function TaxTable({
  years,
  payslips,
  taxRate,
  onTaxRate,
  taxNotices,
  busy,
  onAdd,
}: Pick<Props, 'taxRate' | 'onTaxRate' | 'taxNotices' | 'busy' | 'onAdd'> & {
  years: CareerYear[];
  payslips: Payslip[];
}) {
  const newestFirst = [...years].reverse();
  const estimate = yearEstimate(payslips, taxRate);
  return (
    <section className="card career-taxes">
      <header className="card-head">
        <h2>Taxes</h2>
        <AddPayslips busy={busy} onAdd={onAdd} small label="Add tax notices" />
      </header>
      {estimate && (
        // The latest year's income tax for one person taxed alone, on its pay to December, and what is still to pay.
        <div className="career-estimate">
          <h3 className="career-subhead">{estimate.year}, taxed alone</h3>
          <div className="ledger">
            <LedgerRow label={`Taxable to ${monthName(estimate.latest)}`} value={eur(estimate.taxableSoFar)} />
            {estimate.coming > 0 && (
              <LedgerRow
                label={`${estimate.coming === 1 ? 'December' : `${monthName(estimate.next)} to December`}, at the latest base${estimate.comingExtras > 0 ? ' with last year’s extras' : ''}`}
                value={`+${eur(estimate.projected - estimate.taxableSoFar)}`}
              />
            )}
            <LedgerRow label="Taxable in the year" value={eur(estimate.projected)} total />
            <LedgerRow label="Income tax for the year" value={eur(estimate.tax)} />
            <LedgerRow
              label={`Taken from pay${estimate.untaxed ? `, none since ${monthName(estimate.untaxed.from)}` : ''}`}
              value={`−${eur(estimate.taken)}`}
              swatch="tax"
            />
            {estimate.toBeTaken >= 0.5 && (
              <LedgerRow label="Still to be taken from pay" value={`−${eur(estimate.toBeTaken)}`} swatch="tax" />
            )}
            {estimate.toPay >= 0.5 ? (
              <LedgerRow label="Still to pay" value={eur(estimate.toPay)} total big />
            ) : (
              <LedgerRow label="Back from the tax office" value={eur(-estimate.toPay)} total big />
            )}
            {estimate.perMonth !== null && (
              <LedgerRow
                label={`To put aside a month since ${monthName(estimate.untaxed?.from ?? estimate.latest)}`}
                value={eur(estimate.perMonth)}
              />
            )}
          </div>
          <RateField taxRate={taxRate} onTaxRate={onTaxRate} latest={payslips.at(-1)} />
          <p className="hint">
            For one person on this pay alone (single, or in the year of a separation), on the{' '}
            {Number(estimate.scaleYear) + 1} scale{estimate.proposed ? ', still to be voted' : ''}. A couple taxed
            together pays less, and credits or other income change it: the tax office's notice has the real figure. What
            is still to pay is taken from September next year.
          </p>
        </div>
      )}
      <h3 className="career-subhead">Salary and income tax, year by year</h3>
      <SalaryTaxChart years={years} payslips={payslips} taxNotices={taxNotices} taxRate={taxRate} />
      <h3 className="career-subhead">Year by year</h3>
      <div className="statement-table-wrap">
        <table className="statement-years">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Taxable</th>
              <th scope="col">Taken from pay</th>
              <th scope="col">Year's tax</th>
              <th scope="col">Then</th>
            </tr>
          </thead>
          <tbody>
            {newestFirst.map(year => (
              <tr key={year.year}>
                <th scope="row">
                  {year.year}
                  {year.payslips < 12 && (
                    <span className="muted"> · {year.payslips === 1 ? '1 month' : `${year.payslips} months`}</span>
                  )}
                </th>
                <td>{eur(year.taxable)}</td>
                <td>
                  {year.year < WITHHELD_FROM ? (
                    <span className="muted">none</span>
                  ) : (
                    <>
                      {eur(year.tax)} <span className="muted">· {percent(year.tax, year.taxable)}</span>
                    </>
                  )}
                </td>
                <NoticeCells notice={taxNotices[year.year]} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Taxable is the net imposable: the salary the tax office puts on your return. Pay has had income tax taken since
        2019, at the rate the tax office sets; before, it was all paid apart. The year's tax and what came then (paid
        after the return, or given back) are from the tax notices: a couple's are the household's.
      </p>
    </section>
  );
}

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
function SalaryTaxChart({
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
                className="career-tip"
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
                  <span className="career-tip-note">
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

/** A year's tax and what settling it took (+) or gave back, from its notice; dashes with none. */
function NoticeCells({notice}: {notice?: TaxNotices[string]}) {
  if (!notice) {
    return (
      <>
        <td className="muted">–</td>
        <td className="muted">–</td>
      </>
    );
  }
  return (
    <>
      <td>
        {eur(notice.tax)}
        {notice.joint && <span className="muted"> · the two of you</span>}
      </td>
      <td>
        {Math.abs(notice.balance) < 1 ? (
          <span className="muted">nothing</span>
        ) : notice.balance > 0 ? (
          <>+{eur(notice.balance)} paid</>
        ) : (
          <span className="is-up-good">{eur(-notice.balance)} back</span>
        )}
      </td>
    </>
  );
}

/**
 * The rate impots.gouv.fr gives now (Gérer mon prélèvement à la source), typed: pay takes it two or three months later,
 * so it counts from two months after it was typed until a payslip shows it. A text field that takes a decimal comma
 * ("9,8").
 */
function RateField({latest, taxRate, onTaxRate}: Pick<Props, 'taxRate' | 'onTaxRate'> & {latest?: Payslip}) {
  const [text, setText] = useState(taxRate ? String(taxRate.rate).replace('.', ',') : '');
  const typed = parseAmount(text);
  const valid = typed !== null && typed >= 0 && typed <= 100;
  const shown = taxRate !== null && latest?.taxRate === taxRate.rate;
  return (
    <form
      className="career-rate"
      onSubmit={event => {
        event.preventDefault();
        if (valid) onTaxRate(typed);
      }}
    >
      <label>
        <span>Your rate now, from impots.gouv.fr</span>
        <input
          className="text-input"
          inputMode="decimal"
          placeholder={latest?.taxRate !== null && latest?.taxRate !== undefined ? String(latest.taxRate) : '9,8'}
          value={text}
          onChange={event => setText(event.target.value)}
          aria-describedby="career-rate-hint"
        />
        <span aria-hidden="true">%</span>
      </label>
      <button type="submit" className="button is-quiet" disabled={!valid || typed === taxRate?.rate}>
        Save
      </button>
      {taxRate && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setText('');
            onTaxRate(null);
          }}
        >
          Clear
        </button>
      )}
      <p className="hint" id="career-rate-hint">
        {taxRate
          ? shown
            ? `Your payslips show it now: it can be cleared.`
            : `Set on ${dayLabel(taxRate.set, true)}: pay takes it two or three months later, so the estimate counts it from ${periodLabel(shiftPeriod(taxRate.set.slice(0, 7), 'month', 2), 'month')}.`
          : 'Pay takes a new rate two or three months later: the estimate counts it from then.'}
      </p>
    </form>
  );
}

/** Every payslip, a year to a fold, newest first; the latest year open. */
function PayslipList({
  payslips,
  busy,
  onAdd,
  onRemove,
}: Pick<Props, 'busy' | 'onAdd' | 'onRemove'> & {payslips: Payslip[]}) {
  const years = [...new Set(payslips.map(payslip => payslip.month.slice(0, 4)))].reverse();
  return (
    <section className="card career-payslips">
      <header className="card-head">
        <h2>Payslips</h2>
        <AddPayslips busy={busy} onAdd={onAdd} small />
      </header>
      {years.map((year, index) => {
        const ofYear = payslips.filter(payslip => payslip.month.startsWith(year)).reverse();
        return (
          <details key={year} className="fold" open={index === 0}>
            <summary>
              {year} ({ofYear.length})
            </summary>
            <div className="statement-table-wrap">
              <table className="statement-years career-payslip-table">
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col">Gross</th>
                    <th scope="col">Contributions</th>
                    <th scope="col">Income tax</th>
                    <th scope="col">Paid</th>
                    <th scope="col">
                      <span className="visually-hidden">Take off</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ofYear.map(payslip => (
                    <tr key={payslipKey(payslip)}>
                      <th scope="row">
                        {monthName(payslip.month)} <span className="muted">· {payslip.employer}</span>
                        {payslip.extras.length > 0 && (
                          <span className="career-extras">
                            {payslip.extras.map(extra => `${extra.label} ${eur(extra.amount)}`).join(', ')}
                          </span>
                        )}
                      </th>
                      <td>{eur(payslip.gross)}</td>
                      <td>{eur(payslip.contributions)}</td>
                      <td>{payslip.month < WITHHELD_FROM ? '' : eur(payslip.tax)}</td>
                      <td>{eur(payslip.net)}</td>
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          aria-label={`Take off the payslip of ${periodLabel(payslip.month, 'month')}`}
                          onClick={() => onRemove(payslipKey(payslip))}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </section>
  );
}

/**
 * Career: the payslips back to the first job, read from their PDFs. Where the pay stands now, the pay a month year by
 * year and where the gross goes, each job with its raise, the taxes year by year, and every payslip.
 */
export function Career({payslips, taxRate, onTaxRate, taxNotices, busy, onAdd, onRemove}: Props) {
  const list = byMonth(Object.values(payslips));
  const first = list[0];
  const latest = list.at(-1);
  if (!first || !latest) {
    return (
      <section className="card career-empty">
        <h2>Career</h2>
        <p className="hint">
          Your payslips, back to your first job: the pay a month year by year, each job and its raises, and the income
          tax. Add their PDFs: Tillroll reads them on this device and keeps only the figures.
        </p>
        <AddPayslips busy={busy} onAdd={onAdd} />
      </section>
    );
  }
  const employers = new Set(list.map(payslip => payslip.employer)).size;
  return (
    <div className="career">
      <section className="card career-now">
        <header className="card-head">
          <h2>Career</h2>
          <span className="view-total">{eur(latest.base ?? latest.gross)}</span>
          <span className="hint">
            {latest.base === null ? 'gross' : 'base salary'} in {periodLabel(latest.month, 'month')}, {eur(latest.net)}{' '}
            after tax
          </span>
        </header>
        <p className="career-facts">
          {latest.job ? `${latest.job} at ${latest.employer}` : latest.employer} · {lengthOf(first.month, latest.month)}{' '}
          since {periodLabel(first.month, 'month')} · {employers === 1 ? '1 employer' : `${employers} employers`} ·{' '}
          {list.length === 1 ? '1 payslip' : `${list.length} payslips`}
        </p>
      </section>
      <TaxTable
        years={careerYears(list)}
        payslips={list}
        taxRate={taxRate}
        onTaxRate={onTaxRate}
        taxNotices={taxNotices}
        busy={busy}
        onAdd={onAdd}
      />
      <PayChart payslips={list} taxRate={taxRate} taxNotices={taxNotices} />
      <JobList payslips={list} taxNotices={taxNotices} />
      <PayslipList payslips={list} busy={busy} onAdd={onAdd} onRemove={onRemove} />
    </div>
  );
}
