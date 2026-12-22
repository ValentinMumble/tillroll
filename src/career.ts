import {incomeTaxAlone} from './incomeTax';
import {shiftPeriod} from './periods';
import type {Grant, Payslip, TaxNotices, TaxRate} from './types';

/** The payslips oldest first. */
export const byMonth = (payslips: Payslip[]) =>
  [...payslips].sort((first, second) => (first.month < second.month ? -1 : first.month > second.month ? 1 : 0));

/** The middle value: a bonus month does not pull it. */
export function usual(values: number[]) {
  const sorted = [...values].sort((first, second) => first - second);
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** A year's payslips added up. */
export interface CareerYear {
  year: string;
  payslips: number;
  gross: number;
  contributions: number;
  employerContributions: number;
  taxable: number;
  tax: number;
  net: number;
}

/** Each year with payslips, oldest first. */
export function careerYears(payslips: Payslip[]): CareerYear[] {
  const years = new Map<string, CareerYear>();
  for (const payslip of payslips) {
    const year = payslip.month.slice(0, 4);
    const sum = years.get(year) ?? {
      year,
      payslips: 0,
      gross: 0,
      contributions: 0,
      employerContributions: 0,
      taxable: 0,
      tax: 0,
      net: 0,
    };
    sum.payslips += 1;
    sum.gross += payslip.gross;
    sum.contributions += payslip.contributions;
    sum.employerContributions += payslip.employerContributions;
    sum.taxable += payslip.taxable;
    sum.tax += payslip.tax;
    sum.net += payslip.net;
    years.set(year, sum);
  }
  return [...years.values()].sort((first, second) => (first.year < second.year ? -1 : 1));
}

/**
 * A job: the months one employer paid under one job title, back to back. Its pay is the base salary of its first month
 * and of its last (bonuses, on-call and a short first month left out), or the usual gross of its first and last three
 * months for payslips that name no base.
 */
export interface Job {
  employer: string;
  job: string | null;
  from: string;
  to: string;
  payslips: number;
  firstGross: number;
  lastGross: number;
}

export function careerJobs(payslips: Payslip[]): Job[] {
  const jobs: {employer: string; job: string | null; months: Payslip[]}[] = [];
  for (const payslip of byMonth(payslips)) {
    const last = jobs.at(-1);
    if (last && last.employer === payslip.employer && last.job === payslip.job) last.months.push(payslip);
    else jobs.push({employer: payslip.employer, job: payslip.job, months: [payslip]});
  }
  return jobs.map(({employer, job, months}) => ({
    employer,
    job,
    from: months[0].month,
    to: months.at(-1)?.month ?? months[0].month,
    payslips: months.length,
    firstGross: months[0].base ?? usual(months.slice(0, 3).map(payslip => payslip.gross)),
    lastGross: months.at(-1)?.base ?? usual(months.slice(-3).map(payslip => payslip.gross)),
  }));
}

/** A rise of the base salary from one payslip to the next at the same employer. */
export interface Raise {
  month: string;
  employer: string;
  from: number;
  to: number;
}

export function careerRaises(payslips: Payslip[]): Raise[] {
  const sorted = byMonth(payslips);
  return sorted.flatMap((payslip, index) => {
    const before = sorted[index - 1];
    if (!before || before.employer !== payslip.employer || before.base === null || payslip.base === null) return [];
    return payslip.base > before.base + 0.5
      ? [{month: payslip.month, employer: payslip.employer, from: before.base, to: payslip.base}]
      : [];
  });
}

/**
 * How the base salary grew from the first payslip to the latest: the times it grew, and the yearly rate that compounds
 * to it. Null with no base, or less than a year apart.
 */
export function baseGrowth(payslips: Payslip[]) {
  const withBase = byMonth(payslips).filter(payslip => payslip.base !== null);
  const first = withBase[0];
  const last = withBase.at(-1);
  if (!first?.base || !last?.base) return null;
  const months =
    (Number(last.month.slice(0, 4)) - Number(first.month.slice(0, 4))) * 12 +
    Number(last.month.slice(5, 7)) -
    Number(first.month.slice(5, 7));
  if (months < 12) return null;
  const times = last.base / first.base;
  return {from: first, to: last, times, yearly: times ** (12 / months) - 1};
}

/** The stretches of two months or more with no payslip between two that have one. */
export function careerGaps(payslips: Payslip[]): {from: string; to: string}[] {
  const months = [...new Set(byMonth(payslips).map(payslip => payslip.month))];
  const gaps: {from: string; to: string}[] = [];
  for (let index = 1; index < months.length; index += 1) {
    const from = shiftPeriod(months[index - 1], 'month', 1);
    const to = shiftPeriod(months[index], 'month', -1);
    if (from < to) gaps.push({from, to});
  }
  return gaps;
}

/**
 * The income tax still to come for the months no tax was taken from pay at the end of the latest year (a 0% rate after
 * a rate above it): their taxable pay at that earlier rate. Null when tax was taken all along.
 */
export function untaxedMonths(payslips: Payslip[]) {
  const sorted = byMonth(payslips);
  const latest = sorted.at(-1);
  if (!latest || (latest.taxRate ?? 0) > 0 || latest.month < '2019') return null;
  const untaxed: Payslip[] = [];
  for (const payslip of [...sorted].reverse()) {
    if ((payslip.taxRate ?? 0) > 0 || payslip.month < '2019') break;
    untaxed.unshift(payslip);
  }
  const rate = sorted.findLast(payslip => (payslip.taxRate ?? 0) > 0)?.taxRate;
  if (!rate) return null;
  const taxable = untaxed.reduce((sum, payslip) => sum + payslip.taxable, 0);
  return {from: untaxed[0].month, to: latest.month, months: untaxed.length, rate, taxable, tax: (taxable * rate) / 100};
}

/**
 * The latest year's income tax for one person taxed alone (see incomeTaxAlone), on its taxable pay to December: the
 * payslips so far, and each month still to come as the latest base salary plus what the same month brought on top a
 * year before (the holiday bonus in December), at the latest payslip's share of taxable in gross. What is still to pay
 * is that tax less what pay had taken and will take, at the latest payslip's rate or, two months after it was typed,
 * the rate from impots.gouv.fr (`rateNow`); spread over the year's months pay took none of, so far and to come
 * (`untaxedOfYear`), it is what to put aside for each. Null before 2019 (no tax taken from pay) or with no payslip.
 */
export function yearEstimate(payslips: Payslip[], rateNow: TaxRate | null = null) {
  const sorted = byMonth(payslips);
  const latest = sorted.at(-1);
  if (!latest || latest.month < '2019') return null;
  const year = latest.month.slice(0, 4);
  const ofYear = sorted.filter(payslip => payslip.month.startsWith(year));
  const taxableSoFar = ofYear.reduce((sum, payslip) => sum + payslip.taxable, 0);
  const taken = ofYear.reduce((sum, payslip) => sum + payslip.tax, 0);
  const share = latest.gross > 0 ? latest.taxable / latest.gross : 0;
  const coming: {month: string; taxable: number; extras: number}[] = [];
  for (
    let month = shiftPeriod(latest.month, 'month', 1);
    month.startsWith(year);
    month = shiftPeriod(month, 'month', 1)
  ) {
    const yearBefore = sorted.find(
      payslip => payslip.month === shiftPeriod(month, 'month', -12) && payslip.employer === latest.employer,
    );
    const extras = (yearBefore?.extras ?? []).reduce((sum, extra) => sum + extra.amount, 0);
    coming.push({month, taxable: ((latest.base ?? latest.gross) + extras) * share, extras});
  }
  const projected = taxableSoFar + coming.reduce((sum, item) => sum + item.taxable, 0);
  // The months to come are taxed at the latest payslip's rate, or the one typed from impots.gouv.fr from two months
  // after it was typed: pay takes a new rate two or three months later, and counting it sooner would save too little.
  const typedFrom = rateNow ? shiftPeriod(rateNow.set.slice(0, 7), 'month', 2) : null;
  const rateOf = (month: string) => (rateNow && typedFrom && month >= typedFrom ? rateNow.rate : (latest.taxRate ?? 0));
  const toBeTaken = coming.reduce((sum, item) => sum + (item.taxable * rateOf(item.month)) / 100, 0);
  const {tax, scaleYear, proposed} = incomeTaxAlone(projected, year);
  const toPay = tax - taken - toBeTaken;
  // Only once pay has been taxed: before its first rate, no tax is what to expect.
  const firstTaxed = sorted.find(payslip => (payslip.taxRate ?? 0) > 0)?.month;
  const untaxedOfYear = firstTaxed
    ? [
        ...ofYear.filter(payslip => !payslip.taxRate && payslip.month > firstTaxed).map(payslip => payslip.month),
        ...coming.filter(item => !rateOf(item.month)).map(item => item.month),
      ]
    : [];
  return {
    year,
    latest: latest.month,
    taxableSoFar,
    projected,
    coming: coming.length,
    /** The first month still to come. */
    next: coming[0]?.month ?? latest.month,
    comingExtras: coming.reduce((sum, item) => sum + item.extras, 0),
    tax,
    taken,
    toBeTaken,
    toPay,
    untaxed: untaxedMonths(payslips),
    untaxedOfYear,
    perMonth: untaxedOfYear.length > 0 && toPay > 0 ? toPay / untaxedOfYear.length : null,
    scaleYear,
    proposed,
  };
}

/**
 * The income tax a month puts aside (see yearEstimate): its share of what is still to pay when its own pay took none;
 * 0 for a month whose pay is taxed, so it goes by itself once pay takes tax again, and stays on the months before.
 */
export function taxPutAside(estimate: ReturnType<typeof yearEstimate>, month: string) {
  return estimate?.untaxedOfYear.includes(month) ? (estimate.perMonth ?? 0) : 0;
}

/**
 * The income tax each month puts aside (see taxPutAside), each from its own year's estimate on the payslips to the end
 * of that year. A month lives on the pay of the payslip before it (paid at the end of that month), so it goes by that
 * payslip: the month after the first one that takes tax again puts nothing aside.
 */
export function taxPutAsideBy(payslips: Payslip[], rateNow: TaxRate | null = null) {
  const byYear = new Map<string, ReturnType<typeof yearEstimate>>();
  return (month: string) => {
    const paid = shiftPeriod(month, 'month', -1);
    const year = paid.slice(0, 4);
    if (!byYear.has(year)) {
      byYear.set(
        year,
        yearEstimate(
          payslips.filter(payslip => payslip.month.slice(0, 4) <= year),
          rateNow,
        ),
      );
    }
    return taxPutAside(byYear.get(year) ?? null, paid);
  };
}

/**
 * The unemployment benefits of a stretch with no payslip, from the tax notices: benefits are declared with the salaries,
 * so in each of its years what the notice gives the first declarant beyond the payslips' taxable pay. 0 with no notice.
 */
export function benefitsBetween(gap: {from: string; to: string}, payslips: Payslip[], notices: TaxNotices) {
  let benefits = 0;
  for (let year = Number(gap.from.slice(0, 4)); year <= Number(gap.to.slice(0, 4)); year += 1) {
    const declared = notices[String(year)]?.salaries;
    if (!declared) continue;
    const paid = payslips
      .filter(payslip => payslip.month.startsWith(String(year)))
      .reduce((sum, payslip) => sum + payslip.taxable, 0);
    if (declared - paid > 100) benefits += declared - paid;
  }
  return benefits;
}

/** How long from one month to another, both counted, in words: "3 years 2 months", "8 months". */
export function lengthOf(from: string, to: string) {
  const months =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7)) + 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const words = [
    years > 0 ? `${years} ${years === 1 ? 'year' : 'years'}` : '',
    rest > 0 ? `${rest} ${rest === 1 ? 'month' : 'months'}` : '',
  ];
  return words.filter(Boolean).join(' ');
}

/** The full three months from a grant's cliff to a day (none before it), as the letters count them. */
function quartersSince(cliff: string, day: string) {
  const months =
    (Number(day.slice(0, 4)) - Number(cliff.slice(0, 4))) * 12 +
    Number(day.slice(5, 7)) -
    Number(cliff.slice(5, 7)) -
    (day.slice(8) < cliff.slice(8) ? 1 : 0);
  return Math.floor(months / 3);
}

/**
 * How many of a grant can be bought on a day: none before its cliff, its share at the cliff, then a share more at the
 * end of each full three months after it, rounded down, all of them at most.
 */
export function exercisable(grant: Grant, day: string) {
  if (day < grant.cliff) return 0;
  const share = Math.min(1, grant.atCliff + quartersSince(grant.cliff, day) * grant.quarterly);
  return Math.floor(grant.count * share + 1e-9);
}

/** The first day all of a grant can be bought. */
export function allExercisableFrom(grant: Grant) {
  const quarters = grant.quarterly > 0 ? Math.max(0, Math.ceil((1 - grant.atCliff) / grant.quarterly - 1e-9)) : 0;
  return `${shiftPeriod(grant.cliff.slice(0, 7), 'month', quarters * 3)}-${grant.cliff.slice(8)}`;
}
