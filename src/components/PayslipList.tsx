import {eur, monthName, WITHHELD_FROM} from '../careerText';
import {payslipKey} from '../payslip';
import {periodLabel} from '../periods';
import type {Payslip} from '../types';
import {AddPayslips} from './AddPayslips';
import type {Props} from './Career';

/** Every payslip, a year to a fold, newest first; the latest year open. */
export function PayslipList({
  payslips,
  busy,
  onAdd,
  onRemove,
}: Pick<Props, 'busy' | 'onAdd' | 'onRemove'> & {payslips: Payslip[]}) {
  const years = [...new Set(payslips.map(payslip => payslip.month.slice(0, 4)))].reverse();
  return (
    <section className="card career-payslips">
      <header className="card-head">
        <h2>Payslips</h2>
        <AddPayslips busy={busy} onAdd={onAdd} small />
      </header>
      {years.map((year, index) => {
        const ofYear = payslips.filter(payslip => payslip.month.startsWith(year)).reverse();
        return (
          <details key={year} className="fold" open={index === 0}>
            <summary>
              {year} ({ofYear.length})
            </summary>
            <div className="statement-table-wrap">
              <table className="statement-years career-payslip-table">
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col">Gross</th>
                    <th scope="col" className="is-wide">
                      Contributions
                    </th>
                    <th scope="col">Income tax</th>
                    <th scope="col">Paid</th>
                    <th scope="col">
                      <span className="visually-hidden">Take off</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ofYear.map(payslip => (
                    <tr key={payslipKey(payslip)}>
                      <th scope="row">
                        {monthName(payslip.month)} <span className="muted">· {payslip.employer}</span>
                        {payslip.extras.length > 0 && (
                          <span className="career-extras">
                            {payslip.extras.map(extra => `${extra.label} ${eur(extra.amount)}`).join(', ')}
                          </span>
                        )}
                      </th>
                      <td>{eur(payslip.gross)}</td>
                      <td className="is-wide">{eur(payslip.contributions)}</td>
                      <td>{payslip.month < WITHHELD_FROM ? '' : eur(payslip.tax)}</td>
                      <td>{eur(payslip.net)}</td>
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          aria-label={`Take off the payslip of ${periodLabel(payslip.month, 'month')}`}
                          onClick={() => onRemove(payslipKey(payslip))}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </section>
  );
}
