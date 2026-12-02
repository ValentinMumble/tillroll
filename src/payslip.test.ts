import {describe, expect, it} from 'vitest';
import type {PdfLine} from './bpce';
import {
  allExercisableFrom,
  baseGrowth,
  careerGaps,
  careerJobs,
  careerRaises,
  careerYears,
  exercisable,
  lengthOf,
  untaxedMonths,
} from './career';
import {employerName, payslipKey, payslipProblems, readPayslip, scannedAmount} from './payslip';
import type {Payslip} from './types';

/** Lines laid out as rows: each row a height and its runs, left to right. */
function page(rows: [number, [number, string][]][], number = 1): PdfLine[] {
  return rows.flatMap(([top, cells]) => cells.map(([left, text]) => ({page: number, top, left, text})));
}

// The layout from June 2025 on, with made-up figures.
const newLayout = page([
  [
    19,
    [
      [28, 'ACME NANTES'],
      [403, 'BULLETIN DE PAIE'],
    ],
  ],
  [36, [[414, 'Du 01-11-2026 au 30-11-2026']]],
  [53, [[28, '44100 NANTES']]],
  [
    219,
    [
      [28, 'Emploi'],
      [85, ':'],
      [91, 'Software Engineer'],
    ],
  ],
  [
    306,
    [
      [30, 'Salaire forfaitaire'],
      [483, '4800,00'],
    ],
  ],
  [
    316,
    [
      [30, 'Prime Astreinte'],
      [483, '200,00'],
    ],
  ],
  [
    376,
    [
      [30, '**** BRUT FISCAL ****'],
      [483, '5000,00'],
    ],
  ],
  [
    606,
    [
      [30, 'TOTAL DES COTISATIONS ET CONTRIBUTIONS'],
      [433, '1100,00'],
      [533, '2300,00'],
    ],
  ],
  [
    636,
    [
      [30, 'Net fiscal'],
      [483, '4100,00'],
    ],
  ],
  [
    666,
    [
      [30, 'NET A PAYER AVANT IMPOT SUR LE REVENU'],
      [468, '3900,00'],
    ],
  ],
  [
    727,
    [
      [400, 'Date de règlement'],
      [459, '24-11-2026'],
    ],
  ],
  [
    815,
    [
      [30, 'Impôt sur le revenu prélevé à la source [taux personnalisé]'],
      [344, '4100,00'],
      [398, '10%'],
      [445, '410,00'],
    ],
  ],
  [
    835,
    [
      [30, 'NET A PAYER AU SALARIE (en euros)'],
      [483, '3490,00'],
    ],
  ],
]);

// The earlier layout, on two pages: the first repeats the headings, the amounts are on the second.
const oldLayout = [
  ...page([
    [
      868,
      [
        [35, 'Siège social'],
        [258, 'BULLETIN DE SALAIRE'],
      ],
    ],
    [881, [[36, 'ACME']]],
    [891, [[265, 'Période de paie : 01/01/2022 au 31/01/2022']]],
    [
      1088,
      [
        [28, 'Emploi :'],
        [58, 'Lead Engineer'],
      ],
    ],
    [
      1137,
      [
        [32, '105000'],
        [63, 'Forfait 218 jours'],
        [396, '3.000,00'],
      ],
    ],
    [
      1145,
      [
        [32, '240000'],
        [63, 'Prime Exceptionnelle'],
        [396, '500,00'],
      ],
    ],
    [
      1196,
      [
        [32, '490100'],
        [63, '***REMUNERATION TOTALE***'],
        [396, '3.500,00'],
      ],
    ],
    [
      1430,
      [
        [32, '699500'],
        [63, '**TT COTISATIONS SALARIALES**'],
        [456, '780,00'],
      ],
    ],
    [
      1439,
      [
        [32, '699610'],
        [63, '**TT COTISATIONS PATRONALES**'],
        [536, '1.380,00'],
      ],
    ],
    [
      1455,
      [
        [32, '559970'],
        [63, '***NET IMPOSABLE***'],
        [396, '2.860,00'],
      ],
    ],
    [1495, [[32, 'NET A PAYER AVANT IMPOT SUR LE REVENU']]],
    [1549, [[433, 'NET A PAYER']]],
  ]),
  ...page(
    [
      [
        1495,
        [
          [32, 'NET A PAYER AVANT IMPOT SUR LE REVENU'],
          [520, '2.660,00'],
        ],
      ],
      [
        1530,
        [
          [33, 'Impôt sur le revenu prélevé à la source'],
          [288, '2.860,00'],
          [403, '4,60 %'],
          [455, '131,56'],
          [544, '131,56'],
        ],
      ],
      [1545, [[31, 'PAIEMENT PAR VIREMENT Le 26 Janvier 2022']]],
      [
        1549,
        [
          [433, 'NET A PAYER'],
          [521, '2.528,44 EUR'],
        ],
      ],
    ],
    2,
  ),
];

describe('readPayslip', () => {
  it('reads the layout from 2025, without the town in the employer', () => {
    expect(readPayslip(newLayout)).toEqual({
      month: '2026-11',
      employer: 'Acme',
      job: 'Software Engineer',
      paidOn: '2026-11-24',
      gross: 5000,
      base: 4800,
      extras: [{label: 'Prime Astreinte', amount: 200}],
      contributions: 1100,
      employerContributions: 2300,
      taxable: 4100,
      netBeforeTax: 3900,
      tax: 410,
      taxRate: 10,
      net: 3490,
    });
  });

  it('reads the earlier layout over two pages, the month’s tax and not the year’s', () => {
    expect(readPayslip(oldLayout)).toMatchObject({
      month: '2022-01',
      employer: 'Acme',
      job: 'Lead Engineer',
      paidOn: '2022-01-26',
      gross: 3500,
      base: 3000,
      extras: [{label: 'Prime Exceptionnelle', amount: 500}],
      contributions: 780,
      employerContributions: 1380,
      taxable: 2860,
      netBeforeTax: 2660,
      tax: 131.56,
      taxRate: 4.6,
      net: 2528.44,
    });
  });

  it('reads nothing from a PDF that is no payslip', () => {
    expect(readPayslip(page([[10, [[10, 'Relevé de situation détaillé']]]]))).toBeNull();
  });
});

describe('scannedAmount', () => {
  it('drops the marks text recognition adds, and puts back a last 0 read as letters', () => {
    expect(scannedAmount('2333,33ź')).toBe(2333.33);
    expect(scannedAmount('2117,2ął')).toBe(2117.2);
    expect(scannedAmount('• 4367,80')).toBe(4367.8);
    expect(scannedAmount('Cumuls')).toBeNull();
  });
});

describe('employerName', () => {
  it('writes an employer as people do', () => {
    expect(employerName('AGT DIGITAL', null)).toBe('AGT Digital');
    expect(employerName('AKENEO NANTES', 'NANTES')).toBe('Akeneo');
  });
});

const payslip = (month: string, gross: number, job: string, employer = 'Acme', base = gross): Payslip => ({
  month,
  employer,
  job,
  paidOn: null,
  gross,
  base,
  extras: [],
  contributions: gross * 0.22,
  employerContributions: gross * 0.4,
  taxable: gross * 0.8,
  netBeforeTax: gross * 0.78,
  tax: 0,
  taxRate: null,
  net: gross * 0.78,
});

describe('payslipProblems', () => {
  it('finds nothing wrong with figures that add up, and says what does not', () => {
    expect(payslipProblems(payslip('2026-01', 3000, 'Engineer'))).toEqual([]);
    expect(payslipProblems({...payslip('2026-01', 3000, 'Engineer'), net: 100})).toEqual([
      'net before tax less the tax is not the net paid',
    ]);
  });

  it('keys a payslip by its month and employer', () => {
    expect(payslipKey({month: '2026-11', employer: 'AGT Digital'})).toBe('2026-11:agt-digital');
  });
});

describe('a career', () => {
  const payslips = [
    payslip('2018-07', 2750, 'Developer', 'Small'),
    // A bonus month, and a first month cut short: neither is a raise.
    payslip('2018-08', 6000, 'Developer', 'Small', 2750),
    payslip('2019-09', 1400, 'Engineer', 'Acme', 2900),
    payslip('2019-10', 2900, 'Engineer'),
    payslip('2019-11', 2900, 'Engineer'),
    payslip('2019-12', 3200, 'Engineer'),
    payslip('2020-01', 3500, 'Lead'),
  ];

  it('adds up each year', () => {
    expect(careerYears(payslips).map(year => [year.year, year.payslips, year.gross])).toEqual([
      ['2018', 2, 8750],
      ['2019', 4, 10400],
      ['2020', 1, 3500],
    ]);
  });

  it('finds each job, its base pay first and last, and the gaps between payslips', () => {
    expect(careerJobs(payslips)).toEqual([
      {
        employer: 'Small',
        job: 'Developer',
        from: '2018-07',
        to: '2018-08',
        payslips: 2,
        firstGross: 2750,
        lastGross: 2750,
      },
      {
        employer: 'Acme',
        job: 'Engineer',
        from: '2019-09',
        to: '2019-12',
        payslips: 4,
        firstGross: 2900,
        lastGross: 3200,
      },
      {
        employer: 'Acme',
        job: 'Lead',
        from: '2020-01',
        to: '2020-01',
        payslips: 1,
        firstGross: 3500,
        lastGross: 3500,
      },
    ]);
    expect(careerGaps(payslips)).toEqual([{from: '2018-09', to: '2019-08'}]);
    expect(lengthOf('2019-09', '2020-01')).toBe('5 months');
    expect(lengthOf('2014-12', '2026-11')).toBe('12 years');
  });

  it('works out the tax still to come for the months paid at 0%, at the rate before', () => {
    const taxed = (month: string, rate: number) => ({...payslip(month, 5000, 'Lead'), taxable: 4000, taxRate: rate});
    expect(
      untaxedMonths([taxed('2026-03', 10), taxed('2026-04', 10), taxed('2026-05', 0), taxed('2026-06', 0)]),
    ).toEqual({from: '2026-05', to: '2026-06', months: 2, rate: 10, taxable: 8000, tax: 800});
    expect(untaxedMonths([taxed('2026-05', 12.9)])).toBeNull();
  });
});

describe('raises', () => {
  const payslip = (month: string, base: number, employer = 'Acme'): Payslip => ({
    month,
    employer,
    job: 'Engineer',
    paidOn: null,
    gross: base,
    base,
    extras: [],
    contributions: 0,
    employerContributions: 0,
    taxable: base,
    netBeforeTax: base,
    tax: 0,
    taxRate: null,
    net: base,
  });

  it('finds each rise of the base at one employer, not a change of employer', () => {
    const payslips = [payslip('2018-01', 2000, 'Small'), payslip('2019-01', 3000), payslip('2020-01', 3300)];
    expect(careerRaises(payslips)).toEqual([{month: '2020-01', employer: 'Acme', from: 3000, to: 3300}]);
    // 2,000 to 3,300 in two years: ×1.65, about +28% a year.
    expect(baseGrowth(payslips)?.times).toBeCloseTo(1.65);
    expect(baseGrowth(payslips)?.yearly).toBeCloseTo(Math.sqrt(1.65) - 1);
  });
});

describe('grants', () => {
  // Made-up: a quarter at the cliff, then 6.25% at the end of each full three months.
  const grant = {
    employer: 'Acme',
    plan: 'Plan 2023',
    kind: 'BSPCE',
    granted: '2023-03-01',
    count: 1000,
    price: 10,
    cliff: '2024-01-01',
    atCliff: 0.25,
    quarterly: 0.0625,
    expires: '2033-03-01',
  };

  it('counts what can be bought on a day, rounded down', () => {
    expect(exercisable(grant, '2023-12-31')).toBe(0);
    expect(exercisable(grant, '2024-01-01')).toBe(250);
    expect(exercisable(grant, '2024-03-31')).toBe(250);
    expect(exercisable(grant, '2024-04-01')).toBe(312);
    expect(exercisable(grant, '2030-01-01')).toBe(1000);
  });

  it('says when all of it can be bought', () => {
    expect(allExercisableFrom(grant)).toBe('2027-01-01');
    expect(allExercisableFrom({...grant, atCliff: 0.4375})).toBe('2026-04-01');
  });
});
