import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {hobbyStats} from './hobbies';
import {toRows} from './rows';
import type {Transaction, Uses} from './types';

const categories = categoriesFrom([
  {key: 'custom-wheels', label: 'Wheels', icon: '🚲', spending: true, group: 'hobbies'},
  {key: 'custom-paint', label: 'Paint', icon: '🎨', spending: true, group: 'hobbies'},
]);
const payment = (id: string, date: string, amount: number, description: string): Transaction => ({
  id,
  date,
  amount,
  description,
  currency: 'EUR',
  kind: 'card',
  mcc: null,
  pending: false,
  source: 'bank',
});
const rows = toRows(
  [
    payment('1', '2026-02-10', -300, 'Spoke shop'),
    payment('2', '2026-05-10', -200, 'Spoke shop'),
    payment('3', '2026-05-11', -40, 'Easel shop'),
  ],
  {
    rules: {},
    categories,
    merges: {},
    labels: {},
    paymentCategories: {'1': 'custom-wheels', '2': 'custom-wheels', '3': 'custom-paint'},
  },
);
const uses: Uses = {checkedAt: '', km: {'2025-08': 900, '2026-02': 400, '2026-06': 600}, flights: {'2026-03': 12}};
const detailOf = (title: string, given: Uses | null) =>
  hobbyStats(rows, 'EUR', categories, given).find(fact => fact.title === title)?.detail;

describe('what a hobby costs each time it is used', () => {
  it('divides its cost by its use since its first payment', () => {
    expect(detailOf('Wheels', uses)).toMatch(/^€0\.50 per km, over 1,000 km ridden; 2 purchases since 2026/);
  });

  it('says nothing for a hobby whose use nobody counts, or without the totals', () => {
    expect(detailOf('Paint', uses)).toMatch(/^1 purchase/);
    expect(detailOf('Wheels', null)).toMatch(/^2 purchases/);
    expect(detailOf('Wheels', {...uses, km: {}})).toMatch(/^2 purchases/);
  });
});
