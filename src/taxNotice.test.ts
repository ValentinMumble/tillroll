import {describe, expect, it} from 'vitest';
import type {PdfLine} from './bpce';
import {benefitsBetween} from './career';
import {readTaxNotice} from './taxNotice';
import type {Payslip} from './types';

/** Lines laid out as rows: each row a height and its runs, left to right. */
function page(rows: [number, [number, string][]][]): PdfLine[] {
  return rows.flatMap(([top, cells]) => cells.map(([left, text]) => ({page: 1, top, left, text})));
}

describe('readTaxNotice', () => {
  it('reads a notice from 2020 on: a couple, what pay took and what came back', () => {
    const notice = page([
      [29, [[128, 'Impôt sur les revenus de 2022']]],
      [160, [[496, '2,00']]],
      [
        278,
        [
          [15, 'Total des salaires et assimilés'],
          [144, '2'],
          [274, '48000'],
          [361, '9000'],
        ],
      ],
      [
        399,
        [
          [15, 'Revenu imposable'],
          [522, '51300'],
        ],
      ],
      [
        575,
        [
          [15, "Total de l'impôt sur le revenu net"],
          [527, '4100'],
        ],
      ],
      [
        663,
        [
          [15, 'Retenue à la source prélevée en 2022 par vos verseurs de revenus :'],
          [508, '-'],
          [527, '3600'],
        ],
      ],
      [
        696,
        [
          [15, "Solde d'impôt sur les revenus 2022 :"],
          [508, '-'],
          [527, '250'],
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
    expect(readTaxNotice(notice)).toEqual({
      year: '2022',
      shares: 2,
      joint: true,
      salaries: 48000,
      taxable: 51300,
      tax: 4100,
      withheld: 3600,
      balance: -250,
    });
  });

  it('reads a notice from before 2019: all the tax paid apart', () => {
    const notice = page([
      [29, [[363, "Impôt sur les revenus de l'année 2016"]]],
      [
        162,
        [
          [32, 'Total des salaires et assimilés'],
          [161, '2'],
          [341, '28446'],
        ],
      ],
      [
        228,
        [
          [32, 'Revenu imposable'],
          [556, '25601'],
        ],
      ],
      [
        312,
        [
          [285, 'Montant de votre impôt sur le revenu'],
          [523, '2 225,00 €'],
        ],
      ],
      [
        327,
        [
          [32, "Total de l'impôt sur le revenu net"],
          [561, '2225'],
        ],
      ],
      [
        351,
        [
          [32, 'Revenu fiscal de référence'],
          [556, '25601'],
        ],
      ],
    ]);
    expect(readTaxNotice(notice)).toMatchObject({year: '2016', joint: false, tax: 2225, withheld: 0, balance: 2225});
  });
});

describe('benefitsBetween', () => {
  const payslip = (month: string, taxable: number): Payslip => ({
    month,
    employer: 'Acme',
    job: null,
    paidOn: null,
    gross: taxable,
    base: taxable,
    extras: [],
    contributions: 0,
    employerContributions: 0,
    taxable,
    netBeforeTax: taxable,
    tax: 0,
    taxRate: null,
    net: taxable,
  });
  const notice = (year: string, salaries: number) => ({
    year,
    shares: 1,
    joint: false,
    salaries,
    taxable: salaries * 0.9,
    tax: 0,
    withheld: 0,
    balance: 0,
  });

  it('finds the benefits a notice declares beyond the payslips, in each year of the stretch', () => {
    const payslips = [payslip('2018-08', 20000), payslip('2019-09', 8000)];
    const notices = {'2018': notice('2018', 23500), '2019': notice('2019', 22000)};
    expect(benefitsBetween({from: '2018-09', to: '2019-08'}, payslips, notices)).toBe(3500 + 14000);
    expect(benefitsBetween({from: '2018-09', to: '2019-08'}, payslips, {})).toBe(0);
  });
});
