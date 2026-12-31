import {describe, expect, it} from 'vitest';
import {MARKS, marksOf, reachOf, type ReachScope, reachText} from './reach';
import type {Row} from './rows';

const row = (id: string, date: string, more: Partial<Row> = {}) =>
  ({id, date, storeKey: 'cafe', ownCategory: false, ...more}) as unknown as Row;

// Latest first, as the app gives them.
const here = row('here', '2026-03-10');
const rows = [
  row('elsewhere', '2026-04-02', {storeKey: 'bakery'}),
  row('later', '2026-04-01'),
  row('later-own', '2026-03-20', {ownCategory: true}),
  here,
  row('before', '2026-02-01'),
  row('first', '2026-01-01'),
];
const reached = (scope: ReachScope, sheet = [here]) => [...reachOf(sheet, rows, scope).reached];

describe('where a category goes', () => {
  it('is the payment alone, with none of the next ones', () => {
    expect(reached('payment')).toEqual(['here']);
    expect(reachOf([here], rows, 'payment').next).toBe(false);
  });

  it('is the payment and the later ones, but one with a category of its own', () => {
    expect(reached('from')).toEqual(['here', 'later']);
    expect(reachOf([here], rows, 'from').next).toBe(true);
  });

  it('is the whole store, oldest first, never another one', () => {
    expect(reached('store')).toEqual(['first', 'before', 'here', 'later']);
    expect(reachOf([here], rows, 'store').payments).toHaveLength(5);
  });

  it('always has the payment itself, even with a category of its own', () => {
    expect(reached('store', [rows[2]])).toContain('later-own');
  });
});

describe('the marks', () => {
  it('are one for each payment while they fit', () => {
    const {payments, reached: lit} = reachOf([here], rows, 'from');
    expect(
      marksOf(payments, new Set(['here']), lit)
        .map(mark => (mark.here ? 'H' : mark.lit ? 'x' : '.'))
        .join(''),
    ).toBe('..H.x');
  });

  it('hold a few payments each when they are more, none lost', () => {
    const many = Array.from({length: 100}, (_, index) => row(`${index}`, '2026-01-01'));
    const marks = marksOf(many, new Set(['99']), new Set(['99']));
    expect(marks).toHaveLength(MARKS);
    expect(marks.filter(mark => mark.lit)).toHaveLength(1);
    expect(marks[MARKS - 1].here).toBe(true);
  });
});

it('says it in words', () => {
  expect(reachText(7, 16, true)).toBe('Applies to 7 of 16 payments, and the next ones');
  expect(reachText(16, 16, true)).toBe('Applies to all 16 payments, and the next ones');
  expect(reachText(1, 1, true)).toBe('Applies to this payment, and the next ones');
  expect(reachText(1, 16, false)).toBe('Applies to 1 of 16 payments');
});
