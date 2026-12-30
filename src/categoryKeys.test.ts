import {describe, expect, it} from 'vitest';
import {categoriesFrom, inKeyOrder, keyName} from './categories';

describe('the category keys', () => {
  it('says what comes before the "and" of a long name', () => {
    expect(keyName('Bills and subscriptions')).toBe('Bills');
    expect(keyName('My accounts')).toBe('My accounts');
    expect(keyName('Rock and roll')).toBe('Rock');
    expect(keyName('Synthesizers')).toBe('Synthesizers');
  });

  it('goes group by group, by name in each, the ones not spending last', () => {
    const categories = categoriesFrom([
      {key: 'coffee', label: 'Coffee', icon: '☕', spending: true, group: 'food'},
      {key: 'bike', label: 'Bike', icon: '🚲', spending: true, group: 'hobbies'},
    ]);
    const keys = inKeyOrder(categories).map(category => category.key);
    expect(keys.slice(0, 3)).toEqual(['coffee', 'eating-out', 'groceries']);
    expect(keys.indexOf('bike')).toBeGreaterThan(keys.indexOf('travel'));
    expect(new Set(keys.slice(-3))).toEqual(new Set(['ignored', 'income', 'own']));
    // Savings is set by Tillroll, never picked.
    expect(keys).not.toContain('savings');
  });
});
