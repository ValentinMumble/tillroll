import {describe, expect, it} from 'vitest';
import {taxPutAsideBy, yearEstimate} from './career';
import {incomeTaxAlone} from './incomeTax';
import type {Payslip} from './types';

describe('incomeTaxAlone', () => {
  it('takes 10% off the salaries, then taxes each band at its rate', () => {
    // 50,000 less 5,000 is 45,000: 11% of 11,844 to 30,200 (2,019.16), 30% of 30,200 to 45,000 (4,440).
    expect(incomeTaxAlone(50000, '2026')).toEqual({tax: 6459, income: 45000, scaleYear: '2026', proposed: true});
  });

  it('caps the 10% deduction, and lowers a small tax (décote)', () => {
    expect(incomeTaxAlone(200000, '2025').income).toBe(200000 - 14555);
    // 20,000 less 2,000 is 18,000: 11% of 6,400 is 704, less 897 − 45.25% of 704.
    expect(incomeTaxAlone(20000, '2025').tax).toBe(126);
  });

  it('takes the nearest scale for a year it does not know', () => {
    expect(incomeTaxAlone(50000, '2031').scaleYear).toBe('2026');
    expect(incomeTaxAlone(50000, '2019').scaleYear).toBe('2024');
  });
});

describe('yearEstimate', () => {
  const payslip = (month: string, taxRate: number, extras: Payslip['extras'] = []): Payslip => ({
    month,
    employer: 'Acme',
    job: 'Engineer',
    paidOn: null,
    gross: 5000 + extras.reduce((sum, extra) => sum + extra.amount, 0),
    base: 5000,
    extras,
    contributions: 1100,
    employerContributions: 2000,
    taxable: 4000 + extras.reduce((sum, extra) => sum + extra.amount * 0.8, 0),
    netBeforeTax: 3900,
    tax: 4000 * (taxRate / 100),
    taxRate,
    net: 3900 - 4000 * (taxRate / 100),
  });

  it('counts the year to December with last December’s bonus, and spreads what is left over the untaxed months', () => {
    const payslips = [
      payslip('2025-12', 12, [{label: 'Prime de vacances', amount: 1000}]),
      ...['01', '02', '03', '04'].map(month => payslip(`2026-${month}`, 12)),
      ...['05', '06', '07', '08', '09', '10', '11'].map(month => payslip(`2026-${month}`, 0)),
    ];
    const estimate = yearEstimate(payslips);
    // 11 months of 4,000 taxable, and December's 4,000 plus 80% of the 1,000 bonus.
    expect(estimate?.projected).toBe(48800);
    expect(estimate?.taken).toBe(1920);
    expect(estimate?.tax).toBe(incomeTaxAlone(48800, '2026').tax);
    expect(estimate?.untaxed?.months).toBe(7);
    expect(estimate?.perMonth).toBeCloseTo(((estimate?.tax ?? 0) - 1920) / 8);
  });

  it('counts a rate typed from impots.gouv.fr only from two months after it was typed', () => {
    const payslips = [...['09', '10'].map(month => payslip(`2026-${month}`, 12)), payslip('2026-11', 0)];
    // Typed on 1 October: it counts from December, the one month still to come.
    expect(yearEstimate(payslips, {rate: 15, set: '2026-10-01'})?.toBeTaken).toBeCloseTo(600);
    // Typed on 1 November: it would count from January, so December takes nothing.
    expect(yearEstimate(payslips, {rate: 15, set: '2026-11-01'})?.toBeTaken).toBe(0);
  });

  it("keeps the tax to put aside on a year's untaxed months once pay takes tax again", () => {
    const payslips = [
      ...['01', '02', '03', '04', '05', '06', '07', '08', '09'].map(month => payslip(`2026-${month}`, 12)),
      ...['10', '11', '12'].map(month => payslip(`2026-${month}`, 0)),
      payslip('2027-01', 12),
    ];
    const taxFor = taxPutAsideBy(payslips);
    const perMonth = yearEstimate(payslips.slice(0, 12))?.perMonth ?? 0;
    expect(perMonth).toBeGreaterThan(0);
    // A month goes by the payslip before it: January lives on December's untaxed pay, February on January's taxed one.
    expect(taxFor('2026-11')).toBeCloseTo(perMonth);
    expect(taxFor('2027-01')).toBeCloseTo(perMonth);
    expect(taxFor('2026-10')).toBe(0);
    expect(taxFor('2027-02')).toBe(0);
  });

  it('puts nothing aside from the first payslip that takes tax again', () => {
    const before = [payslip('2026-11', 12), payslip('2026-12', 0), payslip('2027-01', 0)];
    expect(taxPutAsideBy(before)('2027-02')).toBeGreaterThan(0);
    const after = taxPutAsideBy([...before, payslip('2027-02', 12)]);
    expect(after('2027-02')).toBeGreaterThan(0);
    expect([after('2027-03'), after('2027-04')]).toEqual([0, 0]);
  });

  it('keeps it on the untaxed months of a year once pay takes tax again in that year', () => {
    const payslips = [
      ...['01', '02', '03', '04'].map(month => payslip(`2026-${month}`, 12)),
      ...['05', '06', '07'].map(month => payslip(`2026-${month}`, 0)),
      ...['08', '09'].map(month => payslip(`2026-${month}`, 12)),
    ];
    const taxFor = taxPutAsideBy(payslips);
    const toPay = yearEstimate(payslips)?.toPay ?? 0;
    expect(toPay).toBeGreaterThan(0);
    expect(['06', '07', '08'].map(month => taxFor(`2026-${month}`))).toEqual([toPay / 3, toPay / 3, toPay / 3]);
    expect(['05', '09', '10', '11', '12'].map(month => taxFor(`2026-${month}`))).toEqual([0, 0, 0, 0, 0]);
  });

  it('asks nothing of the months to come that a rate typed from impots.gouv.fr will tax', () => {
    const taxFor = taxPutAsideBy([payslip('2026-12', 12), payslip('2027-01', 0)], {rate: 8, set: '2026-12-05'});
    expect(taxFor('2027-02')).toBeGreaterThan(0);
    expect(taxFor('2027-03')).toBe(0);
  });

  it('asks nothing before pay was ever taxed', () => {
    expect(taxPutAsideBy([payslip('2026-01', 0), payslip('2026-02', 0)])('2026-03')).toBe(0);
  });
});
