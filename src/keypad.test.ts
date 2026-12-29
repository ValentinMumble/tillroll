import {describe, expect, it} from 'vitest';
import {counter, typedAmount, typedCents, typeKey} from './keypad';

const type = (...keys: string[]) => keys.reduce(typeKey, '');

describe('typeKey', () => {
  it('puts each digit after the ones before', () => {
    expect(type('4', '5', '0')).toBe('450');
  });

  it('never keeps a leading zero', () => {
    expect(type('0', '7')).toBe('7');
  });

  it('takes one comma, after a zero when it comes first, and two digits after it', () => {
    expect(type(',', '5', ',', '2', '9')).toBe('0,52');
  });

  it('stops at what the display has room for', () => {
    expect(type('1', '2', '3', '4', '5', '6', '7')).toBe('123456');
  });

  it('takes the last one off, down to nothing', () => {
    expect(type('4', 'erase', 'erase')).toBe('');
  });
});

describe('typedCents', () => {
  /** What a field shows after each key: a character at its end, or its last one taken off. */
  const typeAll = (keys: string[], start = '') =>
    keys.reduce((text, key) => typedCents(key === 'erase' ? text.slice(0, -1) : text + key), start);

  it('places the comma before the last two digits', () => {
    expect(['5', '52', '529', '6288888'].map(typedCents)).toEqual(['0,05', '0,52', '5,29', '62888,88']);
    expect(typeAll([...'6288888'])).toBe('62888,88');
  });

  it('gives the same with the comma typed too', () => {
    expect(typeAll([...'62888,88'])).toBe('62888,88');
  });

  it('takes digits off one by one, down to nothing', () => {
    expect(typeAll(['erase'], '62888,88')).toBe('6288,88');
    expect(typeAll(['erase'], '0,05')).toBe('');
    expect(typedCents('')).toBe('');
  });

  it('takes a value of nothing', () => {
    expect(typeAll(['0'])).toBe('0,00');
    expect(typeAll(['0', '7'])).toBe('0,07');
    expect(typeAll(['0', 'erase'])).toBe('');
  });
});

describe('what a display shows', () => {
  it('writes an amount with a comma and no cents it does not have', () => {
    expect([typedAmount(450), typedAmount(12.5), typedAmount(0.1 + 0.2)]).toEqual(['450', '12,5', '0,3']);
  });

  it('keeps a counter on three digits', () => {
    expect([counter(0), counter(9.4), counter(1240), counter(-3)]).toEqual(['000', '009', '999', '000']);
  });
});
