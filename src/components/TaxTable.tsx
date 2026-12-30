import {useState} from 'react';
import {type CareerYear, yearEstimate} from '../career';
import {eur, monthName, percent, WITHHELD_FROM} from '../careerText';
import {parseAmount} from '../format';
import {dayLabel, periodLabel, shiftPeriod} from '../periods';
import type {Payslip, TaxNotices} from '../types';
import {AddPayslips} from './AddPayslips';
import type {Props} from './Career';
import {Info} from './Info';
import {LedgerRow} from './Ledger';
import {SalaryTaxChart} from './SalaryTaxChart';

/** A year's tax and what settling it took (+) or gave back, from its notice; dashes with none. */
function NoticeCells({notice}: {notice?: TaxNotices[string]}) {
  if (!notice) {
    return (
      <>
        <td className="muted">–</td>
        <td className="muted">–</td>
      </>
    );
  }
  return (
    <>
      <td>
        {eur(notice.tax)}
        {notice.joint && <span className="muted"> · the two of you</span>}
      </td>
      <td>
        {Math.abs(notice.balance) < 1 ? (
          <span className="muted">nothing</span>
        ) : notice.balance > 0 ? (
          <>+{eur(notice.balance)} paid</>
        ) : (
          <span className="is-up-good">{eur(-notice.balance)} back</span>
        )}
      </td>
    </>
  );
}

/**
 * The rate impots.gouv.fr gives now (Gérer mon prélèvement à la source), typed: pay takes it two or three months later,
 * so it counts from two months after it was typed until a payslip shows it. A text field that takes a decimal comma
 * ("9,8").
 */
function RateField({latest, taxRate, onTaxRate}: Pick<Props, 'taxRate' | 'onTaxRate'> & {latest?: Payslip}) {
  const [text, setText] = useState(taxRate ? String(taxRate.rate).replace('.', ',') : '');
  const typed = parseAmount(text);
  const valid = typed !== null && typed >= 0 && typed <= 100;
  const shown = taxRate !== null && latest?.taxRate === taxRate.rate;
  return (
    <form
      className="career-rate"
      onSubmit={event => {
        event.preventDefault();
        if (valid) onTaxRate(typed);
      }}
    >
      <label>
        <span>Your rate now, from impots.gouv.fr</span>
        <input
          className="text-input"
          inputMode="decimal"
          placeholder={latest?.taxRate !== null && latest?.taxRate !== undefined ? String(latest.taxRate) : '9,8'}
          value={text}
          onChange={event => setText(event.target.value)}
          aria-describedby="career-rate-hint"
        />
        <span aria-hidden="true">%</span>
      </label>
      <button type="submit" className="button is-quiet" disabled={!valid || typed === taxRate?.rate}>
        Save
      </button>
      {taxRate && (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setText('');
            onTaxRate(null);
          }}
        >
          Clear
        </button>
      )}
      <p className="hint" id="career-rate-hint">
        {taxRate
          ? shown
            ? `Your payslips show it now: it can be cleared.`
            : `Set on ${dayLabel(taxRate.set, true)}: pay takes it two or three months later, so the estimate counts it from ${periodLabel(shiftPeriod(taxRate.set.slice(0, 7), 'month', 2), 'month')}.`
          : 'Pay takes a new rate two or three months later: the estimate counts it from then.'}
      </p>
    </form>
  );
}

/**
 * Two cards. This year's income tax for one person taxed alone (see yearEstimate), as a receipt down to what is still to
 * pay, with the rate typed from impots.gouv.fr. Then year by year, what the tax return starts from: the salary and the
 * tax over the years as a chart, then the taxable pay (net imposable, the salary line the tax office fills in), the
 * income tax taken from pay and its share of the taxable, and what the notices say.
 */
export function TaxTable({
  years,
  payslips,
  taxRate,
  onTaxRate,
  taxNotices,
  busy,
  onAdd,
}: Pick<Props, 'taxRate' | 'onTaxRate' | 'taxNotices' | 'busy' | 'onAdd'> & {
  years: CareerYear[];
  payslips: Payslip[];
}) {
  const newestFirst = [...years].reverse();
  const estimate = yearEstimate(payslips, taxRate);
  return (
    <>
      {estimate && (
        // The latest year's income tax for one person taxed alone, on its pay to December, and what is still to pay.
        <section className="card career-taxes">
          <header className="card-head">
            <h2>Income tax in {estimate.year}</h2>
            <span className="hint">taxed alone</span>
            <Info>
              For one person on this pay alone (single, or in the year of a separation), on the{' '}
              {Number(estimate.scaleYear) + 1} scale{estimate.proposed ? ', still to be voted' : ''}. A couple taxed
              together pays less, and credits or other income change it: the tax office's notice has the real figure.
              What is still to pay is taken from September next year.
            </Info>
          </header>
          <div className="career-estimate">
            <div className="ledger">
              <LedgerRow label={`Taxable to ${monthName(estimate.latest)}`} value={eur(estimate.taxableSoFar)} />
              {estimate.coming > 0 && (
                <LedgerRow
                  label={`${estimate.coming === 1 ? 'December' : `${monthName(estimate.next)} to December`}, at the latest base${estimate.comingExtras > 0 ? ' with last year’s extras' : ''}`}
                  value={`+${eur(estimate.projected - estimate.taxableSoFar)}`}
                />
              )}
              <LedgerRow label="Taxable in the year" value={eur(estimate.projected)} total />
              <LedgerRow label="Income tax for the year" value={eur(estimate.tax)} />
              <LedgerRow
                label={`Taken from pay${estimate.untaxed ? `, none since ${monthName(estimate.untaxed.from)}` : ''}`}
                value={`−${eur(estimate.taken)}`}
                swatch="tax"
              />
              {estimate.toBeTaken >= 0.5 && (
                <LedgerRow label="Still to be taken from pay" value={`−${eur(estimate.toBeTaken)}`} swatch="tax" />
              )}
              {estimate.toPay >= 0.5 ? (
                <LedgerRow label="Still to pay" value={eur(estimate.toPay)} total big />
              ) : (
                <LedgerRow label="Back from the tax office" value={eur(-estimate.toPay)} total big />
              )}
              {estimate.perMonth !== null && (
                <LedgerRow
                  label={
                    estimate.untaxed
                      ? `To put aside a month since ${monthName(shiftPeriod(estimate.untaxedOfYear[0], 'month', 1))}`
                      : 'To put aside for each month with none taken'
                  }
                  value={eur(estimate.perMonth)}
                />
              )}
            </div>
            <RateField taxRate={taxRate} onTaxRate={onTaxRate} latest={payslips.at(-1)} />
          </div>
        </section>
      )}
      <section className="card career-taxes">
        <header className="card-head">
          <h2>Salary and income tax, year by year</h2>
          <Info label="About these figures">
            Taxable is the net imposable: the salary the tax office puts on your return. Pay has had income tax taken
            since 2019, at the rate the tax office sets; before, it was all paid apart. The year's tax and what came
            then (paid after the return, or given back) are from the tax notices: a couple's are the household's.
          </Info>
          <AddPayslips busy={busy} onAdd={onAdd} small label="Add tax notices" />
        </header>
        <SalaryTaxChart years={years} payslips={payslips} taxNotices={taxNotices} taxRate={taxRate} />
        <div className="statement-table-wrap">
          <table className="statement-years">
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">Taxable</th>
                <th scope="col">Taken from pay</th>
                <th scope="col">Year's tax</th>
                <th scope="col">Then</th>
              </tr>
            </thead>
            <tbody>
              {newestFirst.map(year => (
                <tr key={year.year}>
                  <th scope="row">
                    {year.year}
                    {year.payslips < 12 && (
                      <span className="muted is-wide">
                        {' '}
                        · {year.payslips === 1 ? '1 month' : `${year.payslips} months`}
                      </span>
                    )}
                  </th>
                  <td>{eur(year.taxable)}</td>
                  <td>
                    {year.year < WITHHELD_FROM ? (
                      <span className="muted">none</span>
                    ) : (
                      <>
                        {eur(year.tax)} <span className="muted">· {percent(year.tax, year.taxable)}</span>
                      </>
                    )}
                  </td>
                  <NoticeCells notice={taxNotices[year.year]} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
