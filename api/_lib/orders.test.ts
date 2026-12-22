import {describe, expect, it} from 'vitest';
import {shortened, toShopOrders} from './orders.js';

describe('shortened', () => {
  it('keeps a short title whole', () => {
    expect(shortened('Desk lamp + 1 more')).toBe('Desk lamp + 1 more');
  });

  it('cuts a long title but keeps how many more items the order holds', () => {
    const title = `${'Lampe de bureau pliable à LED '.repeat(6).trim()} + 3 more`;
    const short = shortened(title);
    expect(short.endsWith('… + 3 more')).toBe(true);
    expect(short.length).toBeLessThanOrEqual(120 + ' + 3 more'.length);
  });
});

describe('shop orders', () => {
  const bought = {
    key: 'shop:example.com/1',
    site: 'shop',
    shop: 'BrickLink',
    title: 'Plate 2 x 4',
    price: 946,
    createdAt: '2026-03-02T10:00:00.000Z',
  };

  it('keeps the seller of a purchase at a shop, who the bank names', () => {
    const [order] = toShopOrders([{...bought, side: 'purchase', person: 'Example Store'}]);
    expect(order.seller).toBe('Example Store');
  });

  it('keeps no buyer of a sale, nor the seller on a site of its own', () => {
    const [sold, site] = toShopOrders([
      {...bought, side: 'sale', person: 'A Buyer'},
      {...bought, key: 'vinted:2', site: 'vinted', side: 'purchase', person: 'A Seller'},
    ]);
    expect(sold.seller).toBeUndefined();
    expect(site.seller).toBeUndefined();
  });

  it('keeps the refunds of an order in euros, on their day', () => {
    const refunds = [
      {at: '2026-03-05T22:18:00.000Z', amount: 400, what: 'Plate 2 x 4'},
      {at: '2026-03-06T10:00:00.000Z'},
    ];
    const [euros, pounds] = toShopOrders([
      {...bought, side: 'purchase', refunds},
      {...bought, key: 'shop:example.com/2', side: 'purchase', currency: 'GBP', euros: 1100, refunds},
    ]);
    expect(euros.refunds).toEqual([{date: '2026-03-05', cents: 400}]);
    expect(pounds.refunds).toBeUndefined();
  });
});
