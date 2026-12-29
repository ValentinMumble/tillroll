import {useMemo} from 'react';
import {taxPutAsideBy} from '../career';
import type {Categories} from '../categories';
import {type Grain, shiftPeriod} from '../periods';
import type {Report} from '../report';
import type {Row} from '../rows';
import type {Tab} from '../tabs';
import {goalFor} from '../savings';
import type {SavingsNow} from '../worth';
import type {Balance, Budgets, CategoryKey, GroupKey, Labels, Payslips, SavingsGoals, TaxRate, Trips} from '../types';
import {Balances} from './Balances';
import {CategoryKnobs, type Focus, StoreBreakdown} from './Breakdown';
import {ChartSpan} from './ChartSpan';
import {BudgetCard} from './Budgets';
import {FixedSplit} from './FixedSplit';
import {Insights} from './Insights';
import {LatestPayments} from './LatestPayments';
import {PeriodChart} from './PeriodChart';
import {RegularPayments} from './RegularPayments';
import {Summary} from './Summary';
import {YourYear} from './YourYear';

interface Props {
  report: Report;
  period: string;
  grain: Grain;
  currency: string;
  categories: Categories;
  /** The period's payments, newest first. */
  rows: Row[];
  /** Every payment in this currency, from every period. */
  allRows: Row[];
  balances: Balance[];
  /** The savings accounts and what they hold now, under the balances; null with no balance. */
  savingsBalance: SavingsNow | null;
  /** The payslips and the rate typed from impots.gouv.fr: the income tax to put aside. */
  payslips: Payslips;
  taxRate: TaxRate | null;
  budgets: Budgets;
  /** Stores waiting to be sorted, and payments whose category is a guess to check. */
  toSort: number;
  toCheck: number;
  showBanks: boolean;
  labelNames: string[];
  onFocus: (focus: Focus) => void;
  /** Another view, from its top. */
  onShow: (tab: Tab) => void;
  /** Opens Categories on a group's channel. */
  onOpenGroup: (group: GroupKey) => void;
  onSeeAllPayments: () => void;
  onSelectPeriod: (period: string) => void;
  onSort: () => void;
  /** The payments to check, one at a time. */
  onCheck: () => void;
  onOpenStore: (store: {key: string; name: string}) => void;
  onEditStores: () => void;
  onCategorize: (rows: Row[], category: CategoryKey | null, scope: string) => void;
  onCreateCategory: (rows: Row[], label: string, icon: string, scope: string) => void;
  onLabels: (changes: Labels) => void;
  onPayback: (row: Row, paymentId: string | null) => void;
  /** Opens the payment list around the payment a money in pays back or refunds. */
  onShowPaid: (row: Row) => void;
  /** What the period put in savings accounts, less what it took back (a negative amount when it took back more). */
  toSavings: number;
  /** Some period moved money to or from savings. */
  hasSavings: boolean;
  /** The same for each of the period chart's columns. */
  chartSaved: number[];
  /** How much to put in savings each month, by the month it starts: the receipt says how a month does against it. */
  savingsGoals: SavingsGoals;
  /** How far back the period chart goes: 1, 2 or 3 times its usual length. */
  chartSpan: number;
  onChartSpan: (span: number) => void;
  /** The labels marked as trips, for a year's facts. */
  trips: Trips;
  /** New payments are on their way (see useData). */
  fetching?: boolean;
}

/**
 * The overview, in a fixed order (see docs/visual-guidelines.md): the period so far, the balances, the biggest
 * categories as knobs, what is waiting to be sorted or checked, the latest payments, the year in a few numbers (a year
 * only), then the period chart, top stores and regular payments, budgets, fixed and flexible, and insights. Money in
 * and out is in Money.
 */
export function Overview({
  report,
  period,
  grain,
  currency,
  categories,
  rows,
  allRows,
  balances,
  savingsBalance,
  payslips,
  taxRate,
  budgets,
  toSort,
  toCheck,
  showBanks,
  labelNames,
  onFocus,
  onShow,
  onOpenGroup,
  onSeeAllPayments,
  onSelectPeriod,
  onSort,
  onCheck,
  onOpenStore,
  onEditStores,
  onCategorize,
  onCreateCategory,
  onLabels,
  onPayback,
  onShowPaid,
  toSavings,
  hasSavings,
  savingsGoals,
  chartSaved,
  chartSpan,
  onChartSpan,
  trips,
  fetching = false,
}: Props) {
  const breakdown = {report, categories, currency, onFocus};
  // A month of the latest year's run with no income tax taken from pay (and the months after it so far) puts its share
  // of the tax still to pay aside (see yearEstimate): a line of the receipt's money list.
  const taxFor = useMemo(() => taxPutAsideBy(Object.values(payslips), taxRate), [payslips, taxRate]);
  const putAside = grain === 'month' ? taxFor(period) : 0;
  // The lines the receipt's money list can have in a period of this length: it keeps room for them all (see Summary).
  const hasGoal = grain === 'month' && Object.values(savingsGoals).some(goal => goal > 0);
  const hasTax = useMemo(
    () => Object.values(payslips).some(payslip => taxFor(shiftPeriod(payslip.month, 'month', 1)) > 0),
    [payslips, taxFor],
  );
  const targets = Number(hasGoal) + Number(grain === 'month' && hasTax);
  return (
    <>
      <section className="receipt">
        <Summary
          report={report}
          grain={grain}
          currency={currency}
          toSavings={toSavings}
          onMoneyIn={() => onFocus({type: 'money-in'})}
          savingsGoal={grain === 'month' ? goalFor(savingsGoals, period) : null}
          incomeTax={putAside}
          room={{lines: (hasSavings || targets > 0 ? 2 : 0) + targets, heads: targets > 0 ? 1 : 0}}
          isSyncing={fetching}
          balances={
            <Balances
              balances={balances}
              savings={savingsBalance}
              currency={currency}
              onSavings={() => onShow('money')}
            />
          }
        />
      </section>
      <CategoryKnobs report={report} categories={categories} currency={currency} onOpenGroup={onOpenGroup} />
      {toSort > 0 && (
        <button type="button" className="sort-banner" onClick={onSort}>
          {toSort === 1 ? '1 store to sort' : `${toSort} stores to sort`}
          <span className="sort-banner-go" aria-hidden="true">
            ›
          </span>
        </button>
      )}
      {toCheck > 0 && (
        <button type="button" className="check-card" onClick={onCheck}>
          <span className="check-count">{toCheck}</span>
          <span className="check-text">
            <strong>{toCheck === 1 ? 'A payment to check' : 'Payments to check'}</strong>
            <span>Tillroll guessed their category</span>
          </span>
          <span className="sort-banner-go" aria-hidden="true">
            ›
          </span>
        </button>
      )}
      <LatestPayments
        rows={rows}
        categories={categories}
        onCategorize={onCategorize}
        onCreateCategory={onCreateCategory}
        showBanks={showBanks}
        labelNames={labelNames}
        onLabels={onLabels}
        onFocusLabel={label => onFocus({type: 'label', key: label})}
        onOpenStore={onOpenStore}
        onSeeAll={onSeeAllPayments}
        allRows={allRows}
        onPayback={onPayback}
        onShowPaid={onShowPaid}
        fetching={fetching && report.ongoing}
      />
      {grain === 'year' && (
        <YourYear year={period} rows={allRows} trips={trips} currency={currency} ongoing={report.ongoing} />
      )}
      <section className="card period-card">
        <header className="card-head">
          <h2>
            {report.chartGrain === 'week'
              ? 'Week by week'
              : report.chartGrain === 'year'
                ? 'Year by year'
                : 'Month by month'}
          </h2>
          <ChartSpan grain={report.chartGrain} span={chartSpan} onChange={onChartSpan} />
        </header>
        <PeriodChart
          series={report.series}
          selected={grain === 'all' ? '' : period}
          grain={report.chartGrain}
          currency={currency}
          usual={report.usual}
          categories={categories}
          saved={chartSaved}
          onSelect={onSelectPeriod}
        />
      </section>
      <div className="columns">
        <StoreBreakdown
          {...breakdown}
          preview={{limit: 5, onSeeAll: () => onShow('stores')}}
          onEdit={onEditStores}
          onOpenStore={onOpenStore}
        />
        <RegularPayments
          subscriptions={report.subscriptions}
          yearAhead={report.yearAhead}
          currency={currency}
          onOpenStore={onOpenStore}
        />
      </div>
      <BudgetCard
        report={report}
        grain={grain}
        categories={categories}
        budgets={budgets}
        currency={currency}
        onEdit={() => onShow('categories')}
      />
      <FixedSplit report={report} grain={grain} currency={currency} />
      <Insights insights={report.insights} />
    </>
  );
}
