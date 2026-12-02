import {hasWords, plain} from './text';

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
 * The labels in use to offer while one is typed (six at most): the ones not taken yet holding every word typed, in any
 * order, the ones starting with the first word first; the most used while nothing is typed (names come most used
 * first).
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
