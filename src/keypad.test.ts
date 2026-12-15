import {describe, expect, it} from 'vitest';
import {counter, typedAmount, typeKey} from './keypad';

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

describe('what a display shows', () => {
  it('writes an amount with a comma and no cents it does not have', () => {
    expect([typedAmount(450), typedAmount(12.5), typedAmount(0.1 + 0.2)]).toEqual(['450', '12,5', '0,3']);
  });

  it('keeps a counter on three digits', () => {
    expect([counter(0), counter(9.4), counter(1240), counter(-3)]).toEqual(['000', '009', '999', '000']);
  });
});
