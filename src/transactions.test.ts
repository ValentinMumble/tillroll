import {describe, expect, it} from 'vitest';
import {withoutCardChecks, withoutTwins} from './transactions';
import type {Transaction} from './types';

const synced = (account: string, reference: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: `bank:${account}:${reference}`,
  date: '2026-03-14',
  amount,
  currency: 'EUR',
  description: 'CAFE DU PORT',
  kind: 'card',
  mcc: null,
  pending: true,
  source: 'bank',
  bank: 'Boursorama Banque',
  ...extra,
});

describe('withoutTwins', () => {
  it('keeps one copy of a payment two accounts of a bank send with the same reference', () => {
    const onAccount = synced('WwpbCiJhY2Nv', 'avis-0a1b', -12.5);
    const onCard = synced('WwpbCiJhc3Bz', 'avis-0a1b', -12.5);
    expect(withoutTwins([onCard, onAccount])).toEqual([onAccount]);
    expect(withoutTwins([onAccount, onCard])).toEqual([onAccount]);
  });

  it('keeps payments that only look alike: another reference, amount, day or bank', () => {
    const first = synced('WwpbCiJhY2Nv', 'avis-0a1b', -12.5);
    const others = [
      synced('WwpbCiJhc3Bz', 'avis-9f8e', -12.5),
      synced('WwpbCiJhc3Bz', 'avis-0a1b', 12.5),
      synced('WwpbCiJhc3Bz', 'avis-0a1b', -12.5, {date: '2026-03-15'}),
      synced('WwpbCiJhc3Bz', 'avis-0a1b', -12.5, {bank: 'Revolut'}),
    ];
    expect(withoutTwins([first, ...others])).toEqual([first, ...others]);
  });

  it('leaves statement rows alone', () => {
    const row = {...synced('x', 'y', -5), id: 'statement:2026-03-14:1', source: 'statement' as const};
    expect(withoutTwins([row, {...row}])).toHaveLength(2);
  });
});

describe('withoutCardChecks', () => {
  it('leaves out the €0 card payments a shop makes to check the card, and keeps every other', () => {
    const check = synced('WwpbCiJhY2Nv', 'check', 0, {description: 'Amazon Retail Fr', pending: false});
    const cents = synced('WwpbCiJhY2Nv', 'cents', -0.01, {pending: false});
    const back = synced('WwpbCiJhY2Nv', 'back', 4.5, {pending: false});
    expect(withoutCardChecks([check, cents, back])).toEqual([cents, back]);
  });
});
