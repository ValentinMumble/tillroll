import {describe, expect, it} from 'vitest';
import {boughtAndSold, cost, hasWords, saysMore} from './text';

describe('hasWords', () => {
  it('finds the words in any order, whatever their case and accents', () => {
    expect(hasWords('Nantes ⇄ Lorient', 'lorient Nantes')).toBe(true);
    expect(hasWords('Nantes ⇄ Lorient', 'nantes lorient')).toBe(true);
    expect(hasWords('Crédit Mutuel', 'mutuel cred')).toBe(true);
  });

  it('needs every word', () => {
    expect(hasWords('Nantes ⇄ Lorient', 'nantes paris')).toBe(false);
  });

  it('finds anything for nothing typed', () => {
    expect(hasWords('Nantes ⇄ Lorient', '')).toBe(true);
  });
});

describe('what a category bought and sold', () => {
  it('says both, the amount paid before the sales', () => {
    expect(boughtAndSold(788, 412, 'EUR')).toBe('€1,200 bought · €412 sold');
  });

  it('says only the sales when nothing was bought', () => {
    expect(boughtAndSold(-240, 240, 'EUR')).toBe('€240 sold');
  });

  it('says nothing without a sale', () => {
    expect(boughtAndSold(788, 0, 'EUR')).toBeNull();
  });

  it('puts a plus on what the sales brought beyond', () => {
    expect(cost(-140, 'EUR')).toBe('+€140');
    expect(cost(140, 'EUR')).toBe('€140');
  });
});

describe('saysMore', () => {
  it('is false when the bank writes the name alone, whatever its case and its signs', () => {
    expect(saysMore('LIDL', 'Lidl')).toBe(false);
    expect(saysMore('CAFE-DU PORT', 'Café du Port')).toBe(false);
  });

  it('is true when it adds a word or a number', () => {
    expect(saysMore('CARD LIDL 1234', 'Lidl')).toBe(true);
  });
});
