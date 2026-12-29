/** As many digits as a keypad's display has room for, and the cents after a comma. */
export const PLACES = 6;
const CENTS = 2;

/** What is typed once this key is pressed: a digit or a comma after it, or ('erase') one less. */
export function typeKey(typed: string, key: string) {
  if (key === 'erase') return typed.slice(0, -1);
  if (key === ',') return typed.includes(',') ? typed : `${typed || '0'},`;
  const cents = typed.split(',')[1] ?? '';
  if (typed.replace(',', '').length >= PLACES || cents.length >= CENTS) return typed;
  return typed === '0' ? key : typed + key;
}

/** An amount as it would be typed: "450", "12,5". */
export const typedAmount = (amount: number) => String(Math.round(amount * 100) / 100).replace('.', ',');

/**
 * A field's text after a change, with the comma placed before its last two digits, as on a card reader: "6288888" gives
 * "62888,88", "5" gives "0,05". A comma typed by hand changes nothing. Empty again once the last digit is taken off.
 */
export function typedCents(text: string) {
  const digits = text
    .replace(/\D/g, '')
    .replace(/^0+/, '')
    .padStart(CENTS + 1, '0');
  if (!/\d/.test(text) || text === '0,0') return '';
  return `${digits.slice(0, -CENTS)},${digits.slice(-CENTS)}`;
}

/** A count as a tape counter shows it: three digits, with its leading zeros. */
export const counter = (count: number) => String(Math.min(999, Math.max(0, Math.round(count)))).padStart(3, '0');
