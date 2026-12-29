import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {toRows} from './rows';
import {savingsAccounts} from './savings';
import type {SavingsStatement, StatementKind, Transaction} from './types';
import {accountFigures, knownValues, litLights, savingsNow} from './worth';

/** A made-up monthly debit to an assurance vie, as the current account's bank lists it. */
const debit = (date: string, amount: number): Transaction => ({
  id: `debit-${date}`,
  date,
  amount: -amount,
  currency: 'EUR',
  description: 'PRLV SEPA BPCE VIE',
  kind: 'transfer',
  mcc: null,
  pending: false,
  source: 'bank',
});

const sorting = {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories: {}};

const accountOf = (transactions: Transaction[]) =>
  savingsAccounts(toRows(transactions, sorting), '2026-06', {}, {}, {}).find(
    account => account.key === 'assurance-vie',
  )!;

const statement = (values: {date: string; value: number}[]): SavingsStatement => ({
  contract: 'Example',
  movements: [],
  values: values.map(item => ({...item, funds: []})),
});

describe('an account in the net worth', () => {
  const account = accountOf([debit('2026-03-05', 100), debit('2026-04-05', 100), debit('2026-05-05', 100)]);

  it('joins the values typed and the statements, a typed one winning its day', () => {
    const values = knownValues(
      [{date: '2026-04-30', value: 210}],
      statement([
        {date: '2025-12-31', value: 0},
        {date: '2026-03-31', value: 101},
        {date: '2026-04-30', value: 205},
      ]),
    );
    expect(values).toEqual([
      {date: '2026-03-31', value: 101},
      {date: '2026-04-30', value: 210},
    ]);
  });

  it('is worth its latest value and what was paid in since', () => {
    const {estimate, growth} = accountFigures(account, [{date: '2026-04-30', value: 210}]);
    expect(estimate).toMatchObject({value: 310, moved: 100, isEstimate: true});
    // One value says nothing of its growth.
    expect(growth).toBeNull();
  });

  it('grew between its first and last value by what was not paid in', () => {
    const {growth, sums} = accountFigures(account, [
      {date: '2026-05-31', value: 330},
      {date: '2026-03-31', value: 105},
    ]);
    expect(growth).toBe(25);
    expect(sums).toBe(false);
  });

  it('grew from its first payment when its statements saw it open, so paid in and grown add up to its value', () => {
    const figures = accountFigures(
      account,
      [{date: '2026-05-31', value: 330}],
      statement([{date: '2025-12-31', value: 0}]),
    );
    expect(figures.growth).toBe(30);
    expect(figures.sums).toBe(true);
    expect(account.paidIn - account.takenOut + figures.growth!).toBe(figures.estimate!.value);
  });

  it('tells the entry fees taken from what was paid in while it grew, and no other fee', () => {
    const line = (kind: StatementKind, date: string, amount: number) => ({kind, date, amount, label: '', details: []});
    const withFees = {
      ...statement([{date: '2025-12-31', value: 0}]),
      movements: [
        line('payment', '2026-03-05', 100),
        line('entry-fee', '2026-03-05', 2),
        line('management-fee', '2026-03-31', 0.5),
        line('entry-fee', '2026-04-05', 2),
        // After its last value: not in what it grew yet.
        line('entry-fee', '2026-05-05', 2),
      ],
    };
    const {growth, entryFees} = accountFigures(account, [{date: '2026-04-30', value: 210}], withFees);
    expect([growth, entryFees]).toEqual([10, 4]);
    expect(accountFigures(account, [{date: '2026-04-30', value: 210}]).entryFees).toBe(0);
  });

  it('leaves out of its growth the values from before the payments Tillroll has', () => {
    const values = [
      {date: '2024-12-31', value: 5000},
      {date: '2026-03-31', value: 5500},
      {date: '2026-05-31', value: 5750},
    ];
    expect(accountFigures(account, values, undefined, '2026-03-01').growth).toBe(50);
  });

  it('once closed, grew up to its last value, not to the nothing left', () => {
    const values = [
      {date: '2026-03-31', value: 100},
      {date: '2026-05-31', value: 320},
      {date: '2026-06-01', value: 0},
    ];
    expect(accountFigures(account, values, undefined, undefined, true).growth).toBe(20);
  });
});

describe('what the savings hold now', () => {
  const rows = toRows([debit('2026-05-05', 100), debit('2026-04-05', 100)], sorting);
  const sources = {values: {}, statements: {}, trades: {}, prices: {}, holders: {}};

  it('adds up the open accounts, each at its latest value and what was paid in since', () => {
    const values = {
      'assurance-vie': {values: [{date: '2026-04-30', value: 210}]},
      'added-livret': {name: 'Livret Example', values: [{date: '2026-04-30', value: 500}]},
      // Emptied: closed, so out of the total.
      'added-old': {
        name: 'Old account',
        values: [
          {date: '2026-01-31', value: 90},
          {date: '2026-02-28', value: 0},
        ],
      },
    };
    const {total, open, accounts} = savingsNow(rows, 'EUR', {...sources, values});
    expect(total).toBe(810);
    expect(open).toHaveLength(2);
    expect(accounts).toHaveLength(3);
  });

  it('is unknown with no value typed', () => {
    expect(savingsNow(rows, 'EUR', sources).total).toBeNull();
  });
});

describe('litLights', () => {
  it('lights a meter by its share of the largest account', () => {
    expect(litLights(9000, 9000, 18)).toBe(18);
    expect(litLights(4500, 9000, 18)).toBe(9);
  });

  it('keeps one light on for a small account, and none for an empty one or one in the red', () => {
    expect(litLights(12, 90000, 18)).toBe(1);
    expect(litLights(0.4, 9000, 18)).toBe(0);
    expect(litLights(-42, 9000, 18)).toBe(0);
    expect(litLights(0, 0, 18)).toBe(0);
  });
});
