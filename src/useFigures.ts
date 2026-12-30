import {useMemo} from 'react';
import {taxPutAsideBy} from './career';
import {filesOverview} from './files';
import {ordersByPayment, suggestCategories} from './orders';
import {type Grain, periodEnd, periodOf, periodStart, today} from './periods';
import {buildReport} from './report';
import {isUnsure, rowsBetween} from './rowPicks';
import {countsAsSaved, inOrder, savingsAccounts, withCardToDebit} from './savings';
import {tripNames} from './trips';
import type {AppData} from './useData';
import {savingsNow} from './worth';

interface Picked {
  grain: Grain;
  /** How far back the period chart goes: 1, 2 or 3 times its usual length. */
  chartSpan: number;
  /** The period and the currency picked by hand; with none, the latest and the most used. */
  chosenPeriod: string | null;
  chosenCurrency: string | null;
}

/** What the views show, worked out from the payments: the period's report, the savings, the orders, what to check. */
export function useFigures(
  {data, rows, holders, categories}: Pick<AppData, 'data' | 'rows' | 'holders' | 'categories'>,
  {grain, chartSpan, chosenPeriod, chosenCurrency}: Picked,
) {
  // Currencies by number of payments: the main account first.
  const currencies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.currency, (counts.get(row.currency) ?? 0) + 1);
    return [...counts].sort((first, second) => second[1] - first[1]).map(([currency]) => currency);
  }, [rows]);
  const currency = chosenCurrency && currencies.includes(chosenCurrency) ? chosenCurrency : (currencies[0] ?? 'EUR');

  const currencyRows = useMemo(() => rows.filter(row => row.currency === currency), [rows, currency]);
  // The labels marked as trips: their chips wear the trips' colour.
  const tripLabels = useMemo(() => tripNames(data?.trips ?? {}), [data?.trips]);
  const paymentOrders = useMemo(() => ordersByPayment(rows, data?.orders ?? []), [rows, data?.orders]);
  const suggestions = useMemo(() => suggestCategories(rows, paymentOrders), [rows, paymentOrders]);

  // With payments from several banks, each payment shows its bank's letter.
  const showBanks = useMemo(() => new Set(rows.map(row => row.bank ?? 'Revolut')).size > 1, [rows]);

  const lastDay = currencyRows[0]?.date ?? today();
  const firstDay = currencyRows.at(-1)?.date ?? lastDay;
  const latestPeriod = periodOf(lastDay, grain);
  const firstPeriod = periodOf(firstDay, grain);
  const period =
    chosenPeriod && chosenPeriod >= firstPeriod && chosenPeriod <= latestPeriod ? chosenPeriod : latestPeriod;

  const report = useMemo(
    () => buildReport(currencyRows, period, grain, today(), categories, chartSpan),
    [currencyRows, period, grain, categories, chartSpan],
  );
  const periodRows = useMemo(() => rowsBetween(currencyRows, report.from, report.to), [currencyRows, report]);
  // The savings accounts; the payments that put money in one or take it back, by id, but the ones ignored by hand (see
  // countsAsSaved), and what the period put in, less what it took back.
  const balances = useMemo(
    () => withCardToDebit(data?.balances ?? [], data?.transactions ?? []),
    [data?.balances, data?.transactions],
  );
  const savingsOrder = useMemo(() => data?.savingsOrder ?? [], [data?.savingsOrder]);
  const savings = useMemo(
    () => inOrder(savingsAccounts(currencyRows, today().slice(0, 7), data?.savingsValues ?? {}, holders), savingsOrder),
    [currencyRows, data?.savingsValues, holders, savingsOrder],
  );
  /** What each holds now, for the overview's balances (the owner's only). */
  const savingsBalance = useMemo(
    () =>
      balances.length === 0
        ? null
        : savingsNow(
            currencyRows,
            currency,
            {
              values: data?.savingsValues ?? {},
              statements: data?.savingsStatements ?? {},
              trades: data?.trades ?? {},
              prices: data?.prices ?? {},
              holders,
            },
            savingsOrder,
          ),
    [
      balances.length,
      currencyRows,
      currency,
      data?.savingsValues,
      data?.savingsStatements,
      data?.trades,
      data?.prices,
      holders,
      savingsOrder,
    ],
  );
  const savingsMoves = useMemo(
    () => new Set(savings.flatMap(account => account.moves.filter(countsAsSaved).map(row => row.id))),
    [savings],
  );
  const toSavings = useMemo(
    () => periodRows.filter(row => savingsMoves.has(row.id)).reduce((sum, row) => sum - row.amount, 0),
    [periodRows, savingsMoves],
  );
  // The income tax each month puts aside: the Kept chart puts a month's savings goal on top of it.
  const payslips = data?.payslips;
  const taxRate = data?.taxRate ?? null;
  const taxFor = useMemo(() => taxPutAsideBy(Object.values(payslips ?? {}), taxRate), [payslips, taxRate]);
  // The same for each column of the period chart, which stacks it on the column's spending.
  const chartSaved = useMemo(() => {
    const moves = currencyRows.filter(row => savingsMoves.has(row.id));
    return report.series.map(item => {
      const from = periodStart(item.period, report.chartGrain);
      const to = periodEnd(item.period, report.chartGrain);
      return moves.filter(row => row.date >= from && row.date <= to).reduce((sum, row) => sum - row.amount, 0);
    });
  }, [currencyRows, savingsMoves, report]);
  const toCheck = useMemo(() => periodRows.filter(isUnsure).length, [periodRows]);
  // What each kind of file brought in, and what is missing: counted on the Import files button.
  const files = useMemo(
    () =>
      filesOverview(
        {
          payslips: data?.payslips ?? {},
          taxNotices: data?.taxNotices ?? {},
          savingsStatements: data?.savingsStatements ?? {},
          trades: data?.trades ?? {},
          transactions: data?.transactions ?? [],
          connections: data?.connections ?? [],
          rows,
          skipped: data?.skippedFiles ?? [],
        },
        today(),
      ),
    [data, rows],
  );

  return {
    currencies,
    currency,
    currencyRows,
    tripLabels,
    paymentOrders,
    suggestions,
    showBanks,
    firstDay,
    lastDay,
    firstPeriod,
    latestPeriod,
    period,
    report,
    periodRows,
    balances,
    savingsOrder,
    savings,
    savingsBalance,
    hasSavings: savingsMoves.size > 0,
    toSavings,
    taxFor,
    chartSaved,
    toCheck,
    files,
  };
}

export type Figures = ReturnType<typeof useFigures>;
