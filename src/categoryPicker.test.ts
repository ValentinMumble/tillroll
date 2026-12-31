import {describe, expect, it} from 'vitest';
import {categoriesFrom, pickerGroups, pickerName} from './categories';

describe('the category picker', () => {
  it('says what comes before the "and" of a long name', () => {
    expect(pickerName('Bills and subscriptions')).toBe('Bills');
    expect(pickerName('My accounts')).toBe('My accounts');
    expect(pickerName('Rock and roll')).toBe('Rock');
    expect(pickerName('Theatre & opera')).toBe('Theatre');
    expect(pickerName('Synthesizers')).toBe('Synthesizers');
  });

  it('goes group by group, by name in each, the ones not spending last', () => {
    const categories = categoriesFrom([
      {key: 'coffee', label: 'Coffee', icon: '☕', spending: true, group: 'food'},
      {key: 'bike', label: 'Bike', icon: '🚲', spending: true, group: 'hobbies'},
    ]);
    const groups = pickerGroups(categories);
    const keysOf = (label: string) => groups.find(group => group.label === label)?.categories.map(({key}) => key);
    expect(groups.map(group => group.label)).toEqual([
      'Food',
      'Home',
      'Transport',
      // Going out has none here: it is left out.
      'Hobbies',
      'Shopping',
      'The rest',
      'Not spending',
    ]);
    expect(keysOf('Food')).toEqual(['coffee', 'eating-out', 'groceries']);
    expect(keysOf('Hobbies')).toEqual(['bike']);
    expect(new Set(keysOf('Not spending'))).toEqual(new Set(['ignored', 'income', 'own']));
    // Savings is set by Tillroll, never picked.
    expect(groups.flatMap(group => group.categories.map(({key}) => key))).not.toContain('savings');
  });
});
