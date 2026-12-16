import {describe, expect, it} from 'vitest';
import type {PdfLine} from './bpce';
import {isTradeNotice, readTradeNotice} from './trades';

interface Notice {
  page?: number;
  account?: string;
  side?: string;
  day?: string;
  quantity?: string;
  price?: string;
  reference?: string;
  gross?: string;
  fees?: string;
  net?: string;
}

/** A made-up trade notice, laid out as the bank's: its labels, and its figures beside or under them. */
function notice({
  page = 1,
  account = 'Compte PEA',
  side = 'ACHAT COMPTANT',
  day = '05/03/2026',
  quantity = '20',
  price = '10,125 EUR',
  reference = '000000000001',
  gross = '202,50 EUR',
  fees = '0,00 EUR',
  net = '202,50 EUR',
}: Notice = {}): PdfLine[] {
  const cells: [number, number, string][] = [
    [818, 27, 'Boursorama S.A. au capital de 1 000 000,00 €'],
    [55, 361, 'OPERATION DE BOURSE'],
    [84, 509, `le ${day}`],
    [186, 317, 'MME MARTIN ANNE'],
    [285, 14, '00000 00000 00000000000'],
    [285, 142, account],
    [325, 14, side],
    [387, 107, 'Quantité'],
    [402, 31, day],
    [420, 35, '10:30:00'],
    [402, 119, quantity],
    [402, 162, 'EXAMPLE WORLD ETF'],
    [402, 388, 'Référence :'],
    [402, 532, reference],
    [432, 162, 'Code ISIN :'],
    [432, 215, 'FR0000000001'],
    [432, 388, 'Cours exécuté :'],
    [432, 540, price],
    [481, 68, 'Montant brut'],
    [481, 210, 'Commission'],
    [496, 70, gross],
    [496, 217, fees],
    [496, 481, net],
  ];
  return cells.map(([top, left, text]) => ({page, top, left, text}));
}

describe('a trade notice', () => {
  it('gives the share, how many, the price and what was paid, and nothing of its holder', () => {
    expect(isTradeNotice(notice())).toBe(true);
    const trades = readTradeNotice(notice());
    expect(trades).toEqual({
      '2026-03-05T10:30:00:FR0000000001:000000000001': {
        side: 'buy',
        date: '2026-03-05',
        isin: 'FR0000000001',
        name: 'EXAMPLE WORLD ETF',
        quantity: 20,
        price: 10.125,
        fees: 0,
        net: 202.5,
      },
    });
    expect(JSON.stringify(trades)).not.toMatch(/MARTIN|00000 00000/);
  });

  it('reads a sale, its fees and thousands written apart', () => {
    const [trade] = Object.values(
      readTradeNotice(
        notice({
          side: 'VENTE COMPTANT',
          quantity: '1 200',
          gross: '12 150,00 EUR',
          fees: '12,15 EUR',
          net: '12 137,85 EUR',
        }),
      ),
    );
    expect(trade).toMatchObject({side: 'sell', quantity: 1200, fees: 12.15, net: 12137.85});
  });

  it('reads one trade a page', () => {
    const lines = [...notice(), ...notice({page: 2, reference: '000000000002'})];
    expect(Object.keys(readTradeNotice(lines))).toHaveLength(2);
  });

  it('says why it leaves one out', () => {
    expect(() => readTradeNotice(notice({account: 'Compte Titres'}))).toThrow('another account than a PEA');
    expect(() => readTradeNotice(notice({price: '10,125 USD'}))).toThrow('A trade in USD');
    expect(() => readTradeNotice(notice({gross: '999,00 EUR'}))).toThrow('do not add up');
    expect(() => readTradeNotice(notice({quantity: '?'}))).toThrow('a layout Tillroll does not know');
  });

  it('knows no other PDF for one', () => {
    expect(isTradeNotice(notice().filter(line => line.text !== 'OPERATION DE BOURSE'))).toBe(false);
  });
});
