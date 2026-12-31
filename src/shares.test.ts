import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {toRows} from './rows';
import {savingsAccounts} from './savings';
import {partsOf, samePrices, sharesOf} from './shares';
import type {Prices, Trade, Transaction} from './types';
import {accountFigures, knownValues} from './worth';

/** Made-up money moved to a PEA, as the current account's bank lists it. */
const moved = (date: string, amount: number): Transaction => ({
  id: `pea-${date}`,
  date,
  amount: -amount,
  currency: 'EUR',
  description: 'VIR VERS PEA',
  kind: 'transfer',
  mcc: null,
  pending: false,
  source: 'bank',
});

const trade = (fields: Partial<Trade> & Pick<Trade, 'date' | 'quantity' | 'price'>): Trade => ({
  side: 'buy',
  isin: 'FR0000000001',
  name: 'EXAMPLE WORLD ETF',
  fees: 0,
  net: Math.round(fields.quantity * fields.price * 100) / 100,
  ...fields,
});

const pricesOf = (closes: Record<string, number>, isin = 'FR0000000001'): Prices => ({
  [isin]: {name: 'Example World ETF', symbol: 'EXW.PA', checkedAt: '2026-03-12T05:00:00Z', closes},
});

const sorting = {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories: {}};

function pea(transactions: Transaction[], trades: Trade[], prices: Prices = {}) {
  const rows = toRows(
    [...transactions].sort((first, second) => (first.date < second.date ? 1 : -1)),
    sorting,
  );
  const account = savingsAccounts(rows, '2026-03', {}, {}, {}, trades).find(item => item.key === 'pea')!;
  const shares = sharesOf(account, trades, prices);
  return {account, shares, figures: accountFigures(account, [], undefined, undefined, false, shares?.values)};
}

describe('a PEA with trades', () => {
  const buy = trade({date: '2026-03-05', quantity: 20, price: 10});

  it('is worth its shares at their latest price, and its cash', () => {
    const {account, shares, figures} = pea(
      [moved('2026-03-05', 210)],
      [buy],
      pricesOf({'2026-03-05': 10.1, '2026-03-06': 10.5}),
    );
    expect(shares?.values).toEqual([
      {date: '2026-03-05', value: 212},
      {date: '2026-03-06', value: 220},
    ]);
    expect(shares?.cash).toBe(10);
    expect(shares?.holdings).toMatchObject([
      {name: 'Example World ETF', quantity: 20, cost: 10, price: 10.5, pricedOn: '2026-03-06', value: 210},
    ]);
    // What was paid in and what it grew add up to its value, from its first day.
    expect(figures.growth).toBe(10);
    expect(figures.sums).toBe(true);
    expect(account.paidIn + figures.growth!).toBe(figures.estimate!.value);
  });

  it('counts money paid in since the last price as cash', () => {
    const {shares, figures} = pea(
      [moved('2026-03-05', 210), moved('2026-03-09', 50)],
      [buy],
      pricesOf({'2026-03-06': 10.5}),
    );
    expect(figures.estimate).toMatchObject({value: 270, moved: 50});
    expect(shares?.cash).toBe(60);
    expect(figures.growth).toBe(10);
  });

  it('without a price looked up, is worth what was paid', () => {
    const {shares} = pea([moved('2026-03-05', 210)], [buy]);
    expect(shares?.values).toEqual([{date: '2026-03-05', value: 210}]);
    expect(shares?.holdings[0]).toMatchObject({price: 10, lookedUp: false});
  });

  it('waits in cash from the first payment to the first buy', () => {
    const {shares} = pea([moved('2026-03-01', 210)], [buy], pricesOf({'2026-03-05': 10}));
    expect(shares?.values[0]).toEqual({date: '2026-03-01', value: 210});
  });

  it('keeps what the shares left cost after a sale, and the money of the sale as cash', () => {
    const sale = trade({side: 'sell', date: '2026-03-10', quantity: 10, price: 12, fees: 1, net: 119});
    const second = trade({date: '2026-03-06', quantity: 20, price: 11});
    const {shares} = pea([moved('2026-03-05', 420)], [sale, buy, second], pricesOf({'2026-03-10': 12}));
    expect(shares?.holdings[0]).toMatchObject({quantity: 30, cost: 10.5, value: 360});
    expect(shares?.cash).toBe(119);
    expect(shares?.values.at(-1)?.value).toBe(479);
  });

  it('is made of its shares, the largest first, then its cash, each share in the colour of when it was bought', () => {
    const other = trade({date: '2026-03-06', isin: 'FR0000000002', name: 'EXAMPLE BONDS ETF', quantity: 30, price: 10});
    const {shares} = pea([moved('2026-03-05', 600)], [other, buy], pricesOf({'2026-03-06': 10.5}));
    const parts = partsOf(shares!);
    expect(parts.map(({name, value, colour}) => [name, value, colour])).toEqual([
      ['EXAMPLE BONDS ETF', 300, 'var(--cat-3)'],
      ['Example World ETF', 210, 'var(--cat-1)'],
      ['Cash', 100, 'var(--cat-grey)'],
    ]);
    expect(parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1);
    // Each says what it gained since it was bought, fees in.
    expect(shares?.holdings.map(holding => holding.gain)).toEqual([0, 10]);
  });

  it('has no parts to compare with one share and no cash, or with cash only', () => {
    expect(partsOf(pea([moved('2026-03-05', 200)], [buy]).shares!)).toEqual([]);
    expect(partsOf({values: [], holdings: [], cash: 50})).toEqual([]);
  });

  it('holds only its cash once every share is sold', () => {
    const sale = trade({side: 'sell', date: '2026-03-10', quantity: 20, price: 12});
    const {shares} = pea([moved('2026-03-05', 210)], [buy, sale], pricesOf({'2026-03-06': 10.5, '2026-03-11': 15}));
    expect(shares?.holdings).toEqual([]);
    expect(shares?.values.at(-1)).toEqual({date: '2026-03-10', value: 250});
  });

  it('takes a buy no payment explains as money paid in, unless its payment shows a few days later', () => {
    const unseen = pea([], [buy], pricesOf({'2026-03-06': 10.5}));
    expect(unseen.account.paidIn).toBe(200);
    expect(unseen.shares?.cash).toBe(0);
    expect(unseen.figures.growth).toBe(10);
    expect(pea([moved('2026-03-07', 210)], [buy]).account.paidIn).toBe(210);
  });

  it('is not worth a value typed on a day its shares tell, only one typed since', () => {
    const worked = [{date: '2026-03-06', value: 220}];
    const typed = [
      {date: '2026-03-06', value: 210},
      {date: '2026-03-20', value: 230},
    ];
    expect(knownValues(typed, undefined, worked)).toEqual([worked[0], typed[1]]);
  });

  it('have a newer price on another day, or at another price the same day', () => {
    const at = (closes: Record<string, number>): Prices => ({
      FR0000000001: {name: null, symbol: null, checkedAt: '', closes},
    });
    const known = at({'2026-03-05': 10, '2026-03-06': 10.5});
    expect(samePrices(known, at({'2026-03-06': 10.5}))).toBe(true);
    expect(samePrices(known, at({'2026-03-06': 10.6}))).toBe(false);
    expect(samePrices(known, at({'2026-03-06': 10.5, '2026-03-09': 10.5}))).toBe(false);
    expect(samePrices({}, known)).toBe(false);
  });
});
