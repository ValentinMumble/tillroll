import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {toRows} from './rows';
import type {Transaction} from './types';
import {yearFacts} from './year';

let lastId = 0;

/** A card payment, with what a test cares about. */
function payment(fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount' | 'description'>): Transaction {
  lastId += 1;
  return {id: `t${lastId}`, currency: 'EUR', kind: 'card', mcc: null, pending: false, source: 'bank', ...fields};
}

const categories = categoriesFrom([]);
const rows = toRows(
  [
    payment({description: 'Boulangerie Eugénie', amount: -100, date: '2025-03-04'}),
    payment({description: 'Boulangerie Eugénie', amount: -3, date: '2026-01-05'}),
    payment({description: 'Boulangerie Eugénie', amount: -3, date: '2026-01-12'}),
    payment({description: 'Boulangerie Eugénie', amount: -4, date: '2026-02-02'}),
    payment({description: 'Hotel Zara Napoli', amount: -200, date: '2026-02-14'}),
    payment({description: 'Da Michele', amount: -30, date: '2026-02-15'}),
  ],
  {rules: {}, categories, merges: {}, labels: {}, paymentCategories: {}},
);
const facts = () => yearFacts({year: '2026', rows, trips: {}, currency: 'EUR'});

describe('yearFacts', () => {
  it('gives the year’s months, places and biggest day, and not what the receipt or the top lists give', () => {
    const byTitle = Object.fromEntries(facts().map(fact => [fact.title, fact]));
    expect(byTitle['Spent in 2026']).toBeUndefined();
    expect(byTitle.Kept).toBeUndefined();
    expect(byTitle['Biggest month'].value).toBe('February');
    expect(byTitle['Where the most went']).toBeUndefined();
    expect(byTitle['Top category']).toBeUndefined();
    expect(byTitle['Your regular'].value).toBe('Boulangerie Eugénie');
    expect(byTitle['New places'].value).toBe('2');
    expect(byTitle['Biggest day'].value).toBe('Sat 14 Feb');
  });
});
