import {describe, expect, it} from 'vitest';
import {shortened} from './orders.js';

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
