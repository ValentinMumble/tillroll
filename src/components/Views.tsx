import {FreshPayments} from '../freshPayments';
import {onDemand} from '../onDemand';
import {CategorySuggestions, PaymentOrders} from '../orders';
import {type Grain, periodEnd, periodStart, today} from '../periods';
import {isUnsure} from '../rowPicks';
import {paidSpot} from '../spot';
import {TripLabels} from '../tripLabels';
import type {AppData} from '../useData';
import type {Figures} from '../useFigures';
import type {PlaceNow} from '../usePlace';
import {CategoryBreakdown, type Focus, StoreBreakdown} from './Breakdown';
import {BudgetCard} from './Budgets';
import type {Dialog} from './Dialogs';
import {LabelList} from './LabelList';
import {Overview} from './Overview';
import {Payments} from './Payments';

// The views of the ⋯ menu load apart: the first screen does not wait for them.
const Calendar = onDemand(async () => (await import('./Calendar')).Calendar);
const Career = onDemand(async () => (await import('./Career')).Career);
const FunStats = onDemand(async () => (await import('./FunStats')).FunStats);
const TripsView = onDemand(async () => (await import('./TripsView')).TripsView);
const Savings = onDemand(async () => (await import('./Savings')).Savings);
const MoneyFlow = onDemand(async () => (await import('./MoneyFlow')).MoneyFlow);
const KeptChart = onDemand(async () => (await import('./KeptChart')).KeptChart);
const GoalLine = onDemand(async () => (await import('./GoalLine')).GoalLine);

interface Props {
  source: AppData;
  figures: Figures;
  place: PlaceNow;
  grain: Grain;
  onGrain: (grain: Grain) => void;
  chartSpan: number;
  onChartSpan: (span: number) => void;
  /** A column of the period chart. */
  onSelectPeriod: (period: string) => void;
  /** A month tapped by its name, to open in the overview. */
  onOpenMonth: (month: string) => void;
  /** Opens the payment list on a filter. */
  onFocus: (focus: Focus | null) => void;
  onSort: () => void;
  setDialog: (dialog: Dialog) => void;
}

/** The view open, one at a time, with the changes that can be made in it. */
export function Views({
  source,
  figures,
  place,
  grain,
  onGrain: changeGrain,
  chartSpan,
  onChartSpan: changeChartSpan,
  onSelectPeriod: selectChartPeriod,
  onOpenMonth: openMonth,
  onFocus: focusOn,
  onSort: openSorter,
  setDialog,
}: Props) {
  const {
    data,
    fetching,
    fresh,
    busy,
    categories,
    holders,
    labelNames,
    duplicates,
    toSort,
    setSavings,
    removeSavings,
    removeTrade,
    checkSharePrices,
    setBudget,
    categorize,
    setPayback,
    createCategoryFor,
    renameLabel,
    deleteLabel,
    setLabels,
    setTrip,
    importFiles,
    removePayslip,
    setTaxRate,
    setSavingsGoal,
    setSavingsOrder,
  } = source;
  const {
    currency,
    currencyRows,
    tripLabels,
    paymentOrders,
    suggestions,
    showBanks,
    lastDay,
    period,
    report,
    periodRows,
    balances,
    savingsOrder,
    savings,
    savingsBalance,
    hasSavings,
    toSavings,
    taxFor,
    chartSaved,
    toCheck,
  } = figures;
  const {tab, setTab, focus, setFocus, group, setGroup, paymentsRun, openAt, setOpenAt, openTab, openGroup} = place;
  const breakdown = {
    report,
    categories,
    currency,
    onFocus: focusOn,
  };

  return (
    <TripLabels.Provider value={tripLabels}>
      <FreshPayments.Provider value={fresh}>
        <PaymentOrders.Provider value={paymentOrders}>
          <CategorySuggestions.Provider value={suggestions}>
            {tab === 'overview' && (
              <Overview
                report={report}
                period={period}
                grain={grain}
                currency={currency}
                categories={categories}
                rows={periodRows}
                allRows={currencyRows}
                balances={balances}
                savingsBalance={savingsBalance}
                payslips={data?.payslips ?? {}}
                taxRate={data?.taxRate ?? null}
                budgets={data?.budgets ?? {}}
                toSort={toSort.length}
                toCheck={toCheck}
                showBanks={showBanks}
                labelNames={labelNames}
                onFocus={focusOn}
                onShow={next => {
                  openTab(next);
                  window.scrollTo({top: 0});
                }}
                onOpenGroup={openGroup}
                onSeeAllPayments={() => {
                  setFocus(null);
                  setTab('payments');
                  window.scrollTo({top: 0});
                }}
                onSelectPeriod={selectChartPeriod}
                onSort={openSorter}
                onCheck={() =>
                  setDialog({
                    type: 'check',
                    ids: periodRows
                      .filter(isUnsure)
                      .sort((first, second) => first.amount - second.amount)
                      .map(row => row.id),
                  })
                }
                onOpenStore={store => setDialog({type: 'store', store})}
                onEditStores={() => setDialog({type: 'stores', store: null})}
                onCategorize={(targets, category, scope) => void categorize(targets, category, scope)}
                onCreateCategory={(targets, label, icon, scope) => void createCategoryFor(targets, label, icon, scope)}
                onLabels={changes => void setLabels(changes)}
                onPayback={(row, paymentId) => void setPayback(row, paymentId)}
                onShowPaid={row => {
                  setFocus(null);
                  setOpenAt(paidSpot(row));
                  setTab('payments');
                }}
                toSavings={toSavings}
                hasSavings={hasSavings}
                chartSaved={chartSaved}
                savingsGoals={data?.savingsGoals ?? {}}
                chartSpan={chartSpan}
                onChartSpan={changeChartSpan}
                trips={data?.trips ?? {}}
                fetching={fetching}
              />
            )}
            {tab === 'calendar' && (
              <Calendar
                rows={currencyRows}
                categories={categories}
                currency={currency}
                initialYear={(grain === 'all'
                  ? lastDay
                  : periodEnd(period, grain) < lastDay
                    ? periodEnd(period, grain)
                    : lastDay
                ).slice(0, 4)}
                labelNames={labelNames}
                onLabels={changes => void setLabels(changes)}
                onOpenMonth={openMonth}
              />
            )}
            {tab === 'stats' && (
              <FunStats
                rows={currencyRows}
                currency={currency}
                categories={categories}
                uses={data?.uses ?? null}
                onEditCategories={() => setDialog({type: 'categories', store: null})}
                onOpenMonth={openMonth}
              />
            )}
            {tab === 'career' && (
              <Career
                payslips={data?.payslips ?? {}}
                taxRate={data?.taxRate ?? null}
                taxNotices={data?.taxNotices ?? {}}
                onTaxRate={rate => void setTaxRate(rate)}
                busy={busy === 'import'}
                onAdd={files => void importFiles(files)}
                onRemove={key => void removePayslip(key)}
                grants={data?.grants ?? {}}
              />
            )}
            {tab === 'trips' && (
              <TripsView
                rows={currencyRows}
                currency={currency}
                categories={categories}
                trips={data?.trips ?? {}}
                onOpenLabel={label => focusOn({type: 'label', key: label})}
                onTrip={(label, trip) => void setTrip(label, trip)}
                onLabels={changes => void setLabels(changes)}
                onShowLabels={() => {
                  openTab('categories');
                  window.setTimeout(() => document.querySelector('.card.labels')?.scrollIntoView({block: 'start'}), 50);
                }}
              />
            )}
            {tab === 'money' && (
              <Savings
                rows={currencyRows}
                currency={currency}
                values={data?.savingsValues ?? {}}
                statements={data?.savingsStatements ?? {}}
                trades={data?.trades ?? {}}
                prices={data?.prices ?? {}}
                holders={holders}
                balances={balances}
                onSave={(account, record) => void setSavings(account, record)}
                onRemove={(account, date) => void removeSavings(account, date)}
                onRemoveTrade={notice => void removeTrade(notice)}
                onCheckPrices={data?.source === 'owner' ? checkSharePrices : undefined}
                order={savingsOrder}
                onOrder={order => void setSavingsOrder(order)}
              />
            )}
            {tab === 'money' && (
              <MoneyFlow
                report={report}
                grain={grain}
                currency={currency}
                categories={categories}
                toSavings={toSavings}
              />
            )}
            {tab === 'money' && (
              <KeptChart
                report={report}
                grain={grain}
                currency={currency}
                savings={savings}
                savingsGoals={data?.savingsGoals ?? {}}
                taxFor={taxFor}
                onSavingsGoal={(month, amount) => void setSavingsGoal(month, amount)}
                span={chartSpan}
                onSpan={changeChartSpan}
              >
                <GoalLine
                  rows={currencyRows}
                  categories={categories}
                  savings={savings}
                  goals={data?.savingsGoals ?? {}}
                  taxFor={taxFor}
                  year={grain === 'all' ? today().slice(0, 4) : periodStart(period, grain).slice(0, 4)}
                  hasRings={report.chartGrain === 'month'}
                  currency={currency}
                />
              </KeptChart>
            )}
            {tab === 'categories' && (
              <>
                <CategoryBreakdown
                  {...breakdown}
                  picked={group}
                  onPick={setGroup}
                  onEdit={() => setDialog({type: 'categories', store: null})}
                  onOpenCategory={category => setDialog({type: 'category', category})}
                />
                <BudgetCard
                  report={report}
                  grain={grain}
                  categories={categories}
                  budgets={data?.budgets ?? {}}
                  currency={currency}
                  onSave={(category, amount) => void setBudget(category, amount)}
                  onMonth={() => changeGrain('month')}
                />
                <LabelList
                  rows={currencyRows}
                  currency={currency}
                  onOpen={label => focusOn({type: 'label', key: label})}
                  onRename={(label, newLabel) => void renameLabel(label, newLabel)}
                  onDelete={label => void deleteLabel(label)}
                  categories={categories}
                  trips={data?.trips ?? {}}
                  onTrip={(label, trip) => void setTrip(label, trip)}
                  onLabels={changes => void setLabels(changes)}
                />
              </>
            )}
            {tab === 'stores' && (
              <StoreBreakdown
                {...breakdown}
                onEdit={() => setDialog({type: 'stores', store: focus?.type === 'store' ? focus.key : null})}
                onOpenStore={store => setDialog({type: 'store', store})}
                duplicates={duplicates.length}
                onDuplicates={() => setDialog({type: 'duplicates', pairs: duplicates})}
              />
            )}
            {tab === 'payments' && (
              <Payments
                key={paymentsRun}
                rows={
                  focus?.type === 'label'
                    ? currencyRows
                    : focus?.type === 'money-in'
                      ? [...report.cameIn, ...report.sales]
                      : periodRows
                }
                from={report.from}
                allRows={currencyRows}
                onAllTime={() => changeGrain('all')}
                categories={categories}
                focus={focus}
                onClearFocus={() => setFocus(null)}
                onCategorize={(targets, category, scope) => void categorize(targets, category, scope)}
                onCreateCategory={(targets, label, icon, scope) => void createCategoryFor(targets, label, icon, scope)}
                onEditStore={key => setDialog({type: 'stores', store: key})}
                onOpenStore={store => setDialog({type: 'store', store})}
                labelNames={labelNames}
                onLabels={changes => void setLabels(changes)}
                onFocusLabel={label => focusOn({type: 'label', key: label})}
                onFocusCategories={keys => setFocus(keys.length ? {type: 'category', keys} : null)}
                onFocusCheck={() => setFocus({type: 'check'})}
                onPayback={(row, paymentId) => void setPayback(row, paymentId)}
                showBanks={showBanks}
                openAt={openAt}
                onOpenedAt={() => setOpenAt(null)}
              />
            )}
          </CategorySuggestions.Provider>
        </PaymentOrders.Provider>
      </FreshPayments.Provider>
    </TripLabels.Provider>
  );
}
