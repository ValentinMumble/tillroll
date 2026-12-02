import type {ReactNode} from 'react';
import {byMonth, yearEstimate} from '../career';
import {money} from '../format';
import type {Grain} from '../periods';
import type {Payslip, Payslips, TaxNotices, TaxRate} from '../types';

interface Props {
  payslips: Payslips;
  /** The tax notices, by the year of the income. */
  taxNotices: TaxNotices;
  /** The income tax rate typed from impots.gouv.fr. */
  taxRate: TaxRate | null;
  /** The period shown: income tax now for the one still going, else what that month or year had taken. */
  period: string;
  grain: Grain;
  ongoing: boolean;
  onCareer: () => void;
}

const eur = (value: number) => money(value, 'EUR');

/** A month's name alone ("November"). */
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {month: 'long', timeZone: 'UTC'});

const rateText = (rate: number) => `${rate.toLocaleString('en-GB', {maximumFractionDigits: 2})}%`;

/** Income tax was taken from pay from January 2019 on; before, it was paid apart. */
const WITHHELD_FROM = '2019';

/**
 * The status's frame: its title, a dot (red when something is still to pay, green when pay took it), the line beside
 * it, a short grey line under it, the way to Career.
 */
function Frame({ok, line, detail, onCareer}: {ok: boolean; line: ReactNode; detail?: string; onCareer: () => void}) {
  return (
    <div className="tax-status">
      <p className="eyebrow">Income tax</p>
      <p className="tax-status-line">
        <span className={`tax-status-dot ${ok ? 'is-taken' : 'is-not-taken'}`} aria-hidden="true" />
        <span>{line}</span>
      </p>
      {detail && <p className="tax-status-figure">{detail}</p>}
      <button type="button" className="link-button tax-status-go" onClick={onCareer}>
        Career →
      </button>
    </div>
  );
}

/** "€410 taken from pay in April, at 8.2%", or "None taken from pay in June". */
const monthLine = (payslip: Payslip) =>
  payslip.tax >= 0.5
    ? `${eur(payslip.tax)} taken from pay in ${monthName(payslip.month)}, at ${rateText(payslip.taxRate ?? 0)}`
    : `None taken from pay in ${monthName(payslip.month)}`;

/** A past year: what its payslips had taken, and what its notice says of it. */
function PastYear({
  year,
  payslips,
  notices,
  onCareer,
}: {
  year: string;
  payslips: Payslip[];
  notices: TaxNotices;
  onCareer: () => void;
}) {
  const taken = payslips.reduce((sum, payslip) => sum + payslip.tax, 0);
  const notice = notices[year];
  return (
    <Frame
      ok={!notice || notice.balance < 1}
      line={taken >= 0.5 ? `${eur(taken)} taken from pay in ${year}` : `None taken from pay in ${year}`}
      detail={
        notice &&
        `The year's tax: ${eur(notice.tax)}${notice.joint ? ' for the two of you' : ''}` +
          (Math.abs(notice.balance) < 1
            ? ''
            : notice.balance > 0
              ? `, ${eur(notice.balance)} paid after`
              : `, ${eur(-notice.balance)} back`)
      }
      onCareer={onCareer}
    />
  );
}

/**
 * Income tax at a glance, under the balances. For the period still going, what the year still needs (see yearEstimate,
 * taxed alone) in one line, with a red dot while something is to pay and a green one when pay takes it all; under it in
 * grey, why: what the latest payslip took, or since when pay takes none, and a rate typed from impots.gouv.fr that no
 * payslip shows yet; a month's share to put aside only when the view is no month, since a month's money list has it.
 * For a past month, what its payslip took; for a past year, what its payslips took and its notice's tax. Nothing
 * before 2019, for a past week or all time, or with no payslip.
 */
export function TaxStatus({payslips, taxNotices, taxRate, period, grain, ongoing, onCareer}: Props) {
  const list = byMonth(Object.values(payslips));
  const latest = list.at(-1);
  if (!latest) return null;
  if (!ongoing) {
    if (grain === 'month' && period >= WITHHELD_FROM) {
      const payslip = list.find(item => item.month === period);
      return payslip ? <Frame ok={payslip.tax >= 0.5} line={monthLine(payslip)} onCareer={onCareer} /> : null;
    }
    if (grain === 'year' && period >= WITHHELD_FROM) {
      const ofYear = list.filter(item => item.month.startsWith(period));
      return ofYear.length ? (
        <PastYear year={period} payslips={ofYear} notices={taxNotices} onCareer={onCareer} />
      ) : null;
    }
    return null;
  }
  const estimate = yearEstimate(list, taxRate);
  if (!estimate) return null;
  const taken = (latest.taxRate ?? 0) > 0;
  // A rate typed from impots.gouv.fr that no payslip shows yet.
  const coming = taxRate && taxRate.rate > 0 && taxRate.rate !== latest.taxRate ? taxRate.rate : null;
  const line =
    estimate.toPay >= 50 ? (
      <>
        <strong>{eur(estimate.toPay)}</strong> to pay from September
      </>
    ) : estimate.toPay <= -50 ? (
      `About ${eur(-estimate.toPay)} back next summer`
    ) : (
      `Nothing more to pay for ${estimate.year}`
    );
  const why = taken
    ? monthLine(latest)
    : estimate.untaxed
      ? `None taken from pay since ${monthName(estimate.untaxed.from)}`
      : monthLine(latest);
  const detail = [
    why,
    coming !== null ? `${rateText(coming)} again soon` : '',
    grain !== 'month' && estimate.perMonth !== null ? `put aside ${eur(estimate.perMonth)} a month` : '',
  ]
    .filter(Boolean)
    .join(', ');
  return <Frame ok={estimate.toPay < 50} line={line} detail={detail} onCareer={onCareer} />;
}
