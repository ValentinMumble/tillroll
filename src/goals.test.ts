import {describe, expect, it} from 'vitest';
import {type GoalMonth, goalMonths, goalStreaks, goalYear} from './goals';
import type {Row} from './rows';
import type {SavingsAccount} from './savings';

/** A savings account with one move a month, paid in (made-up amounts). */
const account = (moves: [string, number][]) =>
  ({
    name: 'Livret',
    moves: moves.map(([date, amount]) => ({id: date, date, amount: -amount, category: 'savings'}) as Row),
  }) as SavingsAccount;

const month = (name: string, toward: number, goal = 500, ongoing = false): GoalMonth => ({
  month: name,
  goal,
  toward,
  met: toward >= goal - 0.5,
  ongoing,
});

describe('goalMonths', () => {
  it('works a month out as the Kept chart does: the income tax first from what stayed in the bank', () => {
    const series = [
      {period: '2026-03', moneyIn: 3000, total: 2000, partial: null},
      {period: '2026-04', moneyIn: 3000, total: 2400, partial: null},
    ];
    const accounts = [
      account([
        ['2026-03-05', 500],
        ['2026-04-05', 500],
      ]),
    ];
    // March kept 1,000 (500 in the bank covers the 300 tax); April kept 600 (100 in the bank, 200 from savings).
    const months = goalMonths(series, accounts, {'2026-01': 500}, () => 300);
    expect(months.map(({month: name, toward, met}) => [name, toward, met])).toEqual([
      ['2026-03', 500, true],
      ['2026-04', 300, false],
    ]);
  });

  it('leaves out the months with no goal', () => {
    const series = [{period: '2025-12', moneyIn: 3000, total: 2000, partial: null}];
    expect(goalMonths(series, [], {'2026-01': 500}, () => 0)).toEqual([]);
  });
});

describe('goalStreaks', () => {
  it('counts the months in a row that reached the goal, and the longest run', () => {
    const months = [
      month('2026-01', 500),
      month('2026-02', 600),
      month('2026-03', 100),
      month('2026-04', 500),
      month('2026-05', 520),
    ];
    expect(goalStreaks(months)).toEqual({current: 2, best: 2});
    expect(goalStreaks([...months.slice(0, 2), month('2026-03', 700)])).toEqual({current: 3, best: 3});
  });

  it('does not break the run on this month before it is reached, and counts it once it is', () => {
    const before = [month('2026-10', 500), month('2026-11', 500)];
    expect(goalStreaks([...before, month('2026-12', 100, 500, true)])).toEqual({current: 2, best: 2});
    expect(goalStreaks([...before, month('2026-12', 500, 500, true)])).toEqual({current: 3, best: 3});
  });
});

describe('goalYear', () => {
  const goals = {'2026-01': 500, '2026-07': 800};

  it("adds up the year's goals and compares what went toward them with the pace by today", () => {
    const months = ['01', '02', '03', '04', '05'].map(name => month(`2026-${name}`, 600));
    // Mid-June: five months at 600 against five full months and half of June's 500.
    const standing = goalYear([...months, month('2026-06', 0, 500, true)], goals, '2026', '2024-01', '2026-06-15');
    expect(standing).toEqual({target: 7800, done: 3000, expected: 2750, met: 5, over: 5, finished: false});
  });

  it('leaves out the months before the first payment, and has none for a year with no goal', () => {
    const standing = goalYear([month('2026-12', 500)], goals, '2026', '2026-12', '2027-01-10');
    expect(standing).toEqual({target: 800, done: 500, expected: 800, met: 1, over: 1, finished: true});
    expect(goalYear([], goals, '2025', '2024-01', '2026-06-15')).toBeNull();
  });
});
