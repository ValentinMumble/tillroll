import {
  allExercisableFrom,
  baseGrowth,
  benefitsBetween,
  careerGaps,
  careerJobs,
  careerRaises,
  exercisable,
  lengthOf,
} from '../career';
import {eur, percent} from '../careerText';
import {money} from '../format';
import {dayLabel, periodLabel, today} from '../periods';
import type {Grant, Payslip, TaxNotices} from '../types';

/**
 * Each job, newest first, with each raise of its base salary (when, from, to, by how much) and the stretches with no
 * payslip between them; first, how the base salary grew since the first payslip.
 */
/**
 * An employer's grants (BSPCE, stock options) under its newest job: how many, at what price, how many can be bought
 * today and from when all of them; under it in grey, each grant's count, month and plan, and when they lapse.
 */
function GrantLine({grants}: {grants: Grant[]}) {
  if (grants.length === 0) return null;
  const sorted = [...grants].sort((first, second) => (first.granted < second.granted ? -1 : 1));
  const count = (value: number) => value.toLocaleString('en-GB');
  const total = sorted.reduce((sum, grant) => sum + grant.count, 0);
  const now = sorted.reduce((sum, grant) => sum + exercisable(grant, today()), 0);
  const kinds = new Set(sorted.map(grant => grant.kind));
  const prices = new Set(sorted.map(grant => grant.price));
  const allFrom = sorted.map(allExercisableFrom).sort().at(-1) ?? today();
  const lapse = sorted.map(grant => grant.expires).sort()[0];
  return (
    <div className="career-grants">
      <p>
        <strong>
          {count(total)} {kinds.size === 1 ? sorted[0].kind : 'shares'}
        </strong>
        {prices.size === 1 && ` at ${money(sorted[0].price, 'EUR')}`}: {now >= total ? 'all' : count(now)} can be bought
        now{now < total && `, all from ${dayLabel(allFrom, true)}`}
      </p>
      <p className="muted">
        {sorted
          .map(
            grant =>
              `${count(grant.count)} granted ${periodLabel(grant.granted.slice(0, 7), 'month')} (${grant.plan}${prices.size > 1 ? `, ${money(grant.price, 'EUR')}` : ''})`,
          )
          .join(', ')}{' '}
        · {sorted.length === 1 ? 'they lapse' : 'the first lapse'} in {periodLabel(lapse.slice(0, 7), 'month')}
      </p>
    </div>
  );
}

export function JobList({
  payslips,
  taxNotices,
  grants,
}: {
  payslips: Payslip[];
  taxNotices: TaxNotices;
  grants: Grant[];
}) {
  const latest = payslips.at(-1)?.month ?? '';
  // Each employer's newest job holds its grants.
  const newestJob = new Map<string, string>();
  for (const job of careerJobs(payslips)) newestJob.set(job.employer, job.from);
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
              {newestJob.get(job.employer) === job.from && (
                <GrantLine grants={grants.filter(grant => grant.employer === job.employer)} />
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
