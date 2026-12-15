import {describe, expect, it} from 'vitest';
import {BUILT_IN, DEFAULT_ICON, GROUPS} from './categories';
import {FACT_SHAPES, ICON_SHAPES} from './icon-shapes';
import {iconShape} from './icons';

describe('iconShape', () => {
  it('gives every built-in category and group an icon', () => {
    const icons = [...BUILT_IN, ...GROUPS].map(item => item.icon);
    expect([...icons, DEFAULT_ICON].filter(icon => !iconShape(icon))).toEqual([]);
  });

  it('finds an icon with or without the mark for colour, and for another emoji of the same thing', () => {
    expect(iconShape('✈️')?.name).toBe('Plane');
    expect(iconShape('✈')?.name).toBe('Plane');
    expect(iconShape('🏡')?.name).toBe('House');
  });

  it('has none for an emoji out of the set, which then shows as it is', () => {
    expect(iconShape('🦩')).toBeUndefined();
  });

  it('gives every fact and note an icon', () => {
    const sources = import.meta.glob<string>(
      ['./stats.ts', './trains.ts', './trips.ts', './year.ts', './hobbies.ts', './report.ts'],
      {query: '?raw', import: 'default', eager: true},
    );
    const icons = Object.values(sources).flatMap(source =>
      [...source.matchAll(/icon: .*/g)].flatMap(([line]) => [...line.matchAll(/'([^']+)'/g)].map(match => match[1])),
    );
    expect(icons.length).toBeGreaterThan(50);
    expect(icons.filter(icon => !iconShape(icon))).toEqual([]);
  });

  it('reads every drawing whole: lit pixels only, on the grid of 16 by 16', () => {
    for (const {name, path} of [...ICON_SHAPES, ...FACT_SHAPES]) {
      const boxes = [...path.matchAll(/M(-?\d+) (-?\d+)h(\d+)v1h-\d+z/g)].map(match => match.slice(1, 4).map(Number));
      expect(boxes.length, name).toBeGreaterThan(4);
      expect(
        boxes.filter(([left, top, wide]) => left < 0 || top < 0 || left + wide > 16 || top > 15),
        name,
      ).toEqual([]);
    }
    // A row and its mirrored half make one run: the heart's widest.
    expect(iconShape('❤')?.path).toContain('M0 4h1v1h-1zM15 4h1v1h-1z');
  });

  it('lists each emoji and each name once', () => {
    const shapes = [...ICON_SHAPES, ...FACT_SHAPES];
    expect(new Set(shapes.map(shape => shape.emoji)).size).toBe(shapes.length);
    expect(new Set(shapes.map(shape => shape.name)).size).toBe(shapes.length);
  });
});
