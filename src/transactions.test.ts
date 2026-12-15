import {describe, expect, it} from 'vitest';
import {twinsOf, withoutCardChecks, withoutTwins} from './transactions';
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

  it('keeps one copy of a booked card payment, whose reference and text differ on the account and on the card', () => {
    const onCard = synced('WwpbCiJhc3Bz', '7001', -9, {
      description: 'CARTE 14/03/26 KIOSK 1234567',
      pending: false,
      seenAt: '2026-03-16T17:00:00.000Z',
    });
    const onAccount = synced('WwpbCiJhY2Nv', '8001', -9, {
      description: 'CARTE 14/03/26 KIOSK 1 CB*1234',
      pending: false,
      seenAt: '2026-03-16T19:00:00.000Z',
    });
    // The one seen first, so a label put on it stays when the other comes in.
    expect(withoutTwins([onAccount, onCard])).toEqual([onCard]);
    expect([...twinsOf([onAccount, onCard])]).toEqual([[onAccount.id, onCard.id]]);
  });

  it('keeps the booked copy while the other account still lists the payment as pending', () => {
    const pending = synced('WwpbCiJhY2Nv', 'avis-0a1b', -4, {
      description: 'BAKERY 12\\NANTES\\ FR',
      seenAt: '2026-03-14T12:00:00.000Z',
    });
    const booked = synced('WwpbCiJhc3Bz', '7002', -4, {
      description: 'CARTE 14/03/26 BAKERY 12',
      pending: false,
      seenAt: '2026-03-16T17:00:00.000Z',
    });
    expect(withoutTwins([pending, booked])).toEqual([booked]);
  });

  it('keeps two payments alike of the same day, each with its copy', () => {
    const coffee = (account: string, reference: string) =>
      synced(account, reference, -2, {description: 'CARTE 14/03/26 CAFE DU PORT', pending: false});
    const list = [
      coffee('WwpbCiJhY2Nv', '1'),
      coffee('WwpbCiJhY2Nv', '2'),
      coffee('WwpbCiJhc3Bz', '3'),
      coffee('WwpbCiJhc3Bz', '4'),
    ];
    expect(withoutTwins(list)).toHaveLength(2);
    expect(withoutTwins(list.slice(0, 2))).toHaveLength(2);
  });

  it('keeps payments that only look alike: another store, amount, day or bank', () => {
    const first = synced('WwpbCiJhY2Nv', 'avis-0a1b', -12.5);
    const others = [
      synced('WwpbCiJhc3Bz', 'avis-9f8e', -12.5, {description: 'BOULANGERIE'}),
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
