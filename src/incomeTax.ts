/*
 * French income tax on salaries, for one person taxed alone (one share): the 10% deduction for work costs, the scale
 * (barème) and the reduction for small amounts (décote). Credits, other income and a couple's shares are left out: the
 * tax office's notice has the real figure.
 */

interface Scale {
  /** Each band's start (per share) and its rate; the first band, from 0, is taxed at 0%. */
  bands: [number, number][];
  /** The 10% deduction for work costs: at least `min`, at most `max`. */
  deduction: {min: number; max: number};
  /** For one person: a tax under `limit` is lowered by `base` less 45.25% of it. */
  decote: {limit: number; base: number};
  /** Set by a budget still to be voted. */
  proposed?: boolean;
}

/** The scales by the year of the income they tax (2025 income: the 2026 budget's). */
const SCALES: Record<string, Scale> = {
  '2024': {
    bands: [
      [11497, 0.11],
      [29315, 0.3],
      [83823, 0.41],
      [180294, 0.45],
    ],
    deduction: {min: 495, max: 14171},
    decote: {limit: 1964, base: 889},
  },
  '2025': {
    bands: [
      [11600, 0.11],
      [29579, 0.3],
      [84577, 0.41],
      [181917, 0.45],
    ],
    deduction: {min: 504, max: 14555},
    decote: {limit: 1982, base: 897},
  },
  // The 2027 budget as presented on 1 October 2026: bands up 2.1%, the rest as for 2025 until it is voted.
  '2026': {
    bands: [
      [11844, 0.11],
      [30200, 0.3],
      [86353, 0.41],
      [185737, 0.45],
    ],
    deduction: {min: 504, max: 14555},
    decote: {limit: 1982, base: 897},
    proposed: true,
  },
};

/**
 * The income tax on a year's taxable salaries (net imposable) for one person taxed alone, with the scale of that year's
 * income: the nearest known one for a year without (the latest for a year still to come).
 */
export function incomeTaxAlone(salaries: number, incomeYear: string) {
  const years = Object.keys(SCALES).sort();
  const year = years.includes(incomeYear) ? incomeYear : incomeYear > (years.at(-1) ?? '') ? years.at(-1) : years[0];
  const scale = SCALES[year ?? '2025'];
  const deduction = Math.min(scale.deduction.max, Math.max(scale.deduction.min, salaries * 0.1));
  const income = Math.floor(Math.max(0, salaries - deduction));
  let tax = 0;
  scale.bands.forEach(([from, rate], index) => {
    const to = scale.bands[index + 1]?.[0] ?? Infinity;
    if (income > from) tax += (Math.min(income, to) - from) * rate;
  });
  if (tax < scale.decote.limit) tax = Math.max(0, tax - (scale.decote.base - 0.4525 * tax));
  return {tax: Math.round(tax), income, scaleYear: year ?? '2025', proposed: Boolean(scale.proposed)};
}
