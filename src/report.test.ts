import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {buildReport, rollingAverage, timeAndMoney, trendOf} from './report';
import {toRows} from './rows';
import type {Transaction} from './types';

let lastId = 0;

/** A bank payment, a card one by default, with what a test cares about. */
function payment(fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount' | 'description'>): Transaction {
  lastId += 1;
  return {id: `t${lastId}`, currency: 'EUR', kind: 'card', mcc: null, pending: false, source: 'bank', ...fields};
}

const categories = categoriesFrom([]);
const rowsOf = (transactions: Transaction[]) =>
  toRows(transactions, {rules: {}, categories, merges: {}, labels: {}, paymentCategories: {}});

describe('trendOf', () => {
  it('fits a straight line to the values it is given, the others left out', () => {
    const trend = trendOf([100, 200, null, 400, null]);
    expect(trend?.step).toBeCloseTo(100);
    expect(trend?.first).toBeCloseTo(100);
    expect(trend?.last).toBeCloseTo(500);
  });

  it('needs three values', () => {
    expect(trendOf([100, null, 200])).toBeNull();
  });
});

describe('rollingAverage', () => {
  it('averages each value with its neighbours, leaving the missing ones out', () => {
    expect(rollingAverage([100, 400, 100, null, 300])).toEqual([250, 200, 250, null, 300]);
  });
});

describe('time against money', () => {
  const pace = {days: 4, previous: null, spent: [10, 60], usual: [50, 80, 90, 100]};

  it('compares with what is usually spent by the same day while the period goes', () => {
    expect(timeAndMoney(pace, true, 'week', 'EUR')).toMatchObject({spent: 60, usualByNow: 80, whole: 100, left: 2});
  });

  it('compares with the whole usual period once it is over', () => {
    const over = {...pace, spent: [10, 60, 70, 120]};
    expect(timeAndMoney(over, false, 'week', 'EUR')).toMatchObject({spent: 120, usualByNow: 100, left: 0});
  });
});

describe("the payments behind a month's money in", () => {
  const payOn = (date: string) => payment({description: 'Acme', kind: 'income', amount: 2000, date});
  const transactions = [
    ...['2026-07-28', '2026-08-28', '2026-09-28', '2026-10-28'].map(payOn),
    payment({description: 'Camille Example', kind: 'income', amount: 45, date: '2026-10-12'}),
    payment({description: 'Carrefour', amount: -30, date: '2026-10-03', mcc: '5411'}),
  ];
  const {cameIn, current} = buildReport(rowsOf(transactions), '2026-10', 'month', '2026-10-30', categories);

  it('has the pay of the end of the month before, on its real day, and not the next one', () => {
    expect(cameIn.map(row => row.date).sort()).toEqual(['2026-09-28', '2026-10-12']);
  });

  it('adds up to its figure', () => {
    expect(current.moneyIn).toBe(2045);
    expect(cameIn.reduce((sum, row) => sum + row.amount, 0)).toBe(current.moneyIn);
  });

  it('has what was sold and put in a category apart, off its spending, and no refund', () => {
    const sold = payment({description: 'Someone', kind: 'income', amount: 60, date: '2026-10-14'});
    const refund = payment({description: 'Carrefour', kind: 'refund', amount: 5, date: '2026-10-15', mcc: '5411'});
    const rows = toRows([...transactions, sold, refund], {
      rules: {},
      categories,
      merges: {},
      labels: {},
      paymentCategories: {[sold.id]: 'shopping'},
    });
    const report = buildReport(rows, '2026-10', 'month', '2026-10-30', categories);
    expect(report.sales.map(row => row.id)).toEqual([sold.id]);
    expect(report.current.moneyIn).toBe(2045);
    expect(report.current.categories.get('shopping')).toBe(-60);
    expect([...report.current.sold]).toEqual([['shopping', 60]]);
  });
});

describe('the chart periods', () => {
  // A year and a bit of groceries, more each month, and the same pay on the 5th.
  const transactions: Transaction[] = [];
  for (let step = 0; step < 14; step += 1) {
    const month = new Date(Date.UTC(2025, 8 + step, 1)).toISOString().slice(0, 7);
    transactions.push(
      payment({description: 'Carrefour', amount: -(100 + step * 10), date: `${month}-03`, mcc: '5411'}),
    );
    transactions.push(payment({description: 'Acme', kind: 'income', amount: 2000, date: `${month}-05`}));
  }
  const report = buildReport(rowsOf(transactions), '2026-10', 'month', '2026-10-15', categories);
  const october = report.series.find(item => item.period === '2026-10');

  it('tells what the same month cost a year before', () => {
    expect(october?.lastYear).toBe(110);
  });

  it('counts the pay in each month', () => {
    expect(october?.pay).toBe(2000);
  });

  it('says where the month still going should land, never under what it cost so far', () => {
    expect(october?.projected).not.toBeNull();
    expect(october?.projected ?? 0).toBeGreaterThanOrEqual(october?.total ?? 0);
  });
});
