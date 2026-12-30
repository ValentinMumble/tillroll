import {money} from './format';
import {dayLabel} from './periods';
import type {Payslip, TaxRate} from './types';

/*
 * How Career words its figures: French payslips, so euros.
 */

/** Payslips are in euros: French ones. */
const EUR = 'EUR';

export const eur = (value: number) => money(value, EUR);

/** Income tax was taken from pay from January 2019 on (prélèvement à la source); before, it was paid apart. */
export const WITHHELD_FROM = '2019';

/** A month's name alone ("November"), under its year's heading. */
export const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {month: 'long', timeZone: 'UTC'});

/** A rate as France writes it: "9,8 %" reads 9.8%. */
export const rateText = (rate: number) => `${rate.toLocaleString('en-GB', {maximumFractionDigits: 2})}%`;

/** The income tax rate now: the one typed from impots.gouv.fr, else the latest payslip's; null before 2019. */
export function rateNowOf(payslips: Payslip[], taxRate: TaxRate | null) {
  const latest = payslips.at(-1);
  if (!latest || latest.month < WITHHELD_FROM) return null;
  return taxRate
    ? {
        rate: taxRate.rate,
        words: `${rateText(taxRate.rate)} now, from impots.gouv.fr on ${dayLabel(taxRate.set, true)}`,
      }
    : {rate: latest.taxRate ?? 0, words: `${rateText(latest.taxRate ?? 0)} on the ${monthName(latest.month)} payslip`};
}

export const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '');
