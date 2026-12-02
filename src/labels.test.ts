import {describe, expect, it} from 'vitest';
import {labelsByLastUse, suggestLabels} from './labels';

describe('labelsByLastUse', () => {
  const days: Record<string, string> = {
    'pay-1': '2021-08-02',
    'pay-2': '2021-08-03',
    'pay-3': '2026-05-10',
    'pay-4': '2026-11-30',
    'pay-5': '2026-11-30',
    'pay-6': '2026-11-30',
  };
  const dayOf = (id: string) => days[id];

  it('puts the label on the latest payment first, the most used first on the same day, a lost one last', () => {
    const labels = {
      'pay-1': ['Italia 2021'],
      'pay-2': ['Italia 2021'],
      'pay-3': ['Napoli 2026'],
      'pay-4': ['Gift'],
      'pay-5': ['Shared'],
      'pay-6': ['Shared'],
      'gone-7': ['Old'],
    };
    expect(labelsByLastUse(labels, dayOf)).toEqual(['Shared', 'Gift', 'Napoli 2026', 'Italia 2021', 'Old']);
  });

  it('offers them in that order while nothing is typed', () => {
    const names = labelsByLastUse({'pay-1': ['Italia 2021'], 'pay-3': ['Napoli 2026']}, dayOf);
    expect(suggestLabels(names, '')).toEqual(['Napoli 2026', 'Italia 2021']);
  });
});
