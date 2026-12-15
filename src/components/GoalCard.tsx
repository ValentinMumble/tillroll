import {useMemo} from 'react';
import type {Categories} from '../categories';
import {money} from '../format';
import {goalMonths, goalStreaks, goalYear, monthsOf} from '../goals';
import {MONTHS, periodLabel, today} from '../periods';
import {buildReport} from '../report';
import type {Row} from '../rows';
import {goalFor, goalWords, type SavingsAccount} from '../savings';
import type {SavingsGoals} from '../types';
import {Info} from './Info';

interface Props {
  /** The payments of one currency, newest first. */
  rows: Row[];
  categories: Categories;
  savings: SavingsAccount[];
  goals: SavingsGoals;
  /** The income tax each month puts aside, which the goal comes on top of. */
  taxFor: (month: string) => number;
  /** The year shown: the chosen period's. */
  year: string;
  currency: string;
}

/**
 * The savings goal as a game, for the year shown: what went toward it against its goals (a yellow bar with a mark where
 * the goals' pace is by today, and how far ahead or behind), then a punch card of its twelve months (punched in yellow
 * when reached) and the months in a row that reached it. None for a year with no goal.
 */
export function GoalCard({rows, categories, savings, goals, taxFor, year, currency}: Props) {
  const now = today();
  // Every month from the first goal to the latest payment, from one month chart long enough to hold them all.
  const months = useMemo(() => {
    const firstGoal = Object.keys(goals).sort()[0];
    const last = rows[0]?.date.slice(0, 7);
    if (!firstGoal || !last || firstGoal > last) return [];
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
  const thisMonth = now.slice(0, 7);
  const isThisYear = year === now.slice(0, 4);
  const streaks = goalStreaks(months);
  const ahead = done - expected;
  const share = (amount: number) => `${Math.min(Math.max(amount / target, 0), 1) * 100}%`;
  const byMonth = new Map(months.map(month => [month.month, month]));
  const run =
    isThisYear && streaks.current > 0
      ? `🔥 ${streaks.current} month${streaks.current === 1 ? '' : 's'} in a row${streaks.best > streaks.current ? `, best ${streaks.best}` : ''}`
      : over > 0
        ? `Reached in ${met} of ${over} month${over === 1 ? '' : 's'}${isThisYear && streaks.best > 1 ? `, best run ${streaks.best} in a row` : ''}`
        : '';

  const pace = finished
    ? done >= target - 0.5
      ? {words: '✓ The year reached its goals', good: true}
      : {words: `${money(target - done, currency)} short of its goals`, good: false}
    : ahead >= 0.5
      ? {words: `${money(ahead, currency)} ahead of pace`, good: true}
      : ahead <= -0.5
        ? {words: `${money(-ahead, currency)} behind pace`, good: false}
        : {words: 'On pace', good: true};

  return (
    <section className="card goal-card">
      <header className="card-head">
        <h2>Savings goal in {year}</h2>
        <span className="view-total">{money(done, currency)}</span>
        <span className="hint">of {money(target, currency)}</span>
        <Info label="About the savings goal">
          What went toward the goal each month: what went to savings, less the part of the income tax that what stayed
          in the bank did not cover. The mark on the bar is where the goals' pace is by today.
        </Info>
      </header>
      <div
        className="goal-pace"
        role="img"
        aria-label={`${money(done, currency)} of ${money(target, currency)}${finished ? '' : `, ${money(expected, currency)} by today at the goals' pace`}`}
      >
        <span className="goal-pace-fill" style={{width: share(done)}} />
        {!finished && <span className="goal-pace-mark" style={{left: share(expected)}} />}
      </div>
      <p className={`goal-pace-words ${pace.good ? 'is-up-good' : 'is-down-bad'}`}>{pace.words}</p>
      <ol className="punch-card" aria-label={`Each month of ${year}`}>
        {monthsOf(year).map((month, index) => {
          const goal = goalFor(goals, month);
          const result = byMonth.get(month);
          const name = periodLabel(month, 'month');
          const state =
            goal === null || month < firstMonth
              ? 'none'
              : month > thisMonth
                ? 'future'
                : result?.met
                  ? 'met'
                  : month === thisMonth
                    ? 'ongoing'
                    : 'missed';
          const words =
            state === 'none'
              ? 'no goal'
              : state === 'future'
                ? `${money(goal ?? 0, currency)} goal`
                : `${goalWords(result?.toward ?? 0, goal ?? 0, currency)}${state === 'ongoing' ? ', so far' : ''}`;
          return (
            <li key={month} className={`punch is-${state}`} title={`${name}: ${words}`}>
              <span className="punch-hole" aria-hidden="true" />
              <span className="punch-month" aria-hidden="true">
                <span className="punch-long">{MONTHS[index]}</span>
                <span className="punch-short">{MONTHS[index].slice(0, 1)}</span>
              </span>
              <span className="visually-hidden">
                {name}: {words}
              </span>
            </li>
          );
        })}
      </ol>
      {run && <p className="punch-streak">{run}</p>}
    </section>
  );
}
