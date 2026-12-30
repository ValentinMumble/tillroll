import {useCallback, useState} from 'react';
import {AddBank, CurrencyField, DataActions, OwnerLink, Reconnect, SyncButton} from './components/Account';
import {BankStatus} from './components/BankStatus';
import type {Focus} from './components/Breakdown';
import {type Dialog, Dialogs} from './components/Dialogs';
import {Landing} from './components/Landing';
import {NoticeBar} from './components/NoticeBar';
import {PullToRefresh} from './components/PullToRefresh';
import {Sidebar} from './components/Sidebar';
import {OverviewSkeleton} from './components/Skeleton';
import {TabBar} from './components/TabBar';
import {Toolbar} from './components/Toolbar';
import {TopBar} from './components/TopBar';
import {Views} from './components/Views';
import {type Grain, periodEnd, periodOf, shiftPeriod} from './periods';
import {storesToSort} from './toSort';
import {loadChartSpan, loadGrain, saveChartSpan, saveGrain} from './storage';
import {OWN_PERIODS} from './tabs';
import {useData} from './useData';
import {useFigures} from './useFigures';
import {useOrderLinks} from './useOrderLinks';
import {usePlace} from './usePlace';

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
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const place = usePlace();
  const {tab, setTab, focus, setFocus, setOpenAt, openTab} = place;
  /** The latest period and no filter, once other data comes in. */
  const resetView = useCallback(() => {
    setChosenPeriod(null);
    setFocus(null);
  }, [setFocus]);
  const source = useData({focus, setFocus, resetView});
  const {
    isOwner,
    data,
    loading,
    fetching,
    notice,
    setNotice,
    busy,
    outage,
    rows,
    toSort,
    sync,
    showSample,
    importFiles,
    setOrderPayments,
  } = source;
  const figures = useFigures(source, {grain, chartSpan, chosenPeriod, chosenCurrency});
  const {currencies, currency, currencyRows, firstDay, lastDay, firstPeriod, latestPeriod, period, toCheck} = figures;
  useOrderLinks({
    data,
    rows,
    paymentOrders: figures.paymentOrders,
    setOrderPayments,
    onOpen: spot => {
      setFocus(null);
      setOpenAt(spot);
      setTab('payments');
    },
  });

  /** The logo: the overview as it opens, on the latest period with no filter, without loading the page again. */
  function openHome() {
    resetView();
    openTab('overview');
    window.scrollTo({top: 0});
  }

  /** Another currency: its own periods and payments, from its latest period, no filter. */
  function changeCurrency(next: string) {
    setChosenCurrency(next);
    setChosenPeriod(null);
    setFocus(null);
  }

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

  const connections = data?.connections ?? [];
  const expired = connections.filter(item => item.expired);
  const canSync = isOwner && connections.length > expired.length;
  const hasData = currencyRows.length > 0;

  const status = !isOwner && data ? (data.source === 'sample' ? 'Sample data' : 'Your statement') : null;
  const bankStatus = isOwner && connections.length > 0 && <BankStatus connections={connections} />;
  const reconnect = isOwner && <Reconnect {...source} expired={expired} />;
  // The period bar's blue key syncs; the sidebar's link only on the views without that bar.
  const syncAction = (
    <>
      {reconnect}
      {OWN_PERIODS.includes(tab) && canSync && <SyncButton {...source} />}
    </>
  );
  const addBank = isOwner && hasData && (
    <AddBank busy={busy} connected={connections.length > 0} onOpen={() => setDialog({type: 'banks'})} />
  );
  const dataActions = (
    <DataActions {...source} hasData={hasData} late={figures.files.late} onFiles={() => setDialog({type: 'files'})} />
  );
  const ownerLink = <OwnerLink {...source} />;
  const footnote = isOwner
    ? 'Owner view: your synced account and statements, kept in the site store.'
    : 'Tillroll reads Revolut statements in your browser. Nothing you import leaves it.';
  const currencyField = (className: string) => (
    <CurrencyField className={className} currencies={currencies} currency={currency} onChange={changeCurrency} />
  );
  // The home-screen app syncs with a pull at the top of the page: its header leaves the Sync button to the ⋯ menu.
  const topBar = (
    <TopBar
      tab={tab}
      onTab={openTab}
      onHome={openHome}
      hasData={hasData}
      fetching={fetching}
      status={status}
      bankStatus={bankStatus}
      reconnect={reconnect}
      late={hasData ? figures.files.late : 0}
    >
      {canSync && <SyncButton {...source} className="button is-quiet" words="Sync now" />}
      {currencyField('menu-field')}
      {addBank}
      {dataActions}
      {ownerLink}
    </TopBar>
  );
  const noticeBar = notice && <NoticeBar notice={notice} onClose={() => setNotice(null)} />;
  const dialogs = <Dialogs dialog={dialog} setDialog={setDialog} source={source} figures={figures} onFocus={focusOn} />;

  // While the owner's payments load: the app's own frame (sidebar or tab bar, header) around the overview's outline.
  if (loading) {
    return (
      <div className="shell">
        <Sidebar tab={tab} onTab={openTab} onHome={openHome} toSort={0} onSort={() => undefined}>
          <span className="skeleton is-line" style={{width: '70%'}} />
        </Sidebar>
        <div className="main">
          {topBar}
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
        {topBar}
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
        {dialog?.type === 'banks' && dialogs}
        <footer className="foot">
          <p>
            {footnote} {ownerLink}
          </p>
        </footer>
      </div>
    );
  }

  const openSorter = () => setDialog({type: 'sort', queues: {unsure: toSort, automatic: storesToSort(rows, true)}});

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
            {ownerLink}
          </div>
        ) : (
          <>
            <div className="side-actions">
              {syncAction}
              {addBank}
              {dataActions}
            </div>
            <p className="side-links">{ownerLink}</p>
          </>
        )}
      </Sidebar>

      <div className="main">
        <PullToRefresh
          // The owner's refresh fetches the banks' latest payments; anyone else's loads the page again.
          onRefresh={canSync ? sync : async () => window.location.reload()}
          syncs={canSync}
        />
        {topBar}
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
          <Views
            source={source}
            figures={figures}
            place={place}
            grain={grain}
            onGrain={changeGrain}
            chartSpan={chartSpan}
            onChartSpan={changeChartSpan}
            onSelectPeriod={selectChartPeriod}
            onOpenMonth={openMonth}
            onFocus={focusOn}
            onSort={openSorter}
            setDialog={setDialog}
          />
        </main>

        <footer className="foot">
          <p>{footnote}</p>
        </footer>
      </div>

      <TabBar tab={tab} onTab={openTab} toCheck={toCheck} />

      {dialogs}
    </div>
  );
}
