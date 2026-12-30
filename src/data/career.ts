import {savePayslips, saveTaxNotices, saveTaxRate} from '../api';
import {periodLabel, today} from '../periods';
import type {Payslip, TaxNotice} from '../types';
import type {DataContext} from './model';

/** The changes to Career: payslips, tax notices and the tax rate. */
export function useCareerActions({data, dataNow, change, setNotice}: DataContext) {
  /** A payslip taken off (see payslipKey), with an Undo in the notice: a slip of the finger costs nothing. */
  async function removePayslip(key: string) {
    const removed = data?.payslips?.[key];
    if (!data || !removed) return;
    const payslips = {...data.payslips};
    delete payslips[key];
    await change({payslips}, () => savePayslips({[key]: null}));
    setNotice({
      tone: 'info',
      text: `The payslip of ${periodLabel(removed.month, 'month')} (${removed.employer}) is taken off.`,
      action: {label: 'Undo', run: () => void restorePayslip(key, removed)},
    });
  }

  /** The income tax rate typed from impots.gouv.fr, as of today; null takes it off. */
  async function setTaxRate(rate: number | null) {
    const taxRate = rate === null ? null : {rate, set: today()};
    await change({taxRate}, () => saveTaxRate(taxRate));
  }

  /** A payslip put back, among the payslips as they are by then. */
  async function restorePayslip(key: string, payslip: Payslip) {
    setNotice(null);
    await change({payslips: {...dataNow()?.payslips, [key]: payslip}}, () => savePayslips({[key]: payslip}));
  }

  /**
   * Payslips and tax notices read from their PDFs: their figures join the ones kept, a payslip of the same month and
   * employer or a notice of the same year replaces the one kept.
   */
  async function addCareer(payslips: Payslip[], notices: TaxNotice[]) {
    let saved = true;
    if (payslips.length > 0) {
      const {payslipKey} = await import('../payslip');
      const added = Object.fromEntries(payslips.map(payslip => [payslipKey(payslip), payslip]));
      saved = await change({payslips: {...dataNow()?.payslips, ...added}}, () => savePayslips(added));
    }
    if (notices.length > 0) {
      const added = Object.fromEntries(notices.map(notice => [notice.year, notice]));
      const taxNotices = {...dataNow()?.taxNotices, ...added};
      saved = (await change({taxNotices}, () => saveTaxNotices(added))) && saved;
    }
    return saved;
  }

  return {removePayslip, setTaxRate, addCareer};
}
