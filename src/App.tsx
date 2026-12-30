import {useCallback, useEffect, useMemo, useState} from 'react';
import {bankName} from './banks';
import type {Category} from './categories';
import {BankDialog} from './components/BankDialog';
import {BankStatus} from './components/BankStatus';
import {CategoryBreakdown, type Focus, StoreBreakdown} from './components/Breakdown';
import {BudgetCard} from './components/Budgets';
import {CategoryDialog} from './components/CategoryDialog';
import {CategoryEditor} from './components/CategoryEditor';
import {DuplicatesDeck} from './components/DuplicatesDeck';
import {FilesDialog} from './components/FilesDialog';
import {LabelList} from './components/LabelList';
import {HomeLink} from './components/HomeLink';
import {Landing} from './components/Landing';
import {Logo} from './components/Logo';
import {Menu} from './components/Menu';
import {MergesDialog} from './components/MergesDialog';
import {Overview} from './components/Overview';
import {Payments} from './components/Payments';
import {PullToRefresh} from './components/PullToRefresh';
import {Sidebar} from './components/Sidebar';
import {OverviewSkeleton} from './components/Skeleton';
import {CheckDeck} from './components/CheckDeck';
import {Name, WithNames} from './components/Name';
import {Sorter} from './components/Sorter';
import {StoreDialog} from './components/StoreDialog';
import {StoreEditor} from './components/StoreEditor';
import {TabBar} from './components/TabBar';
import {Toolbar} from './components/Toolbar';
import type {Pair} from './duplicates';
import {taxPutAsideBy} from './career';
import {filesOverview} from './files';
import {type Grain, periodEnd, periodOf, periodStart, shiftPeriod, today} from './periods';
import {countsAsSaved, inOrder, savingsAccounts, withCardToDebit} from './savings';
import {buildReport} from './report';
import {savingsNow} from './worth';
import {isUnsure, rowsBetween, type StoreToSort, storesToSort} from './rows';
import {linkedOrder, orderDays, orderSpot, paidSpot, type Spot} from './spot';
import {loadChartSpan, loadGrain, saveCategoryView, saveChartSpan, saveGrain, savePaymentSort} from './storage';
import {FreshPayments} from './freshPayments';
import {CategorySuggestions, ordersByPayment, PaymentOrders, suggestCategories} from './orders';
import {TripLabels} from './tripLabels';
import {tripNames} from './trips';
import {onDemand} from './onDemand';
import {MENU_ONLY, OWN_PERIODS, type Tab, tabOf, TABS} from './tabs';
import type {CategoryKey, GroupKey} from './types';
import {useData} from './useData';
import type {Outage} from './api';

// The views of the ⋯ menu load apart: the first screen does not wait for them.
const Calendar = onDemand(async () => (await import('./components/Calendar')).Calendar);
const Career = onDemand(async () => (await import('./components/Career')).Career);
const FunStats = onDemand(async () => (await import('./components/FunStats')).FunStats);
const TripsView = onDemand(async () => (await import('./components/TripsView')).TripsView);
const Savings = onDemand(async () => (await import('./components/Savings')).Savings);
const MoneyFlow = onDemand(async () => (await import('./components/MoneyFlow')).MoneyFlow);
const KeptChart = onDemand(async () => (await import('./components/KeptChart')).KeptChart);
const GoalLine = onDemand(async () => (await import('./components/GoalLine')).GoalLine);

/** The sync's words in the sidebar and the ⋯ menu when the last one did not get through. */
const RETRY: Record<Outage, string> = {connection: 'No connection, retry', server: 'Sync failed, retry'};

/** The open dialog, with the store it was opened for. */
type Dialog =
  | {type: 'categories'; store: {key: string; name: string} | null}
  | {type: 'stores'; store: string | null}
  /** Every merged and renamed store. */
  | {type: 'merges'}
  /** One store, opened with a double-click; `back` is the dialog it was opened from, that comes back when it closes. */
  | {type: 'store'; store: {key: string; name: string}; back?: Dialog}
  /** One category's month by month, opened from its trend. */
  | {type: 'category'; category: CategoryKey}
  /** The bank picker, to connect another bank. */
  | {type: 'banks'}
  /** The files Tillroll reads: what is in, what is missing, and the file picker. */
  | {type: 'files'}
  /** The duplicates deck keeps the pairs it opened with, and starts at `position` when it comes back to one. */
  | {type: 'duplicates'; pairs: Pair[]; position?: number}
  /** The sorting deck keeps the list of stores it opened with. */
  | {type: 'sort'; queues: {unsure: StoreToSort[]; automatic: StoreToSort[]}}
  /** The period's payments to check, one at a time, by id. */
  | {type: 'check'; ids: string[]};

/** Where the page is: its view, and the filter of the payment list. One step of the browser's history each. */
interface Place {
  tab: Tab;
  focus: Focus | null;
}

/**
 * The place this history step holds (a reload keeps it), else the view in the address (#payments), else the
 * overview.
 */
function placeFromHistory(): Place {
  const saved = window.history.state as Place | null;
  // A category filter saved before it held several: its one category.
  const focus = saved?.focus as (Focus & {key?: string}) | null | undefined;
  // A view saved under an older name (Savings is Money now): the view that took its place.
  const tab = saved?.tab ? tabOf(saved.tab) : null;
  if (saved && tab && focus?.type === 'category' && !Array.isArray(focus.keys)) {
    return {tab, focus: focus.key ? {type: 'category', keys: [focus.key]} : null};
  }
  if (saved && tab) return {...saved, tab};
  return {tab: tabOf(window.location.hash.slice(1)) ?? 'overview', focus: null};
}

/**
 * Tillroll: one view at a time (picked in the sidebar or the tab bar) of the data useData holds, for the period, the
 * currency and the filter picked here, with the dialogs that change it.
 */
export default function App() {
  const [grain, setGrain] = useState<Grain>(loadGrain);
  // How far back the period chart goes: 1, 2 or 3 times its usual length.
  const [chartSpan, setChartSpan] = useState(loadChartSpan);
  const [chosenPeriod, setChosenPeriod] = useState<string | null>(null);
  const [chosenCurrency, setChosenCurrency] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus | null>(() => placeFromHistory().focus);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  // One view at a time: picked in the sidebar on wide screens, in the tab bar on a phone.
  const [tab, setTab] = useState<Tab>(() => placeFromHistory().tab);
  // The group whose channel Categories shows, the biggest with none: it stays picked while its payments are open.
  const [group, setGroup] = useState<GroupKey | null>(null);
  // Bumped to start the payment list over: a new key gives it a fresh search and no ticks.
  const [paymentsRun, setPaymentsRun] = useState(0);
  // Where the payment list opens around (see Payments' openAt): the payment a money in pays back, from the overview's
  // tag, or a Colisée order's payments.
  const [openAt, setOpenAt] = useState<Spot | null>(null);
  // An order Colisée links to (#order=<key>), until the orders are in to find its payments.
  const [orderLink, setOrderLink] = useState(() => linkedOrder(window.location.hash));
  /** The latest period and no filter, once other data comes in. */
  const resetView = useCallback(() => {
    setChosenPeriod(null);
    setFocus(null);
  }, []);
  const {
    isOwner,
    data,
    loading,
    fetching,
    notice,
    setNotice,
    busy,
    outage,
    categories,
    rows,
    holders,
    labelNames,
    duplicates,
    toSort,
    sync,
    changeCategory,
    saveCategoryList: saveCategories,
    mergeStores,
    setSavings,
    removeSavings,
    removeTrade,
    setBudget,
    markDistinct,
    categorize,
    setPayback,
    createCategoryFor,
    renameLabel,
    deleteLabel,
    setLabels,
    setTrip,
    separateStore,
    renameStore,
    editStore,
    addCategoryFor,
    importFiles,
    removePayslip,
    skipFile,
    setTaxRate,
    setSavingsGoal,
    setSavingsOrder,
    setOrderPayments,
    showSample,
    clearLocal,
    connect,
    enterOwnerKey,
    leaveOwnerView,
    disconnect,
    fresh,
  } = useData({focus, setFocus, resetView});

  /** A view picked in the sidebar or the tab bar. Picking Payments again clears its filter and search, newest first. */
  function openTab(next: Tab) {
    if (next === 'payments' && tab === 'payments') {
      setFocus(null);
      savePaymentSort({key: 'date', descending: true});
      setPaymentsRun(run => run + 1);
      window.scrollTo({top: 0});
    }
    if (next === 'categories') setGroup(null);
    setTab(next);
  }

  /** The logo: the overview as it opens, on the latest period with no filter, without loading the page again. */
  function openHome() {
    resetView();
    openTab('overview');
    window.scrollTo({top: 0});
  }

  /** One of the overview's knobs: Categories, its mixer on that group's channel. */
  function openGroup(next: GroupKey) {
    setGroup(next);
    saveCategoryView('list');
    setTab('categories');
    window.scrollTo({top: 0});
  }

  // Each view and filter is a step of the browser's history, in the address too (#payments): Back and Forward move
  // between them. The step Back lands on already holds the place, so it adds none.
  useEffect(() => {
    const place: Place = {tab, focus};
    if (JSON.stringify(window.history.state) === JSON.stringify(place)) return;
    const address = `${window.location.pathname}${window.location.search}${tab === 'overview' ? '' : `#${tab}`}`;
    if (window.history.state === null) window.history.replaceState(place, '', address);
    else window.history.pushState(place, '', address);
  }, [tab, focus]);

  useEffect(() => {
    function onPopState() {
      const place = placeFromHistory();
      setTab(place.tab);
      setFocus(place.focus);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Currencies by number of payments: the main account first.
  const currencies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.currency, (counts.get(row.currency) ?? 0) + 1);
    return [...counts].sort((first, second) => second[1] - first[1]).map(([currency]) => currency);
  }, [rows]);
  const currency = chosenCurrency && currencies.includes(chosenCurrency) ? chosenCurrency : (currencies[0] ?? 'EUR');

  /** Another currency: its own periods and payments, from its latest period, no filter. */
  function changeCurrency(next: string) {
    setChosenCurrency(next);
    setChosenPeriod(null);
    setFocus(null);
  }
  const currencyRows = useMemo(() => rows.filter(row => row.currency === currency), [rows, currency]);
  // The labels marked as trips: their chips wear the trips' colour.
  const tripLabels = useMemo(() => tripNames(data?.trips ?? {}), [data?.trips]);
  const paymentOrders = useMemo(() => ordersByPayment(rows, data?.orders ?? []), [rows, data?.orders]);
  const suggestions = useMemo(() => suggestCategories(rows, paymentOrders), [rows, paymentOrders]);
  // The orders matched here, saved when they change (the owner's only), so Colisée links those orders to their payment.
  const matchedJson = useMemo(() => JSON.stringify(orderDays(rows, paymentOrders)), [rows, paymentOrders]);
  const savedJson = useMemo(() => JSON.stringify(data?.orderPayments ?? {}), [data?.orderPayments]);
  const ownerOrders = data?.source === 'owner' && (data.orders?.length ?? 0) > 0;
  useEffect(() => {
    if (ownerOrders && matchedJson !== savedJson) void setOrderPayments(JSON.parse(matchedJson));
  }, [ownerOrders, matchedJson, savedJson, setOrderPayments]);
  // The order a Colisée link names: once the orders are in, the payment list opens around its payments (nothing when
  // none matched it). Set while rendering, as React does for state that follows other state.
  if (orderLink && data?.orders?.length) {
    const spot = orderSpot(rows, paymentOrders, orderLink);
    setOrderLink(null);
    if (spot) {
      setFocus(null);
      setOpenAt(spot);
      setTab('payments');
    }
  }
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

  function changeGrain(next: Grain) {
    if (next === grain) return;
    const end = periodEnd(period, grain);
    setChosenPeriod(periodOf(end < lastDay ? end : lastDay, next));
    setGrain(next);
    saveGrain(next);
  }

  /** How far back the charts go, the overview's and the savings', remembered on this device. */
  function changeChartSpan(next: number) {
    setChartSpan(next);
    saveChartSpan(next);
  }

  /** Another period. The filter stays (a category, a store, a label), to follow the same payments from year to year. */
  function changePeriod(next: string) {
    setChosenPeriod(next);
  }

  /** A month or a year picked by itself (the keypad, a calendar's month), whatever the length shown before. */
  function openPeriod(nextGrain: Grain, next: string) {
    setGrain(nextGrain);
    saveGrain(nextGrain);
    changePeriod(next);
  }

  /** A month tapped by its name (the calendar's) or its tape (the fun stats'), in the overview. */
  function openMonth(month: string) {
    openPeriod('month', month);
    setFocus(null);
    setTab('overview');
    window.scrollTo({top: 0});
  }

  /** Narrows the payment list to a category or a store, and opens it. */
  function focusOn(next: Focus | null) {
    setFocus(next);
    if (next) {
      setTab('payments');
      window.scrollTo({top: 0});
    }
  }

  /** A chart column: in the all-time view the columns are years, so a click opens that year. */
  function selectChartPeriod(next: string) {
    if (grain === 'all') {
      setGrain('year');
      saveGrain('year');
    }
    changePeriod(next);
  }

  /** The category editor's Save: a category added from a payment's list is picked for that store too. */
  async function saveCategoryList(list: Category[], added: CategoryKey | null) {
    await saveCategories(list);
    if (added && dialog?.type === 'categories' && dialog.store) await changeCategory(dialog.store.key, added);
  }

  const connections = data?.connections ?? [];
  const expired = connections.filter(item => item.expired);
  const live = connections.filter(item => !item.expired);
  const hasData = currencyRows.length > 0;

  // The account part (where the data comes from, sync, import, owner links): in the sidebar on wide screens, in the
  // header and the footer on a phone and on the first screen.
  const status = !isOwner && data ? (data.source === 'sample' ? 'Sample data' : 'Your statement') : null;
  const bankStatus = isOwner && connections.length > 0 && <BankStatus connections={connections} />;
  // Reconnecting and syncing stay in view on a phone; adding a bank goes in the header's ⋯ menu there. The
  // home-screen app syncs with a pull at the top of the page: its header leaves the Sync button to the ⋯ menu.
  const reconnectActions =
    isOwner &&
    expired.map(item => (
      <button
        key={item.id}
        type="button"
        className="button is-primary"
        disabled={busy !== null}
        onClick={() => void connect({name: item.bank, country: item.id.split('|')[1] ?? 'FR'})}
      >
        <span>
          Reconnect <Name>{bankName(item.bank)}</Name>
        </span>
      </button>
    ));
  const canSync = isOwner && live.length > 0;
  const syncButton = canSync && (
    <button type="button" className="button" disabled={busy !== null} onClick={() => void sync()}>
      {busy === 'sync' ? 'Syncing…' : outage ? RETRY[outage] : 'Sync'}
    </button>
  );
  // The period bar's blue key syncs; the sidebar's link only on the views without that bar.
  const syncAction = (
    <>
      {reconnectActions}
      {OWN_PERIODS.includes(tab) && syncButton}
    </>
  );
  const addBank = isOwner && hasData && (
    <button
      type="button"
      className={`button${connections.length ? ' is-quiet' : ' is-primary'}`}
      disabled={busy !== null}
      onClick={() => setDialog({type: 'banks'})}
    >
      {connections.length ? 'Manage banks' : 'Connect a bank'}
    </button>
  );
  const dataActions = (
    <>
      {hasData && (
        <button
          type="button"
          className="button files-button"
          disabled={busy === 'import'}
          onClick={() => setDialog({type: 'files'})}
        >
          {busy === 'import' ? 'Reading…' : 'Import files'}
          {files.late > 0 && (
            <span className="badge">
              {files.late}
              <span className="visually-hidden"> missing</span>
            </span>
          )}
        </button>
      )}
      {!isOwner && data && (
        <button type="button" className="button is-quiet" onClick={clearLocal}>
          {data.source === 'sample' ? 'Leave sample' : 'Remove data'}
        </button>
      )}
    </>
  );
  const linkList = [
    !isOwner && (
      <button key="key" type="button" className="link-button" onClick={() => void enterOwnerKey()}>
        Owner key
      </button>
    ),
    isOwner && (
      <button key="leave" type="button" className="link-button" onClick={() => void leaveOwnerView()}>
        Leave owner view
      </button>
    ),
  ].filter(Boolean);
  const links = linkList.flatMap((link, index) => (index ? [' · ', link] : [link]));
  const footnote = isOwner
    ? 'Owner view: your synced account and statements, kept in the site store.'
    : 'Tillroll reads Revolut statements in your browser. Nothing you import leaves it.';
  // With payments to show, the header (a phone's) names the view in large type, as an iPhone app does; the overview,
  // the app's home, and the first screen show the app's name instead.
  const title = hasData && tab !== 'overview' ? TABS.find(item => item.key === tab)?.label : undefined;
  // The currency, when there are several: in the sidebar on a wide screen, in the ⋯ menu on a phone. A click on the
  // list must not close the menu before a currency is picked.
  const currencyField = (className: string) =>
    currencies.length > 1 && (
      <label className={className} onClick={event => event.stopPropagation()}>
        Currency
        <select className="select" value={currency} onChange={event => changeCurrency(event.target.value)}>
          {currencies.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    );
  const header = (
    <header className="top">
      {title ? (
        <h1 className="brand">
          <Logo busy={fetching} />
          {title}
        </h1>
      ) : (
        <HomeLink busy={fetching} onHome={openHome} />
      )}
      <div className="top-actions">
        {/* The owner's banks, each with its last sync: too long for a phone's header, they open the ⋯ menu there. */}
        {status && <span className="status">{status}</span>}
        {reconnectActions}
        {/* The views first (the phone's tab bar has only four), then the data and the account, after a rule. */}
        <Menu label="More" count={hasData ? files.late : 0} counted="missing files">
          {hasData &&
            TABS.filter(item => MENU_ONLY.includes(item.key)).map(item => (
              <button
                key={item.key}
                type="button"
                className={`button is-quiet${tab === item.key ? ' is-current' : ''}`}
                onClick={() => {
                  openTab(item.key);
                  window.scrollTo({top: 0});
                }}
              >
                {item.label}
              </button>
            ))}
          {hasData && <hr className="menu-rule" />}
          {bankStatus && <div className="menu-status">{bankStatus}</div>}
          {canSync && (
            <button type="button" className="button is-quiet" disabled={busy !== null} onClick={() => void sync()}>
              {busy === 'sync' ? 'Syncing…' : outage ? RETRY[outage] : 'Sync now'}
            </button>
          )}
          {currencyField('menu-field')}
          {addBank}
          {dataActions}
          {linkList}
        </Menu>
      </div>
    </header>
  );
  const noticeBar = notice && (
    <div className={`notice is-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <p>
        <WithNames text={notice.text} names={notice.names} />
      </p>
      {notice.action && (
        <button type="button" className="notice-action" onClick={notice.action.run}>
          {notice.action.label}
        </button>
      )}
      <button type="button" aria-label="Close" onClick={() => setNotice(null)}>
        ✕
      </button>
    </div>
  );

  const bankDialog = dialog?.type === 'banks' && (
    <BankDialog
      connections={connections}
      busy={busy !== null}
      onConnect={bank => void connect(bank)}
      onDisconnect={connection => void disconnect(connection)}
      onClose={() => setDialog(null)}
    />
  );

  // While the owner's payments load: the app's own frame (sidebar or tab bar, header) around the overview's outline.
  if (loading) {
    return (
      <div className="shell">
        <Sidebar tab={tab} onTab={openTab} onHome={openHome} toSort={0} onSort={() => undefined}>
          <span className="skeleton is-line" style={{width: '70%'}} />
        </Sidebar>
        <div className="main">
          {header}
          {noticeBar}
          <OverviewSkeleton />
        </div>
        <TabBar tab={tab} onTab={openTab} />
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="page">
        {header}
        {noticeBar}
        <main>
          <Landing
            isOwner={isOwner}
            busy={busy}
            onSample={showSample}
            onImport={importFiles}
            onConnect={() => setDialog({type: 'banks'})}
          />
        </main>
        {bankDialog}
        <footer className="foot">
          <p>
            {footnote} {links}
          </p>
        </footer>
      </div>
    );
  }

  const openSorter = () => setDialog({type: 'sort', queues: {unsure: toSort, automatic: storesToSort(rows, true)}});
  const breakdown = {
    report,
    categories,
    currency,
    onFocus: focusOn,
  };

  return (
    <div className="shell">
      <Sidebar
        tab={tab}
        onTab={openTab}
        onHome={openHome}
        toSort={toSort.length}
        onSort={openSorter}
        fetching={fetching}
      >
        {currencyField('side-field')}
        {status && <p className="status">{status}</p>}
        {bankStatus}
        {/* Once a bank is connected these are rarely needed: small links, two a row. */}
        {isOwner && connections.length > 0 ? (
          <div className="side-actions is-small">
            {syncAction}
            {addBank}
            {dataActions}
            {linkList}
          </div>
        ) : (
          <>
            <div className="side-actions">
              {syncAction}
              {addBank}
              {dataActions}
            </div>
            <p className="side-links">{links}</p>
          </>
        )}
      </Sidebar>

      <div className="main">
        <PullToRefresh
          // The owner's refresh fetches the banks' latest payments; anyone else's loads the page again.
          onRefresh={canSync ? sync : async () => window.location.reload()}
          syncs={canSync}
        />
        {header}
        {noticeBar}
        <p className="visually-hidden" role="status">
          {fetching ? 'Getting new payments' : ''}
        </p>
        <Toolbar
          grain={grain}
          onGrain={changeGrain}
          period={period}
          onStep={steps => changePeriod(shiftPeriod(period, grain, steps))}
          canGoBack={period > firstPeriod}
          canGoForward={period < latestPeriod}
          onToday={period < latestPeriod ? () => changePeriod(latestPeriod) : undefined}
          onPick={openPeriod}
          firstDay={firstDay}
          lastDay={lastDay}
          onSync={canSync ? () => void sync() : undefined}
          syncing={busy === 'sync'}
          outage={outage}
          busy={busy !== null}
          periods={!OWN_PERIODS.includes(tab)}
        />

        <main className="view">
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
                      onCreateCategory={(targets, label, icon, scope) =>
                        void createCategoryFor(targets, label, icon, scope)
                      }
                      onLabels={changes => void setLabels(changes)}
                      onPayback={(row, paymentId) => void setPayback(row, paymentId)}
                      onShowPaid={row => {
                        setFocus(null);
                        setOpenAt(paidSpot(row));
                        setTab('payments');
                      }}
                      toSavings={toSavings}
                      hasSavings={savingsMoves.size > 0}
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
                        window.setTimeout(
                          () => document.querySelector('.card.labels')?.scrollIntoView({block: 'start'}),
                          50,
                        );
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
                      onCreateCategory={(targets, label, icon, scope) =>
                        void createCategoryFor(targets, label, icon, scope)
                      }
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
        </main>

        <footer className="foot">
          <p>{footnote}</p>
        </footer>
      </div>

      <TabBar tab={tab} onTab={openTab} toCheck={toCheck} />

      {dialog?.type === 'categories' && (
        <CategoryEditor
          categories={categories}
          forStore={dialog.store?.name ?? null}
          onSave={(list, added) => void saveCategoryList(list, added)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'stores' && (
        <StoreEditor
          rows={rows}
          rules={data?.rules ?? {}}
          categories={categories}
          merges={data?.merges ?? {}}
          preselected={dialog.store}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          onCategory={(storeKey, category) => void changeCategory(storeKey, category)}
          onMerge={(storeKeys, into) => void mergeStores(storeKeys, into)}
          onShowMerges={() => setDialog({type: 'merges'})}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'merges' && (
        <MergesDialog
          rows={rows}
          merges={data?.merges ?? {}}
          onSeparate={storeKey => void separateStore(storeKey)}
          onOpenStore={store => setDialog({type: 'store', store})}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'store' && (
        <StoreDialog
          // A look-alike opened from the dialog starts afresh, with its own name and category.
          key={dialog.store.key}
          store={dialog.store}
          rows={rows}
          rules={data?.rules ?? {}}
          categories={categories}
          onSave={(newName, category) => void editStore(dialog.store.key, dialog.store.name, newName, category)}
          onMore={() => setDialog({type: 'stores', store: dialog.store.key})}
          merges={data?.merges ?? {}}
          similar={duplicates
            .filter(pair => pair.first.key === dialog.store.key || pair.second.key === dialog.store.key)
            .map(pair => (pair.first.key === dialog.store.key ? pair.second : pair.first))}
          onSeparate={storeKey => void separateStore(storeKey)}
          onMergeInto={(storeKey, into) => void mergeStores([storeKey], into)}
          onOpenStore={store => setDialog({type: 'store', store, back: dialog.back})}
          onClose={() => setDialog(dialog.back ?? null)}
        />
      )}
      {dialog?.type === 'category' && (
        <CategoryDialog
          category={dialog.category}
          rows={currencyRows}
          categories={categories}
          currency={currency}
          onOpenPayments={() => focusOn({type: 'category', keys: [dialog.category]})}
          // The store dialog takes this one's place.
          onOpenStore={store => setDialog({type: 'store', store})}
          onClose={() => setDialog(null)}
        />
      )}
      {bankDialog}
      {dialog?.type === 'files' && (
        <FilesDialog
          files={files}
          isSample={data?.source === 'sample'}
          busy={busy === 'import'}
          onFiles={picked => void importFiles(picked)}
          onSkip={(key, skipped) => void skipFile(key, skipped)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'duplicates' && (
        <DuplicatesDeck
          pairs={dialog.pairs}
          categories={categories}
          onMerge={(storeKeys, into) => void mergeStores(storeKeys, into)}
          onDistinct={pair => void markDistinct(pair)}
          onCategory={(storeKey, category) => void changeCategory(storeKey, category)}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          start={dialog.position}
          onOpenStore={(store, position) =>
            setDialog({type: 'store', store, back: {type: 'duplicates', pairs: dialog.pairs, position}})
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'sort' && (
        <Sorter
          queues={dialog.queues}
          categories={categories}
          rules={data?.rules ?? {}}
          onPick={(storeKey, category) => void changeCategory(storeKey, category)}
          onNewCategory={(storeKey, label, icon) => void addCategoryFor(storeKey, label, icon)}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'check' && (
        <CheckDeck
          ids={dialog.ids}
          rows={periodRows}
          categories={categories}
          showBanks={showBanks}
          onPick={(row, category, scope) => void categorize([row], category, scope, false)}
          onShowList={() => {
            setDialog(null);
            focusOn({type: 'check'});
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
