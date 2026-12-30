import {byMonth, careerYears, lengthOf} from '../career';
import {eur} from '../careerText';
import {periodLabel} from '../periods';
import type {Grants, Payslips, TaxNotices, TaxRate} from '../types';
import {AddPayslips} from './AddPayslips';
import {JobList} from './JobList';
import {PayChart} from './PayChart';
import {PayslipList} from './PayslipList';
import {TaxTable} from './TaxTable';

export interface Props {
  payslips: Payslips;
  /** The income tax rate typed from impots.gouv.fr. */
  taxRate: TaxRate | null;
  onTaxRate: (rate: number | null) => void;
  /** The tax notices' figures, by the year of the income. */
  taxNotices: TaxNotices;
  busy: boolean;
  /** Payslip PDFs picked: read on the device (see readPayslip). */
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  /** Shares an employer granted (BSPCE, stock options), under that employer's latest job. */
  grants?: Grants;
}

/**
 * Career: the payslips back to the first job, read from their PDFs. Where the pay stands now, the pay a month year by
 * year and where the gross goes, each job with its raise, the taxes year by year, and every payslip.
 */
export function Career({payslips, taxRate, onTaxRate, taxNotices, busy, onAdd, onRemove, grants = {}}: Props) {
  const list = byMonth(Object.values(payslips));
  const first = list[0];
  const latest = list.at(-1);
  if (!first || !latest) {
    return (
      <section className="card career-empty">
        <h2 className="view-title">Career</h2>
        <p className="hint">
          Your payslips, back to your first job: the pay a month year by year, each job and its raises, and the income
          tax. Add their PDFs: Tillroll reads them on this device and keeps only the figures.
        </p>
        <AddPayslips busy={busy} onAdd={onAdd} />
      </section>
    );
  }
  const employers = new Set(list.map(payslip => payslip.employer)).size;
  return (
    <div className="career">
      <section className="card career-now">
        <header className="card-head">
          <h2 className="view-title">Career</h2>
          <span className="view-total">{eur(latest.base ?? latest.gross)}</span>
          <span className="hint">
            {latest.base === null ? 'gross' : 'base salary'} in {periodLabel(latest.month, 'month')}, {eur(latest.net)}{' '}
            after tax
          </span>
        </header>
        <p className="career-facts">
          {latest.job ? `${latest.job} at ${latest.employer}` : latest.employer} · {lengthOf(first.month, latest.month)}{' '}
          since {periodLabel(first.month, 'month')} · {employers === 1 ? '1 employer' : `${employers} employers`} ·{' '}
          {list.length === 1 ? '1 payslip' : `${list.length} payslips`}
        </p>
      </section>
      <TaxTable
        years={careerYears(list)}
        payslips={list}
        taxRate={taxRate}
        onTaxRate={onTaxRate}
        taxNotices={taxNotices}
        busy={busy}
        onAdd={onAdd}
      />
      <PayChart payslips={list} taxRate={taxRate} />
      <JobList payslips={list} taxNotices={taxNotices} grants={Object.values(grants)} />
      <PayslipList payslips={list} busy={busy} onAdd={onAdd} onRemove={onRemove} />
    </div>
  );
}
