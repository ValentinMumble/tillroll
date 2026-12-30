import {HttpError} from '../http.js';
import {redis} from '../store.js';

/** The parts of the saving route a file holds, by name: each checks its body, then saves it. */
export type Saves = Record<string, (body: Record<string, unknown>) => Promise<unknown>>;

/** Saves the values sent in a hash, by name; null takes one off. It answers how many it kept, those taken off aside. */
export async function saveEntries(
  key: string,
  value: unknown,
  {
    named,
    valid,
    atMost,
    error,
  }: {
    named: (name: string) => boolean;
    valid: (item: unknown, name: string) => boolean;
    atMost: number;
    error: string;
  },
) {
  const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : [];
  const isValid = ([name, item]: [string, unknown]) => named(name) && (item === null || valid(item, name));
  if (entries.length === 0 || entries.length > atMost || !entries.every(isValid)) throw new HttpError(400, error);
  const gone = entries.filter(([, item]) => item === null).map(([name]) => name);
  const kept = Object.fromEntries(entries.filter(([, item]) => item !== null));
  const count = entries.length - gone.length;
  await Promise.all([gone.length ? redis().hdel(key, ...gone) : null, count ? redis().hset(key, kept) : null]);
  return count;
}
