import {hasWords, plain} from './text';
import type {Labels} from './types';

/** A label as typed, tidied: single spaces, 40 characters at most. */
export const tidyLabel = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 40);

/** The list with the label added once, whatever its capitals. */
export function withLabel(list: string[], label: string) {
  return list.some(item => item.toLowerCase() === label.toLowerCase()) ? list : [...list, label];
}

/** The list without the label, whatever its capitals. */
export function withoutLabel(list: string[], label: string) {
  return list.filter(item => item.toLowerCase() !== label.toLowerCase());
}

/**
 * Every label in use, the one on the latest payment first (by the payments' days, `dayOf` giving a payment's day by its
 * id), then the most used of those on the same day; a label whose payments are all gone comes last.
 */
export function labelsByLastUse(labels: Labels, dayOf: (id: string) => string | undefined) {
  const uses = new Map<string, {latest: string; count: number}>();
  for (const [id, list] of Object.entries(labels)) {
    const day = dayOf(id) ?? '';
    for (const label of list) {
      const use = uses.get(label) ?? {latest: '', count: 0};
      uses.set(label, {latest: day > use.latest ? day : use.latest, count: use.count + 1});
    }
  }
  return [...uses]
    .sort(([, one], [, other]) => other.latest.localeCompare(one.latest) || other.count - one.count)
    .map(([label]) => label);
}

/**
 * The labels in use to offer while one is typed (six at most): the ones not taken yet holding every word typed, in any
 * order, the ones starting with the first word first; the last used while nothing is typed (names come last used
 * first, see labelsByLastUse).
 */
export function suggestLabels(names: string[], text: string, taken: string[] = [], limit = 6) {
  const typed = plain(tidyLabel(text));
  const first = typed.split(/\s+/)[0];
  return names
    .filter(label => !taken.some(item => item.toLowerCase() === label.toLowerCase()))
    .filter(label => hasWords(label, typed) && plain(label) !== typed)
    .sort((one, other) => Number(!plain(one).startsWith(first)) - Number(!plain(other).startsWith(first)))
    .slice(0, limit);
}
