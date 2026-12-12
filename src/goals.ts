import {periodEnd, periodStart, shiftPeriod} from './periods';
import type {Report} from './report';
import {goalFor, goalMet, putAsideSplit, type SavingsAccount, savedParts} from './savings';
import type {SavingsGoals} from './types';

/**
 * The savings goal as a game (see GoalCard): how each month did, the months in a row that reached it, and how a year
 * stands against its goals' pace. A month is worked out as the Kept chart does: what it kept, what went to savings,
 * and the income tax to put aside first (see putAsideSplit).
 */

/** A month with a savings goal, and how it went. */
export interface GoalMonth {
  month: string;
  goal: number;
  /** What went toward it: what went to savings, less the part of the income tax it had to cover. */
  toward: number;
  met: boolean;
  /** This month, still going: not reached yet is not missed yet. */
  ongoing: boolean;
}

type Column = Pick<Report['series'][number], 'period' | 'moneyIn' | 'total' | 'partial'>;

/** The months of a month chart's columns that have a goal, in their order (oldest first). */
export function goalMonths(
  series: Column[],
  accounts: SavingsAccount[],
  goals: SavingsGoals,
  taxFor: (month: string) => number,
): GoalMonth[] {
  return series.flatMap(item => {
    const goal = goalFor(goals, item.period);
    if (goal === null) return [];
    const saved = savedParts(accounts, periodStart(item.period, 'month'), periodEnd(item.period, 'month')).reduce(
      (sum, part) => sum + part.net,
      0,
    );
    const {towardGoal} = putAsideSplit(item.moneyIn - item.total, saved, taxFor(item.period));
    return [
      {
        month: item.period,
        goal,
        toward: towardGoal,
        met: goalMet(towardGoal, goal),
        ongoing: item.partial === 'ongoing',
      },
    ];
  });
}

/**
 * The months in a row that reached their goal up to now, and the longest such run. This month counts once reached,
 * and does not break the run before; months with no goal are skipped.
 */
export function goalStreaks(months: GoalMonth[]) {
  let current = 0;
  let best = 0;
  for (const month of months) {
    if (month.met) {
      current += 1;
      best = Math.max(best, current);
    } else if (!month.ongoing) {
      current = 0;
    }
  }
  return {current, best};
}

/** The months of a year, January first. */
export const monthsOf = (year: string) =>
  Array.from({length: 12}, (_item, index) => shiftPeriod(`${year}-01`, 'month', index));

/**
 * A year against its goals: what its months' goals add up to (but the months before the first payment), what went
 * toward them so far, and where it would be by today at the goals' pace (this month's goal counted by the days gone);
 * then how many of its settled months (over, or reached) reached theirs. None when the year has no goal.
 */
export function goalYear(months: GoalMonth[], goals: SavingsGoals, year: string, firstMonth: string, now: string) {
  const byMonth = new Map(months.map(month => [month.month, month]));
  const thisMonth = now.slice(0, 7);
  const daysGone = Number(now.slice(8, 10)) / Number(periodEnd(thisMonth, 'month').slice(8, 10));
  let target = 0;
  let done = 0;
  let expected = 0;
  let met = 0;
  let over = 0;
  for (const month of monthsOf(year)) {
    const goal = goalFor(goals, month);
    if (goal === null || month < firstMonth) continue;
    target += goal;
    if (month > thisMonth) continue;
    const result = byMonth.get(month);
    done += result?.toward ?? 0;
    expected += month < thisMonth ? goal : goal * daysGone;
    // A month is settled once over, or once reached: this month counts when it has.
    if (month < thisMonth || result?.met) over += 1;
    if (result?.met) met += 1;
  }
  if (target < 0.5) return null;
  return {target, done, expected, met, over, finished: `${year}-12` < thisMonth};
}
