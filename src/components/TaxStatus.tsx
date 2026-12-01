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

/** The status's frame: its title, a dot (taken from pay, or not), the line beside it, what follows, the way to Career. */
function Frame({
  taken,
  line,
  children,
  onCareer,
}: {
  taken: boolean;
  line: string;
  children?: ReactNode;
  onCareer: () => void;
}) {
  return (
    <div className="tax-status">
      <p className="eyebrow">Income tax</p>
      <p className="tax-status-line">
        <span className={`tax-status-dot ${taken ? 'is-taken' : 'is-not-taken'}`} aria-hidden="true" />
        {line}
      </p>
      {children}
      <button type="button" className="link-button tax-status-go" onClick={onCareer}>
        Career →
      </button>
    </div>
  );
}

/** "Taken from pay: €410 in April, at 8.2%", or "Not taken from pay in June". */
const monthLine = (payslip: Payslip) =>
  payslip.tax >= 0.5
    ? `Taken from pay: ${eur(payslip.tax)} in ${monthName(payslip.month)}, at ${rateText(payslip.taxRate ?? 0)}`
    : `Not taken from pay in ${monthName(payslip.month)}`;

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
      taken={taken >= 0.5}
      line={taken >= 0.5 ? `Taken from pay: ${eur(taken)} in ${year}` : `Not taken from pay in ${year}`}
      onCareer={onCareer}
    >
      {notice && (
        <p className="tax-status-figure">
          The year's tax was {eur(notice.tax)}
          {notice.joint ? ' for the two of you' : ''}
          {Math.abs(notice.balance) < 1
            ? ''
            : notice.balance > 0
              ? `: ${eur(notice.balance)} more paid after`
              : `: ${eur(-notice.balance)} came back`}
        </p>
      )}
    </Frame>
  );
}

/**
 * Income tax at a glance, under the balances: whether pay takes it (a green dot) or not (a red dot). For the period
 * still going, the latest payslip and what the year still needs (see yearEstimate, taxed alone): what is still to pay
 * and when, or what comes back; a month's share to put aside only when the view is no month, since a month's money list
 * has it. For a past month, what its payslip took; for a past year, what its payslips took and its notice's tax.
 * Nothing before 2019, for a past week or all time, or with no payslip.
 */
export function TaxStatus({payslips, taxNotices, taxRate, period, grain, ongoing, onCareer}: Props) {
  const list = byMonth(Object.values(payslips));
  const latest = list.at(-1);
  if (!latest) return null;
  if (!ongoing) {
    if (grain === 'month' && period >= WITHHELD_FROM) {
      const payslip = list.find(item => item.month === period);
      return payslip ? <Frame taken={payslip.tax >= 0.5} line={monthLine(payslip)} onCareer={onCareer} /> : null;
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
  return (
    <Frame
      taken={taken}
      line={
        taken
          ? monthLine(latest)
          : estimate.untaxed
            ? `Not taken from pay since ${monthName(estimate.untaxed.from)}`
            : monthLine(latest)
      }
      onCareer={onCareer}
    >
      {estimate.toPay >= 50 ? (
        <p className="tax-status-figure">
          <strong>{eur(estimate.toPay)}</strong> still to pay for {estimate.year}, taken from next September
          {grain !== 'month' && estimate.perMonth !== null && `: put aside ${eur(estimate.perMonth)} a month`}
        </p>
      ) : estimate.toPay <= -50 ? (
        <p className="tax-status-figure">About {eur(-estimate.toPay)} back next summer</p>
      ) : (
        <p className="tax-status-figure">About right for {estimate.year}: nothing to put aside</p>
      )}
      {coming !== null && (
        <p className="hint">Your rate is {rateText(coming)} now: pay takes it again within two or three months.</p>
      )}
    </Frame>
  );
}
