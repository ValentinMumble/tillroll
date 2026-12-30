import type {Grant, Payslip, TaxNotice} from '../../../src/types';
import {HttpError} from '../http.js';
import {GRANTS, PAYSLIPS, redis, SKIPPED_FILES, TAX_NOTICES, TAX_RATE} from '../store.js';
import {isAmount, isDay, isName, isShare, isText} from './checks.js';
import {saveEntries, type Saves} from './entries.js';

/* Payslips, tax notices, the tax rate, grants, and the files one does not have. */

/** A tax notice's figures as src/taxNotice.ts reads them, and nothing else. */
function isTaxNotice(value: unknown, year: string): value is TaxNotice {
  const notice = value as TaxNotice;
  return (
    typeof notice === 'object' &&
    notice !== null &&
    Object.keys(notice).length === 8 &&
    notice.year === year &&
    (notice.shares === null || (isAmount(notice.shares) && notice.shares > 0 && notice.shares <= 20)) &&
    typeof notice.joint === 'boolean' &&
    (notice.salaries === null || isAmount(notice.salaries)) &&
    (notice.taxable === null || isAmount(notice.taxable)) &&
    [notice.tax, notice.withheld, notice.balance].every(isAmount)
  );
}

/** A grant's figures (see Grant), and nothing else. */
function isGrant(value: unknown): value is Grant {
  const grant = value as Grant;
  return (
    typeof grant === 'object' &&
    grant !== null &&
    Object.keys(grant).length === 10 &&
    [grant.employer, grant.plan, grant.kind].every(isName) &&
    [grant.granted, grant.cliff, grant.expires].every(isDay) &&
    Number.isInteger(grant.count) &&
    grant.count > 0 &&
    grant.count < 1e7 &&
    isAmount(grant.price) &&
    grant.price > 0 &&
    isShare(grant.atCliff) &&
    isShare(grant.quarterly)
  );
}

/** A payslip's figures as src/payslip.ts reads them, and nothing else. */
function isPayslip(value: unknown): value is Payslip {
  const payslip = value as Payslip;
  return (
    typeof payslip === 'object' &&
    payslip !== null &&
    Object.keys(payslip).length === 14 &&
    typeof payslip.month === 'string' &&
    /^\d{4}-\d{2}$/.test(payslip.month) &&
    isText(payslip.employer, 120) &&
    (payslip.job === null || isText(payslip.job, 120)) &&
    (payslip.paidOn === null || isDay(payslip.paidOn)) &&
    [
      payslip.gross,
      payslip.contributions,
      payslip.employerContributions,
      payslip.taxable,
      payslip.netBeforeTax,
      payslip.tax,
      payslip.net,
    ].every(isAmount) &&
    (payslip.taxRate === null || (isAmount(payslip.taxRate) && payslip.taxRate >= 0 && payslip.taxRate <= 100)) &&
    (payslip.base === null || isAmount(payslip.base)) &&
    Array.isArray(payslip.extras) &&
    payslip.extras.length <= 30 &&
    payslip.extras.every(
      extra => isText(extra?.label, 120) && isAmount(extra?.amount) && Object.keys(extra).length === 2,
    )
  );
}

export const careerSaves: Saves = {
  /**
   * { payslips: {"2026-11:akeneo": payslip or null} }: payslips' figures read from their PDFs (src/payslip.ts), the
   * figures only; null takes one off.
   */
  async payslips({payslips}) {
    await saveEntries(PAYSLIPS, payslips, {
      named: name => /^\d{4}-\d{2}:[a-z0-9-]{1,60}$/.test(name),
      valid: isPayslip,
      atMost: 1000,
      error: 'Expected payslips by month and employer',
    });
  },

  /** { notices: {"2024": notice or null} }: tax notices' figures (src/taxNotice.ts); null takes one off. */
  async 'tax-notices'({notices}) {
    await saveEntries(TAX_NOTICES, notices, {
      named: year => /^\d{4}$/.test(year),
      valid: isTaxNotice,
      atMost: 100,
      error: 'Expected tax notices by year',
    });
  },

  /** { file: "payslip:2026-12", skipped }: a file the owner does not have, never asked for again, or asked for after all. */
  async 'skipped-files'({file, skipped}) {
    const valid =
      typeof file === 'string' &&
      file.length <= 120 &&
      /^(payslip|tax-notice|assurance-vie|bank):./.test(file) &&
      typeof skipped === 'boolean';
    if (!valid) throw new HttpError(400, 'Expected a file and whether to skip it');
    return skipped ? redis().sadd(SKIPPED_FILES, file) : redis().srem(SKIPPED_FILES, file);
  },

  /** { grants: {"afk-2021": grant or null} }: shares an employer granted (see Grant); null takes one off. */
  async grants({grants}) {
    await saveEntries(GRANTS, grants, {
      named: name => /^[a-z0-9-]{2,60}$/.test(name),
      valid: isGrant,
      atMost: 50,
      error: 'Expected grants by key',
    });
  },

  /** { taxRate: {rate, set} }: the income tax rate typed from impots.gouv.fr; null takes it off. */
  async 'tax-rate'({taxRate}) {
    if (taxRate === null) return redis().del(TAX_RATE);
    const {rate, set} = (taxRate ?? {}) as {rate?: unknown; set?: unknown};
    if (!isAmount(rate) || (rate as number) < 0 || (rate as number) > 100 || !isDay(set)) {
      throw new HttpError(400, 'Expected a rate between 0 and 100 and its day');
    }
    return redis().set(TAX_RATE, {rate, set});
  },
};
