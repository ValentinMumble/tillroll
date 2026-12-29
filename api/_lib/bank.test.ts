import {describe, expect, it} from 'vitest';
import {preferredAmount, toTransaction} from './bank.js';

/** A booked movement as Enable Banking gives it, with the bank's text. */
const movement = (text: string, amount: string, side: 'CRDT' | 'DBIT') => ({
  entry_reference: text,
  transaction_amount: {currency: 'EUR', amount},
  credit_debit_indicator: side,
  status: 'BOOK',
  booking_date: '2026-12-08',
  remittance_information: [text],
});

describe('a Boursorama movement', () => {
  const kindOf = (text: string, amount: string, side: 'CRDT' | 'DBIT') =>
    toTransaction(movement(text, amount, side), 'account-hash', 'Boursorama Banque')?.kind;

  it('reads a card payment, a card refund and a cash withdrawal', () => {
    expect(kindOf('CARTE 05/12/26 CAFE POP CB*1234', '4.50', 'DBIT')).toBe('card');
    expect(kindOf('AVOIR 07/12/26 CAFE POP CB*1234', '4.50', 'CRDT')).toBe('refund');
    expect(kindOf('RETRAIT DAB 06/12/26 PARIS CB*1234', '40.00', 'DBIT')).toBe('atm');
  });
});

describe('preferredAmount', () => {
  it('takes the expected balance, which counts the card payments still pending, over the booked one', () => {
    expect(preferredAmount({CLBD: 250, XPCD: 236})).toBe(236);
  });

  it('takes the one a bank sends alone, whatever its type, and none when there is none', () => {
    expect(preferredAmount({ITAV: 80.5})).toBe(80.5);
    expect(preferredAmount({OTHR: 0})).toBe(0);
    expect(preferredAmount({})).toBeNull();
  });
});

describe('a transfer', () => {
  it('keeps the label its sender wrote and the end of the other account', () => {
    const transfer = {
      ...movement('VIR SEPA M DUPONT JEAN', '100.00', 'DBIT'),
      remittance_information: ['VIR SEPA M DUPONT JEAN', 'Holidays'],
      creditor_account: {iban: 'FR00 0000 0000 0000 0000 0001 234'},
    };
    expect(toTransaction(transfer, 'account-hash', 'Example')).toMatchObject({
      description: 'VIR SEPA M DUPONT JEAN',
      transferLabel: 'Holidays',
      otherAccount: '1234',
    });
  });

  it('has neither when the bank sends only its text, nor does a card payment', () => {
    const plain = toTransaction(movement('VIR SEPA M DUPONT JEAN', '100.00', 'DBIT'), 'account-hash', 'Example');
    expect(plain).not.toHaveProperty('transferLabel');
    expect(plain).not.toHaveProperty('otherAccount');
    const card = {...movement('CARTE CAFE POP', '4.50', 'DBIT'), remittance_information: ['CARTE CAFE POP', 'PARIS']};
    expect(toTransaction(card, 'account-hash', 'Example')).not.toHaveProperty('transferLabel');
  });
});
