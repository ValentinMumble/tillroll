import {describe, expect, it} from 'vitest';
import type {Categories} from './categories';
import {filterCounts, type ListFilter, listAround, listPayments, listTotals} from './paymentList';
import type {Row} from './rows';

/** A made-up payment: groceries at Lidl on Revolut, unless told otherwise. */
const row = (id: string, amount: number, more: Partial<Row> = {}) =>
  ({
    id,
    date: '2026-03-10',
    amount,
    description: '',
    store: 'Lidl',
    storeKey: 'lidl',
    category: 'groceries',
    basis: 'picked',
    counts: true,
    leftOut: false,
    refund: false,
    refundOf: null,
    spend: -amount,
    labels: [],
    ...more,
  }) as unknown as Row;

const everything: ListFilter = {
  focus: null,
  keys: [],
  bank: null,
  query: '',
  moneyIn: false,
  own: false,
  incoming: true,
  sort: {key: 'date', descending: true},
};
const ids = (rows: Row[]) => rows.map(item => item.id);

const lidl = row('lidl', -20);
const aldi = row('aldi', -50, {store: 'Aldi', storeKey: 'aldi', date: '2026-03-12', bank: 'PayPal'});
const bar = row('bar', -8, {
  store: 'Le Bar',
  storeKey: 'le bar',
  date: '2026-03-11',
  category: 'bars',
  labels: ['Rome'],
});
const pay = row('pay', 2000, {store: 'Employer', storeKey: 'employer', category: 'income', counts: false, spend: 0});
const refund = row('refund', 5, {date: '2026-03-13', refund: true});
const march = [lidl, aldi, bar, pay, refund];
const april = row('april', -30, {date: '2026-04-02'});

describe('listPayments', () => {
  it('lists the spending newest first, and what is not spending with its switch on', () => {
    expect(ids(listPayments(march, march, everything).visible)).toEqual(['refund', 'aldi', 'bar', 'lidl']);
    expect(ids(listPayments(march, march, {...everything, moneyIn: true}).visible)).toContain('pay');
  });

  it('leaves out what brought money in with Money in off', () => {
    expect(ids(listPayments(march, march, {...everything, incoming: false}).visible)).toEqual(['aldi', 'bar', 'lidl']);
  });

  it('sorts by amount and by store, whatever the sign', () => {
    const by = (key: 'amount' | 'store', descending: boolean) =>
      ids(listPayments(march, march, {...everything, sort: {key, descending}}).visible);
    expect(by('amount', true)).toEqual(['aldi', 'lidl', 'bar', 'refund']);
    expect(by('store', false)).toEqual(['aldi', 'bar', 'refund', 'lidl']);
  });

  it('narrows to a category, a label, a store and a bank', () => {
    const narrowed = (filter: Partial<ListFilter>) =>
      ids(listPayments(march, march, {...everything, ...filter}).visible);
    expect(narrowed({keys: ['bars']})).toEqual(['bar']);
    // A category picked shows its payments even when they are not spending.
    expect(narrowed({keys: ['income']})).toEqual(['pay']);
    expect(narrowed({focus: {type: 'label', key: 'rome'}})).toEqual(['bar']);
    expect(narrowed({focus: {type: 'store', key: 'aldi', name: 'Aldi'}})).toEqual(['aldi']);
    expect(narrowed({bank: 'PayPal'})).toEqual(['aldi']);
  });

  it('counts the matches of a search the switches, the category and the period leave out', () => {
    const all = [april, ...march];
    expect(listPayments(march, all, {...everything, query: 'employer'}).hidden.moneyIn).toBe(1);
    expect(listPayments(march, all, {...everything, query: 'lidl', incoming: false}).hidden.incoming).toBe(1);
    expect(listPayments(march, all, {...everything, query: 'aldi', keys: ['bars']}).hidden.category).toBe(1);
    expect(listPayments(march, all, {...everything, query: 'lidl'}).hidden.period).toBe(1);
    expect(listPayments(march, all, everything).hidden).toEqual({
      moneyIn: 0,
      own: 0,
      incoming: 0,
      category: 0,
      period: 0,
    });
  });
});

describe('listAround', () => {
  it('shows every period newest first, and a match whatever the switches', () => {
    const switches = {moneyIn: false, own: false, incoming: false};
    expect(ids(listAround([lidl, april, pay, bar], new Set(['pay']), switches))).toEqual([
      'april',
      'bar',
      'lidl',
      'pay',
    ]);
    expect(ids(listAround([lidl, april, pay, bar], new Set(), switches))).toEqual(['april', 'bar', 'lidl']);
  });
});

describe('the counts', () => {
  const categories = {byKey: {income: {spending: false}}} as unknown as Categories;

  it('adds up what was spent, and apart what came in or went out without being spending', () => {
    const transfer = row('transfer', -300, {counts: false, spend: 0});
    const ownMove = row('own', -100, {counts: false, leftOut: true, spend: 0});
    expect(listTotals([...march, transfer, ownMove])).toEqual({spent: 73, movedOut: 300, cameIn: 2000});
  });

  it('counts each category within the bank picked, and each bank in the whole period', () => {
    const {byCategory, byBank} = filterCounts(march, {focus: null, bank: 'PayPal'}, categories);
    expect([...byCategory]).toEqual([['groceries', 1]]);
    // The refund cost nothing: it is not counted.
    expect(Object.fromEntries(byBank)).toEqual({Revolut: 3, PayPal: 1});
  });
});
