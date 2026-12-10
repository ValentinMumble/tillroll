import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {ordersByPayment} from './orders';
import {toRows} from './rows';
import type {ShopOrder, Transaction} from './types';

let lastId = 0;

function payment(fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount' | 'description'>): Transaction {
  lastId += 1;
  return {id: `t${lastId}`, currency: 'EUR', kind: 'card', mcc: null, pending: false, source: 'bank', ...fields};
}

function order(fields: Partial<ShopOrder> & Pick<ShopOrder, 'shop' | 'cents' | 'date'>): ShopOrder {
  lastId += 1;
  return {
    key: `${fields.shop}:${lastId}`,
    side: 'purchase',
    title: 'Desk lamp',
    photo: 'https://example.com/lamp.jpg',
    exact: true,
    ...fields,
  };
}

const sorting = {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories: {}};

describe('orders by payment', () => {
  it('finds the payment at the shop, of the same amount, a few days after the order', () => {
    const lamp = order({shop: 'amazon', cents: 2499, date: '2026-03-02'});
    const paid = payment({description: 'AMZN Mktp FR', amount: -24.99, date: '2026-03-04'});
    const elsewhere = payment({description: 'Habitat', amount: -24.99, date: '2026-03-03'});
    const late = payment({description: 'Amazon.fr', amount: -24.99, date: '2026-04-20'});
    const found = ordersByPayment(toRows([paid, elsewhere, late], sorting), [lamp]);
    expect(found.get(paid.id)).toBe(lamp);
    expect(found.has(elsewhere.id)).toBe(false);
    expect(found.has(late.id)).toBe(false);
  });

  it('takes a price turned into euros when it is close', () => {
    const cable = order({shop: 'aliexpress', cents: 512, exact: false, date: '2026-05-10'});
    const paid = payment({description: 'AliExpress', amount: -5.29, date: '2026-05-10'});
    expect(ordersByPayment(toRows([paid], sorting), [cable]).get(paid.id)).toBe(cable);
  });

  it('gives each order one payment, the closest in time', () => {
    const first = order({shop: 'fnac', cents: 1500, date: '2026-01-05'});
    const second = order({shop: 'fnac', cents: 1500, date: '2026-01-12'});
    const firstPaid = payment({description: 'FNAC', amount: -15, date: '2026-01-06'});
    const secondPaid = payment({description: 'FNAC', amount: -15, date: '2026-01-13'});
    const found = ordersByPayment(toRows([firstPaid, secondPaid], sorting), [first, second]);
    expect(found.get(firstPaid.id)).toBe(first);
    expect(found.get(secondPaid.id)).toBe(second);
  });

  it('shows the order on a refund of its payment, and a sale on money in', () => {
    const lamp = order({shop: 'decathlon', cents: 3000, date: '2026-02-01'});
    const paid = payment({description: 'DECATHLON', amount: -30, date: '2026-02-02'});
    const back = payment({description: 'DECATHLON', kind: 'refund', amount: 30, date: '2026-02-10'});
    const sold = order({shop: 'leboncoin', side: 'sale', cents: 4000, date: '2026-02-03'});
    const payout = payment({description: 'LEBONCOIN', kind: 'transfer', amount: 40, date: '2026-02-08'});
    const found = ordersByPayment(toRows([paid, back, payout], sorting), [lamp, sold]);
    expect(found.get(back.id)).toBe(lamp);
    expect(found.get(payout.id)).toBe(sold);
  });
});
