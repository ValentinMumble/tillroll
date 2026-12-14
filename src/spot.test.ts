import {describe, expect, it} from 'vitest';
import type {Row} from './rows';
import {linkedOrder, orderDays, orderSpot} from './spot';
import type {ShopOrder} from './types';

const row = (id: string, date: string, store = 'Decathlon') => ({id, date, store}) as Row;
const order = (key: string) => ({key}) as ShopOrder;

// Made-up payments: one order paid in two parts, another in one.
const rows = [row('c', '2026-03-09', 'Amazon'), row('b', '2026-03-05'), row('a', '2026-03-02'), row('d', '2026-03-01')];
const paymentOrders = new Map([
  ['a', order('decathlon:111')],
  ['b', order('decathlon:111')],
  ['c', order('amazon:222')],
]);

describe('orderSpot', () => {
  it("opens around an order's first payment, every part marked", () => {
    expect(orderSpot(rows, paymentOrders, 'decathlon:111')).toEqual({
      date: '2026-03-02',
      ids: ['a', 'b'],
      marked: 'Decathlon',
    });
  });

  it('has none for an order no payment matched', () => {
    expect(orderSpot(rows, paymentOrders, 'fnac:333')).toBeNull();
  });
});

describe('orderDays', () => {
  it('gives each matched order the day of its first payment, in key order', () => {
    expect(orderDays(rows, paymentOrders)).toEqual({'amazon:222': '2026-03-09', 'decathlon:111': '2026-03-02'});
    expect(Object.keys(orderDays(rows, paymentOrders))).toEqual(['amazon:222', 'decathlon:111']);
  });
});

describe('linkedOrder', () => {
  it('reads the order key of a #order= address', () => {
    expect(linkedOrder('#order=amazon%3A402-1234567-1234567')).toBe('amazon:402-1234567-1234567');
    expect(linkedOrder('#payments')).toBeNull();
    expect(linkedOrder('#order=%E0%A4%A')).toBeNull();
  });
});
