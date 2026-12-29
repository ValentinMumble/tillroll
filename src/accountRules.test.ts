import {describe, expect, it} from 'vitest';
import {interestOf, roomLeft} from './accountRules';

describe('roomLeft', () => {
  const account = (key: string, name: string, paidIn = 0) => ({key, name, paidIn});

  it('is what an LDDS can still hold, nothing once interest took it over its ceiling', () => {
    expect(roomLeft(account('livret', 'LDDS'), 9000)).toMatchObject({ceiling: 12_000, room: 3000});
    expect(roomLeft(account('livret', 'LDDS'), 12_050)).toMatchObject({ceiling: 12_000, room: 0});
  });

  it('is full once less than a euro fits', () => {
    expect(roomLeft(account('livret', 'LDDS'), 11_999.5)?.isFull).toBe(true);
    expect(roomLeft(account('livret', 'LDDS'), 11_998)?.isFull).toBe(false);
    expect(roomLeft(account('pea', 'PEA', 150_000), 90_000)?.isFull).toBe(true);
  });

  it('counts what was paid in a PEA, not what it is worth', () => {
    expect(roomLeft(account('pea', 'PEA', 50_000), 80_000)).toMatchObject({ceiling: 150_000, room: 100_000});
  });

  it('has a ceiling of its own for a Livret A', () => {
    expect(roomLeft(account('added-livret-a', 'Livret A'), 2950)).toMatchObject({ceiling: 22_950, room: 20_000});
  });

  it('is unknown for an account without a ceiling', () => {
    expect(roomLeft(account('added-livret-example', 'Livret Example'), 9000)).toBeNull();
    expect(roomLeft(account('assurance-vie', 'Assurance vie'), 9000)).toBeNull();
    expect(roomLeft(account('livret', 'Livret'), 9000)).toBeNull();
  });
});

describe('interestOf', () => {
  it('is what the value now earns in a year at the set rate', () => {
    expect(interestOf({key: 'livret', name: 'LDDS'}, 10_000)?.yearly).toBeCloseTo(170);
    expect(interestOf({key: 'added-livret-a', name: 'Livret A'}, 1000)?.yearly).toBeCloseTo(17);
  });

  it('pays less above €15,000 at La Nef', () => {
    const account = {key: 'added-livret-la-nef', name: 'Livret La Nef'};
    expect(interestOf(account, 2000)?.yearly).toBeCloseTo(10);
    expect(interestOf(account, 20_000)?.yearly).toBeCloseTo(80);
  });

  it('has no set rate for funds and shares, and says nothing of an account it does not know', () => {
    expect(interestOf({key: 'assurance-vie', name: 'Assurance vie'}, 1000)?.rate).toBeNull();
    expect(interestOf({key: 'pea', name: 'PEA'}, 1000)?.rate).toBeNull();
    expect(interestOf({key: 'added-example', name: 'Example'}, 1000)).toBeNull();
  });
});
