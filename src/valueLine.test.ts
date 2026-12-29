import {describe, expect, it} from 'vitest';
import type {SavingsAccount} from './savings';
import {lineToToday, valueLine} from './valueLine';

/** A made-up livret: what was paid in (or taken out, negative) by day. */
const livret = (paid: Record<string, number>) =>
  ({
    flows: Object.entries(paid)
      .map(([date, amount]) => ({date, amount: -amount}))
      .reverse(),
  }) as SavingsAccount;

const pointsOf = (line: {date: string; value: number}[]) => line.map(({date, value}) => `${date} ${value}`);

describe('the line of an account over time', () => {
  it('steps on each day money moved, up and down, through the values typed', () => {
    const line = valueLine(
      livret({'2026-02-04': 100, '2026-02-20': -50}),
      [
        {date: '2026-01-31', value: 1000},
        {date: '2026-02-28', value: 1050},
      ],
      '2026-01-01',
    );
    expect(pointsOf(line)).toEqual([
      '2026-01-31 1000',
      '2026-02-04 1000',
      '2026-02-04 1100',
      '2026-02-20 1100',
      '2026-02-20 1050',
      '2026-02-28 1050',
    ]);
  });

  it('spreads what it grew evenly over the days between', () => {
    const line = valueLine(
      livret({'2026-01-06': 100}),
      [
        {date: '2026-01-01', value: 1000},
        {date: '2026-01-11', value: 1120},
      ],
      '2026-01-01',
    );
    expect(pointsOf(line)).toEqual(['2026-01-01 1000', '2026-01-06 1010', '2026-01-06 1110', '2026-01-11 1120']);
  });

  it('works back to the first day of the payments known, then curves to an older value', () => {
    const line = valueLine(
      livret({'2025-06-04': 100, '2025-07-04': 100}),
      [
        {date: '2020-01-31', value: 500},
        {date: '2025-12-31', value: 900},
      ],
      '2025-06-01',
    );
    expect(pointsOf(line).slice(0, 4)).toEqual([
      '2020-01-31 500',
      '2025-05-31 700',
      '2025-06-04 700',
      '2025-06-04 800',
    ]);
    // Only the steps are straight.
    expect(line.map(point => Boolean(point.straight))).toEqual([false, false, true, true, true, true, true]);
  });

  it('keeps the values alone with no payment between them, none known, or one missing', () => {
    const values = [
      {date: '2026-01-31', value: 100},
      {date: '2026-03-31', value: 120},
    ];
    expect(valueLine(livret({'2026-04-02': 50}), values, '2026-01-01')).toEqual(values);
    expect(valueLine(livret({'2026-02-02': 50}), values)).toEqual(values);
    expect(valueLine(livret({'2026-02-02': -500}), values, '2026-01-01')).toEqual(values);
  });

  it('goes on to today in the same steps', () => {
    const line = lineToToday(livret({'2026-02-04': 100}), {date: '2026-01-31', value: 1000}, '2026-02-10');
    expect(pointsOf(line)).toEqual(['2026-02-04 1000', '2026-02-04 1100', '2026-02-10 1100']);
  });
});
