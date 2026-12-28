import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {buildReport} from './report';
import {toRows} from './rows';
import type {Transaction} from './types';

let lastId = 0;
const payment = (description: string, date: string, amount: number, fields: Partial<Transaction> = {}): Transaction => {
  lastId += 1;
  return {
    id: `y${lastId}`,
    description,
    date,
    amount: -amount,
    currency: 'EUR',
    kind: 'card',
    mcc: null,
    pending: false,
    source: 'bank',
    ...fields,
  };
};

const categories = categoriesFrom([]);
function yearAheadOn(transactions: Transaction[], day = '2026-12-20') {
  // Something bought that day, so the period has data to its end.
  const rows = toRows([...transactions, payment('Lantern', day, 7)], {
    rules: {},
    categories,
    merges: {},
    labels: {},
    paymentCategories: {},
  });
  const {yearAhead} = buildReport(rows, day.slice(0, 7), 'month', day, categories);
  if (!yearAhead) throw new Error('No year ahead');
  return yearAhead;
}

/** A regular payment on the 5th of each of the months to December 2026. */
const monthly = (description: string, price: (stepsBack: number) => number, months = 14) =>
  Array.from({length: months}, (_value, step) =>
    payment(description, `${new Date(Date.UTC(2026, 11 - step, 5)).toISOString().slice(0, 10)}`, price(step)),
  );

describe('the bills that come once a year', () => {
  it('finds one charged twice a year apart, and says when it comes back and what it cost before', () => {
    const {yearly, total} = yearAheadOn([
      payment('Zephyr maps', '2026-07-07', 24),
      payment('Zephyr maps', '2025-07-05', 20),
    ]);
    expect(yearly).toMatchObject([{name: 'Zephyr maps', price: 24, yearly: 24, next: '2027-07-07', yearAgo: 20}]);
    expect(total).toBe(24);
  });

  it('puts the next one first', () => {
    const {yearly} = yearAheadOn([
      payment('Zephyr maps', '2026-07-07', 24),
      payment('Zephyr maps', '2025-07-07', 24),
      payment('Quince hosting', '2026-03-21', 90),
      payment('Quince hosting', '2025-03-21', 90),
    ]);
    expect(yearly.map(item => item.name)).toEqual(['Quince hosting', 'Zephyr maps']);
  });

  it.each([
    [
      'a shop with a visit in between',
      [
        ['2026-07-07', 24],
        ['2026-02-01', 11],
        ['2025-07-07', 24],
      ],
    ],
    [
      'a visit a year and three weeks later',
      [
        ['2026-07-28', 24],
        ['2025-07-07', 24],
      ],
    ],
    [
      'a price that doubled',
      [
        ['2026-07-07', 48],
        ['2025-07-07', 24],
      ],
    ],
    [
      'one that did not come back',
      [
        ['2025-07-07', 24],
        ['2024-07-07', 24],
      ],
    ],
    ['one seen once', [['2026-07-07', 24]]],
  ] as [string, [string, number][]][])('leaves out %s', (_case, charges) => {
    expect(yearAheadOn(charges.map(([date, amount]) => payment('Zephyr maps', date, amount))).yearly).toEqual([]);
  });

  it('leaves out a transfer', () => {
    const gifts = ['2026-07-07', '2025-07-07'].map(date => payment('Robin Vale', date, 30, {kind: 'transfer'}));
    expect(yearAheadOn(gifts).yearly).toEqual([]);
  });

  it('keeps a bill a few weeks late', () => {
    const late = ['2025-12-01', '2024-12-01'].map(date => payment('Zephyr maps', date, 24));
    expect(yearAheadOn(late).yearly).toHaveLength(1);
  });
});

describe('the regular payments over a year', () => {
  it('count twelve times, beside what they cost a year before', () => {
    const {monthly: found, total} = yearAheadOn(monthly('Tidal gym', step => (step < 8 ? 15 : 10)));
    expect(found).toMatchObject([{name: 'Tidal gym', price: 15, yearly: 180, yearAgo: 10}]);
    expect(total).toBe(180);
  });

  it('have no price a year before when they are newer', () => {
    expect(yearAheadOn(monthly('Tidal gym', () => 15, 5)).monthly[0].yearAgo).toBeNull();
  });
});
