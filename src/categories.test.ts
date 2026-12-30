import {describe, expect, it} from 'vitest';
import {categoriesFrom, editsFrom, groupTotal} from './categories';

describe('groups', () => {
  const categories = categoriesFrom([
    {key: 'custom-bike-1', label: 'Bike', icon: '🚲', spending: true, hobby: true},
    {key: 'custom-bars-2', label: 'Bars', icon: '🍻', spending: true, group: 'going-out'},
    {key: 'custom-gifts-3', label: 'Gifts', icon: '🎁', spending: true},
    {key: 'custom-odd-4', label: 'Odd', icon: '🏷️', spending: true, group: 'nowhere' as 'other'},
    {key: 'groceries', label: 'Groceries', icon: '🛒', spending: true, group: 'personal'},
    {key: 'income', label: 'Money in', icon: '💶', spending: false},
  ]);

  it('puts each spending category in one group: the one set, a hobby in Hobbies, else its usual', () => {
    const groupOf = (key: string) => categories.byKey[key].group;
    expect(groupOf('custom-bike-1')).toBe('hobbies');
    expect(groupOf('custom-bars-2')).toBe('going-out');
    expect(groupOf('custom-gifts-3')).toBe('other');
    expect(groupOf('custom-odd-4')).toBe('other');
    expect(groupOf('groceries')).toBe('personal');
    expect(groupOf('eating-out')).toBe('food');
    expect(groupOf('income')).toBeNull();
    expect(categories.members.food).toEqual(['eating-out']);
  });

  it('gives a category its group’s colour', () => {
    expect(categories.colours['custom-bars-2']).toBe('var(--cat-7)');
    expect(categories.colours['custom-gifts-3']).toBe('var(--cat-grey)');
    expect(categories.colours.income).toBe('var(--cat-grey)');
  });

  it('saves a group only when it is not the usual one, and no hobby tick any more', () => {
    const edits = editsFrom(categories.list);
    expect(edits.find(edit => edit.key === 'custom-bike-1')).toEqual({
      key: 'custom-bike-1',
      label: 'Bike',
      icon: '🚲',
      spending: true,
      group: 'hobbies',
    });
    expect(edits.find(edit => edit.key === 'custom-gifts-3')).not.toHaveProperty('group');
    expect(edits.find(edit => edit.key === 'groceries')).toHaveProperty('group', 'personal');
    expect(edits.some(edit => edit.key === 'eating-out')).toBe(false);
  });

  it('adds up a group’s categories, one that sold more than it bought taking the rest off the others', () => {
    const totals = new Map([
      ['groceries', 120],
      ['eating-out', -15],
      ['bills', 40],
    ]);
    expect(groupTotal(totals, ['groceries', 'eating-out'])).toBe(105);
  });
});
