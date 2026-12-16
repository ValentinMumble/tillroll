import {useMemo} from 'react';
import type {Categories} from '../categories';
import {money} from '../format';
import {goalMonths, goalStreaks, goalYear} from '../goals';
import {today} from '../periods';
import {buildReport} from '../report';
import type {Row} from '../rows';
import type {SavingsAccount} from '../savings';
import type {SavingsGoals} from '../types';
import {GoalRing} from './GoalRing';
import {Info} from './Info';

interface Props {
  /** The payments of one currency, newest first. */
  rows: Row[];
  categories: Categories;
  savings: SavingsAccount[];
  goals: SavingsGoals;
  /** The income tax a month puts aside (see taxPutAsideBy): the goal comes on top of it. */
  taxFor: (month: string) => number;
  /** The year it tells: the period's, or this year for all time. */
  year: string;
  /** Whether the chart above has months, so rings to explain: a chart of years has none. */
  hasRings: boolean;
  currency: string;
}

/**
 * The year's savings goal in a sentence, under the rings of the months (see KeptChart), with a ring as their key: what
 * went toward it, in how many months it was reached, how far ahead of or behind its pace it is, and the months in a
 * row that reached it. None in a year with no goal.
 */
export function GoalLine({rows, categories, savings, goals, taxFor, year, hasRings, currency}: Props) {
  const now = today();
  // The months since the first goal, with the maths of the kept chart, to count the streaks over all of them.
  const months = useMemo(() => {
    const firstGoal = Object.keys(goals).sort()[0];
    if (!firstGoal || rows.length === 0) return [];
    const last = now.slice(0, 7);
    const count =
      (Number(last.slice(0, 4)) - Number(firstGoal.slice(0, 4))) * 12 +
      Number(last.slice(5)) -
      Number(firstGoal.slice(5)) +
      1;
    const report = buildReport(rows, last, 'month', now, categories, Math.ceil(count / 12));
    return goalMonths(report.series, savings, goals, taxFor);
  }, [rows, categories, savings, goals, taxFor, now]);
  const firstMonth = rows.at(-1)?.date.slice(0, 7) ?? now.slice(0, 7);
  const standing = goalYear(months, goals, year, firstMonth, now);
  if (!standing) return null;
  const {target, done, expected, met, over, finished} = standing;
  const ahead = done - expected;
  const {current: inARow, best} = goalStreaks(months);

  const pace = finished
    ? done >= target - 0.5
      ? {words: '✓ the year reached its goals', good: true}
      : {words: `${money(target - done, currency)} short of its goals`, good: false}
    : ahead >= 0.5
      ? {words: `${money(ahead, currency)} ahead of pace`, good: true}
      : ahead <= -0.5
        ? {words: `${money(-ahead, currency)} behind pace`, good: false}
        : {words: 'on pace', good: true};

  return (
    <p className="goal-line">
      {hasRings && <GoalRing share={0.65} met={false} />}
      <span>
        {hasRings ? `How much of each month's goal went to savings. In ${year}: ` : `Savings goals in ${year}: `}
        {money(done, currency)} of {money(target, currency)},{' '}
        {over > 0 && `reached in ${met} of ${over} month${over === 1 ? '' : 's'}, `}
        <span className={pace.good ? 'is-up-good' : 'is-down-bad'}>{pace.words}</span>
        {year === now.slice(0, 4) &&
          inARow > 1 &&
          `, 🔥 ${inARow} in a row${best > inARow ? ` (best ${best})` : ''}`}.{' '}
        <Info label="About the savings goal">
          What went toward the goal each month: what went to savings, less the part of the income tax that what stayed
          in the bank did not cover. The pace is what the goals add up to by today.
        </Info>
      </span>
    </p>
  );
}
