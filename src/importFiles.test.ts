import {describe, expect, it} from 'vitest';
import type {PdfLine} from './bpce';
import {importWords, readFiles} from './importFiles';

/** Lines laid out as rows: each row a height and its runs, left to right. */
function page(rows: [number, [number, string][]][]): PdfLine[] {
  return rows.flatMap(([top, cells]) => cells.map(([left, text]) => ({page: 1, top, left, text})));
}

const taxNotice = (year: number) =>
  page([
    [29, [[128, `Impôt sur les revenus de ${year}`]]],
    [
      575,
      [
        [15, "Total de l'impôt sur le revenu net"],
        [527, '4100'],
      ],
    ],
    [
      720,
      [
        [15, 'Revenu fiscal de référence'],
        [522, '51400'],
      ],
    ],
  ]);

const assuranceVie = page([
  [56, [[121, 'RELEVE DE SITUATION DETAILLE DU 31/12/2024 AU 31/12/2025']]],
  [88, [[28, 'Votre contrat : MILLEVIE Essentielle 2']]],
  [170, [[31, 'Montant de votre épargne au 31/12/2025 : 1 300,00 EUR']]],
  [
    196,
    [
      [103, 'Fonds en euros'],
      [296, '-'],
      [395, '-'],
      [471, '1 300,00'],
    ],
  ],
  [770, [[28, 'BPCE Vie, Société anonyme']]],
]);

const tradeNotice = page([
  [55, [[361, 'OPERATION DE BOURSE']]],
  [285, [[142, 'Compte PEA']]],
  [325, [[14, 'ACHAT COMPTANT']]],
  [
    402,
    [
      [31, '05/03/2026'],
      [119, '20'],
      [162, 'EXAMPLE WORLD ETF'],
    ],
  ],
  [
    432,
    [
      [162, 'Code ISIN :'],
      [215, 'FR0000000001'],
      [388, 'Cours exécuté :'],
      [540, '10,125 EUR'],
    ],
  ],
  [481, [[68, 'Montant brut']]],
  [
    496,
    [
      [70, '202,50 EUR'],
      [217, '0,00 EUR'],
      [481, '202,50 EUR'],
    ],
  ],
  [818, [[27, 'Boursorama S.A.']]],
]);

/** What pdf.js would read of each made-up PDF, by its name. */
const PDFS: Record<string, PdfLine[]> = {
  'notice-2024.pdf': taxNotice(2024),
  'notice-2025.pdf': taxNotice(2025),
  'life.pdf': assuranceVie,
  'trade.pdf': tradeNotice,
  'payslip.pdf': page([[19, [[403, 'BULLETIN DE PAIE']]]]),
  'recipe.pdf': page([[19, [[40, 'Tarte aux pommes']]]]),
  'scan.pdf': [],
};

const readPdf = async (file: File) => PDFS[file.name];
const pdf = (name: string) => new File([], name, {type: 'application/pdf'});
const revolut = (name: string, ...lines: string[]) =>
  new File([['Type,Started Date,Completed Date,Description,Amount,Fee,Currency,State', ...lines].join('\n')], name, {
    type: 'text/csv',
  });
const LIDL = 'CARD_PAYMENT,2026-11-02 18:00:00,2026-11-03 09:00:00,Lidl,-12.40,0.00,EUR,COMPLETED';
const BAKERY = 'CARD_PAYMENT,2026-11-03 08:10:00,2026-11-04 09:00:00,Bakery,-3.20,0.00,EUR,COMPLETED';

describe('files imported together', () => {
  it('puts each where it belongs, whatever the order', async () => {
    const read = await readFiles(
      [pdf('notice-2025.pdf'), revolut('november.csv', LIDL), pdf('life.pdf'), pdf('notice-2024.pdf')],
      readPdf,
    );
    expect(read.problems).toEqual([]);
    expect(read.statements.map(item => item.transactions.map(row => row.description))).toEqual([['Lidl']]);
    expect(read.taxNotices.map(notice => notice.year)).toEqual(['2025', '2024']);
    expect(read.assuranceVie.map(item => item.statement.values.at(-1)?.value)).toEqual([1300]);
    expect(importWords(read)).toBe(
      '1 transaction read from november.csv. 2 tax notices for 2024 to 2025 income read. They are in Career. ' +
        'MILLEVIE Essentielle 2: 0 lines read from life.pdf, its value €1,300.00 on 31 Dec 2025. ' +
        'They are in Money, on its card.',
    );
  });

  it('reads a trade notice for the PEA, once when picked twice', async () => {
    const read = await readFiles([pdf('trade.pdf'), pdf('trade.pdf')], readPdf);
    expect(read.problems).toEqual([]);
    expect(importWords(read)).toBe(
      'PEA trade notice read: 20 EXAMPLE WORLD ETF bought on 5 Mar 2026. It is in Money, on the PEA.',
    );
  });

  it('counts a payment in two statements once', async () => {
    const read = await readFiles([revolut('first.csv', LIDL), revolut('second.csv', LIDL, BAKERY)], readPdf);
    expect(importWords(read)).toBe('2 transactions read from 2 files.');
  });

  it('reads the others when some cannot be, and says why', async () => {
    const read = await readFiles(
      [
        pdf('recipe.pdf'),
        pdf('payslip.pdf'),
        revolut('november.csv', LIDL),
        new File(['name;age\nAnn;4'], 'ages.csv', {type: 'text/csv'}),
        pdf('scan.pdf'),
      ],
      readPdf,
    );
    expect(read.statements).toHaveLength(1);
    expect(importWords(read)).toBe(
      '1 transaction read from november.csv. ' +
        'Not read: recipe.pdf, scan.pdf. Tillroll reads payslips, income tax notices, BPCE Vie statements and ' +
        'BoursoBank trade notices, as PDFs with text in them (a scan has none). ' +
        'Not read: payslip.pdf. A payslip in a layout Tillroll does not know. ' +
        'Not read: ages.csv. Not a Revolut, Crédit Coopératif or PayPal statement: it has no Description column.',
    );
  });
});
