import {money} from './format';

/** The texts remembered at most, before starting again: far more than there are names, so only typed searches add up. */
const REMEMBERED = 20_000;

/**
 * A reading of a text that remembers its answers. The same few thousand names are read many times over before the first
 * picture, which waits for them. An answer is shared: never change it.
 */
export function remembering<Answer>(read: (text: string) => Answer) {
  const answers = new Map<string, Answer>();
  return (text: string) => {
    const known = answers.get(text);
    if (known !== undefined) return known;
    if (answers.size >= REMEMBERED) answers.clear();
    const answer = read(text);
    answers.set(text, answer);
    return answer;
  };
}

/** What a category cost, or "+€120" when its sales brought more than it bought. */
export const cost = (value: number, currency: string) =>
  `${value <= -0.5 ? '+' : ''}${money(Math.abs(value), currency)}`;

/** "€1,200 bought · €412 sold", from what it cost in the end and what its sales brought; null with no sale. */
export function boughtAndSold(net: number, sold: number, currency: string) {
  if (sold < 0.5) return null;
  const bought = net + sold;
  return `${bought >= 0.5 ? `${money(bought, currency)} bought · ` : ''}${money(sold, currency)} sold`;
}

/** Text to compare loosely: lower case, without accents ("Crédit" matches "credit"). Searches and store keys use it. */
export const plain = remembering(text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase());

/** Whether a text holds every word of what is typed, in any order ("lorient nantes" finds "Nantes ⇄ Lorient"). */
export function hasWords(text: string, typed: string) {
  const loose = plain(text);
  return plain(typed)
    .split(/\s+/)
    .every(word => loose.includes(word));
}

/** What an error says, for a notice. */
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong');

/** Whether what the bank writes says more than the store's name ("CARD LIDL 1234" does, "LIDL" does not for Lidl). */
export function saysMore(description: string, name: string) {
  const letters = (text: string) => plain(text).replace(/[^a-z0-9]/g, '');
  return !letters(name).includes(letters(description));
}

/** "1 payment", "3 payments". */
export const paymentCount = (count: number) => (count === 1 ? '1 payment' : `${count} payments`);
