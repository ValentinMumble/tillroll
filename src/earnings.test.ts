import {describe, expect, it} from 'vitest';
import {earningsOf, interestPaid, yearlyRate} from './earnings';
import type {Flow, SavingsAccount} from './savings';
import type {SavingsValue} from './types';
import {accountFigures} from './worth';

const account = (name: string, key: string, flows: Flow[] = []): SavingsAccount => ({
  key,
  name,
  flows,
  moves: [],
  months: [],
  added: false,
  bank: null,
  paidIn: 0,
  takenOut: 0,
  first: flows.at(-1)?.date ?? null,
});

const at3 = (amount: number) => amount * 0.03;

const earned = (item: SavingsAccount, values: SavingsValue[]) => earningsOf(item, accountFigures(item, values));

describe('interestPaid', () => {
  it('pays a full year on what was held all year', () => {
    expect(interestPaid({date: '2024-12-31', value: 1000}, '2025-12-31', [], at3)).toBeCloseTo(30);
  });

  it('adds the interest to what is held each 31 December', () => {
    expect(interestPaid({date: '2024-12-31', value: 1000}, '2026-12-31', [], at3)).toBeCloseTo(60.9);
  });

  it('counts a payment from its day, and money taken out up to its day', () => {
    const paidIn = [{date: '2025-07-02', amount: -1000}];
    expect(interestPaid({date: '2024-12-31', value: 0}, '2025-12-31', paidIn, at3)).toBeCloseTo((30 * 182) / 365);
    const takenOut = [{date: '2025-07-02', amount: 1000}];
    expect(interestPaid({date: '2024-12-31', value: 1000}, '2025-12-31', takenOut, at3)).toBeCloseTo((30 * 183) / 365);
  });
});

describe('yearlyRate', () => {
  it('is the growth over a year', () => {
    expect(yearlyRate({date: '2025-01-01', value: 1000}, {date: '2026-01-01', value: 1050}, [])).toBeCloseTo(5, 1);
    expect(yearlyRate({date: '2025-01-01', value: 1000}, {date: '2026-01-01', value: 900}, [])).toBeCloseTo(-10, 1);
  });

  it('counts each payment from its own day', () => {
    // €1,000 for a year and €1,000 for its last half: €75 is about 5%, not 3.75%.
    const flows = [{date: '2025-07-02', amount: -1000}];
    const rate = yearlyRate({date: '2025-01-01', value: 1000}, {date: '2026-01-01', value: 2075}, flows);
    expect(rate).toBeCloseTo(5, 0);
  });

  it('says nothing over a few weeks', () => {
    expect(yearlyRate({date: '2026-01-01', value: 1000}, {date: '2026-02-01', value: 1050}, [])).toBeNull();
  });
});

describe('earningsOf', () => {
  it('sets an account beside a Livret A holding the same money', () => {
    const earnings = earned(account('Assurance vie', 'assurance-vie'), [
      {date: '2023-12-31', value: 10_000},
      {date: '2024-12-31', value: 10_500},
    ]);
    // The Livret A paid 3% all through 2024.
    expect(earnings?.from).toBe('2023-12-31');
    expect(earnings?.own.amount).toBeCloseTo(500);
    expect(earnings?.own.rate).toBeCloseTo(5, 1);
    expect(earnings?.livretA.amount).toBeCloseTo(300, -1);
    expect(earnings?.livretA.rate).toBeCloseTo(3, 1);
  });

  it('follows the rate as it changes', () => {
    const earnings = earned(account('Example', 'added-example'), [
      {date: '2025-12-31', value: 10_000},
      {date: '2026-12-31', value: 10_000},
    ]);
    // 1.7% for January, 1.5% until the end of July, 1.7% after.
    expect(earnings?.livretA.amount).toBeCloseTo((10_000 * (0.017 * 31 + 0.015 * 181 + 0.017 * 153)) / 365);
    expect(earnings?.own.rate).toBeCloseTo(0);
  });

  it("counts an LDDS's interest before it is paid, so it earns what a Livret A does", () => {
    const flows = [{date: '2026-06-10', amount: -2000}];
    const earnings = earned(account('LDDS', 'livret', flows), [
      {date: '2026-03-01', value: 5000},
      {date: '2026-11-30', value: 7000},
    ]);
    expect(earnings?.own.amount).toBeGreaterThan(60);
    expect(earnings?.own.amount).toBeCloseTo(earnings!.livretA.amount, 0);
  });

  it('counts the interest paid once', () => {
    const paid = interestPaid({date: '2025-12-31', value: 5000}, '2026-12-31', [], amount => amount * 0.016);
    const earnings = earned(account('LDDS', 'livret'), [
      {date: '2026-01-01', value: 5000},
      {date: '2027-01-01', value: 5000 + paid},
    ]);
    expect(earnings?.own.amount).toBeCloseTo(earnings!.livretA.amount, 0);
  });

  it('says nothing with one value', () => {
    expect(earned(account('Assurance vie', 'assurance-vie'), [{date: '2026-01-01', value: 1000}])).toBeNull();
  });
});
