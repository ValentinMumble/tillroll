import {describe, expect, it} from 'vitest';
import type {Transaction} from '../../src/types';
import {fromStored, toStored} from './store.js';

const statement: Transaction = {
  id: 'statement:abc123',
  date: '2026-03-14',
  time: '12:30',
  amount: -4.2,
  currency: 'EUR',
  description: 'Corner bakery',
  kind: 'card',
  mcc: null,
  pending: false,
  source: 'statement',
};

const synced: Transaction = {
  id: 'bank:0123456789ab:ref-1',
  date: '2026-03-15',
  amount: -12,
  currency: 'USD',
  description: 'Online shop',
  kind: 'card',
  mcc: '5732',
  pending: true,
  source: 'bank',
  bank: 'Revolut',
  seenAt: '2026-03-15T08:00:00.000Z',
};

describe('stored transactions', () => {
  it('leaves out the id and the usual values', () => {
    expect(toStored(statement)).toEqual({
      date: '2026-03-14',
      time: '12:30',
      amount: -4.2,
      description: 'Corner bakery',
      kind: 'card',
    });
  });

  it('keeps the values that differ from the usual ones', () => {
    const expected: Partial<Transaction> = {...synced};
    delete expected.id;
    expect(toStored(synced)).toEqual(expected);
  });

  it('reads a lean one back in full', () => {
    expect(fromStored(statement.id, toStored(statement))).toEqual(statement);
    expect(fromStored(synced.id, toStored(synced))).toEqual(synced);
  });

  it('reads one stored whole the same as its lean form, fields in the same order', () => {
    for (const transaction of [statement, synced]) {
      expect(JSON.stringify(fromStored(transaction.id, transaction))).toBe(
        JSON.stringify(fromStored(transaction.id, toStored(transaction))),
      );
    }
  });
});
