import {useContext, useEffect, useRef, useState} from 'react';
import type {Categories} from '../categories';
import {money} from '../format';
import {
  filterCounts,
  isCounted,
  isSoldApart as isSoldUnder,
  listAround,
  listPayments,
  listTotals,
  SORTS,
} from '../paymentList';
import {dayLabel} from '../periods';
import {givenBack, isOwnMove, isUnsure, searchTerms} from '../rowPicks';
import type {Row} from '../rows';
import {paidSpot, type Spot} from '../spot';
import {
  loadPaymentSort,
  loadPaymentsEverything,
  loadPaymentsIncoming,
  loadPaymentsOwn,
  type PaymentSort,
  savePaymentSort,
  savePaymentsEverything,
  savePaymentsIncoming,
  savePaymentsOwn,
} from '../storage';
import {paymentCount} from '../text';
import {TripLabels} from '../tripLabels';
import type {CategoryKey, Labels} from '../types';
import type {Focus} from './Breakdown';
import {ListSwitches} from './ListSwitches';
import {Name} from './Name';
import {MoreMatches, PaymentFilters, SortButtons} from './PaymentFilters';
import {PaymentSheet} from './PaymentSheet';
import {PaymentTable} from './PaymentTable';
import {SelectionBar} from './SelectionBar';

interface Props {
  rows: Row[];
  /** The period's first day: a pay counted in its month from the one before says so. */
  from: string;
  /** Every period's payments in this currency: a search tells how many match outside the period. */
  allRows: Row[];
  /** Shows every period, for the matches outside this one. */
  onAllTime: () => void;
  categories: Categories;
  focus: Focus | null;
  onClearFocus: () => void;
  /** The category of some payments, for their stores or for these payments only (scope "store" or "payment"). */
  onCategorize: (rows: Row[], category: CategoryKey | null, scope: string) => void;
  onCreateCategory: (rows: Row[], label: string, icon: string, scope: string) => void;
  /** Opens the store editor on this store. */
  onEditStore: (storeKey: string) => void;
  /** Opens one store's dialog (name and category). */
  onOpenStore: (store: {key: string; name: string}) => void;
  /** Every label in use, offered while typing one. */
  labelNames: string[];
  /** Each changed payment's full list of labels. */
  onLabels: (changes: Labels) => void;
  onFocusLabel: (label: string) => void;
  /** The category filter above the list, several at once; none shows every category. */
  onFocusCategories: (keys: CategoryKey[]) => void;
  /** Shows the payments to check only. */
  onFocusCheck: () => void;
  /** Money in linked to the payment it pays back; null takes the link off. */
  onPayback: (row: Row, paymentId: string | null) => void;
  /** The payments come from more than one bank: each shows its bank's letter. */
  showBanks: boolean;
  /**
   * Where the list opens around: the payment a money in pays back or refunds (from the overview's tag), or the ones a
   * Colisée order links to.
   */
  openAt?: Spot | null;
  /** The list has opened around it: it is not for the next time the list opens. */
  onOpenedAt?: () => void;
}

/**
 * "See in context": every payment around a day, some marked (the filtered list's matches, or the payment a money in
 * pays back, which `marked` then names). It keeps what to go back to: the filter it came from (a new filter closes
 * it), how far that list was drawn and the day to bring into view (the context's, or the money in's); and how many
 * newer payments show above the day.
 */
interface InContext {
  date: string;
  matches: Set<string>;
  focus: Focus | null;
  back: number;
  newer: number;
  marked?: string;
  backTo?: string;
}

const PAGE = 60;

/**
 * The period's payments, by date, amount or store, with a search and a category filter. A payment's category is a
 * button: it asks whether the choice is for its store (every payment there, or from this one on) or for this payment
 * only. Ticking payments (shift-click for a run) gives one category or one label to all of them.
 */
export function Payments({
  rows,
  from,
  allRows,
  onAllTime,
  categories,
  focus,
  onClearFocus,
  onCategorize,
  onCreateCategory,
  onEditStore,
  onOpenStore,
  labelNames,
  onLabels,
  onFocusLabel,
  onFocusCategories,
  onFocusCheck,
  onPayback,
  showBanks,
  openAt,
  onOpenedAt,
}: Props) {
  const [moneyIn, setMoneyIn] = useState(loadPaymentsEverything);
  const [own, setOwn] = useState(loadPaymentsOwn);
  const [incoming, setIncoming] = useState(loadPaymentsIncoming);
  const [limit, setLimit] = useState(PAGE);
  const [sort, setSort] = useState<PaymentSort>(loadPaymentSort);
  const [query, setQuery] = useState('');
  // On a phone, the filters shown under the search: they stay so while the list is in context, for the way back.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // One bank's payments only; null shows every bank's.
  const [bank, setBank] = useState<string | null>(null);
  // Ticked payments, the last one ticked (for shift-click runs), and the label typed for them.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lastPicked, setLastPicked] = useState<string | null>(null);
  const [pickedLabel, setPickedLabel] = useState('');
  // The payments the category sheet is open for.
  const [sheet, setSheet] = useState<Row[] | null>(null);
  const tripLabels = useContext(TripLabels);
  // Categories picked on top of a label or a store (a trip's eating out): kept for that filter only, a new one drops
  // them. With no label or store, a category picked is the list's filter itself (focus).
  const [narrowed, setNarrowed] = useState<{focus: Focus; keys: CategoryKey[]} | null>(null);
  const narrows = focus?.type === 'label' || focus?.type === 'store' || focus?.type === 'money-in';
  const pickedCategories =
    focus?.type === 'category' ? focus.keys : narrows && narrowed?.focus === focus ? narrowed.keys : [];
  // Every payment around a spot (see Spot), its payments marked.
  const contextOf = ({date, ids, marked, backTo}: Spot, back: number): InContext => ({
    date,
    matches: new Set(ids),
    focus,
    back,
    newer: 8,
    marked,
    backTo,
  });
  const [context, setContext] = useState<InContext | null>(() => (openAt ? contextOf(openAt, PAGE) : null));
  const around = context && context.focus === focus ? context : null;
  // The day heading to bring into view once the list is drawn, on opening or closing the context.
  const jumpTo = useRef<string | null>(openAt?.date ?? null);
  useEffect(() => {
    if (openAt) onOpenedAt?.();
  }, [openAt, onOpenedAt]);
  // Only the payments to check; one fixed leaves the list.
  const toCheck = focus?.type === 'check';
  // Only what the period's money in adds up, then its sales apart: the switches have nothing to hide there.
  const onlyMoneyIn = focus?.type === 'money-in';
  const searching = searchTerms(query).length > 0;
  const filter = {focus, keys: pickedCategories, bank, query, moneyIn, own, incoming, sort};
  const {visible, hidden} = around
    ? {visible: listAround(allRows, around.matches, filter), hidden: null}
    : listPayments(rows, allRows, filter);
  const isSoldApart = (row: Row) => !around && isSoldUnder(row, focus);
  const filtered = !around && (searching || focus !== null || bank !== null);
  const currency = rows[0]?.currency ?? 'EUR';
  const totals = listTotals(visible);
  const paid = visible.filter(row => isCounted(row, focus, categories) && !isSoldApart(row)).length;
  // The money in that gave each payment back, refunds and paybacks, for their tags and the payment's sheet.
  const given = givenBack(allRows);
  // Moves between one's own accounts are in no total: their switch counts the period's.
  const moves = rows.filter(isOwnMove).length;
  // In context, the list starts a few newer payments above the day, so the day sits near the top.
  const anchor = around
    ? Math.max(
        0,
        visible.findIndex(row => row.date <= around.date),
      )
    : 0;
  const start = Math.max(0, anchor - (around?.newer ?? 0));
  const page = visible.slice(start, anchor + limit);
  // The next payments come in as the end of the list nears (a screen ahead), so a long period stays quick to draw.
  const moreRef = useRef<HTMLDivElement>(null);
  const hasMore = visible.length > anchor + limit;
  useEffect(() => {
    if (!jumpTo.current) return;
    document.getElementById(`payments-day-${jumpTo.current}`)?.scrollIntoView({block: 'center'});
    jumpTo.current = null;
  }, [context]);
  useEffect(() => {
    const end = moreRef.current;
    if (!end || !hasMore) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) setLimit(shown => shown + PAGE * 2);
      },
      {rootMargin: '800px 0px'},
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasMore, limit]);
  const selection = visible.filter(row => picked.has(row.id));
  const allPicked = visible.length > 0 && selection.length === visible.length;

  /** A new sort starts its own way; the same one again turns it around. */
  function sortBy(key: PaymentSort['key']) {
    const start = SORTS.find(item => item.key === key)!;
    const next = {key, descending: key === sort.key ? !sort.descending : start.descending};
    setSort(next);
    savePaymentSort(next);
  }

  /** Ticks or unticks a payment; with shift, the whole run from the last one ticked. */
  function pick(row: Row, run: boolean) {
    const next = new Set(picked);
    const on = !next.has(row.id);
    const from = lastPicked ? page.findIndex(item => item.id === lastPicked) : -1;
    const to = page.findIndex(item => item.id === row.id);
    if (run && from >= 0 && to >= 0) {
      for (const item of page.slice(Math.min(from, to), Math.max(from, to) + 1)) {
        if (on) next.add(item.id);
        else next.delete(item.id);
      }
    } else if (on) next.add(row.id);
    else next.delete(row.id);
    setPicked(next);
    setLastPicked(row.id);
  }

  /** Shows every payment around this day, with the filter's matches marked; going back brings the filter back. */
  function openContext(date: string) {
    jumpTo.current = date;
    setContext({date, matches: new Set(visible.map(row => row.id)), focus, back: limit, newer: 8});
    setLimit(PAGE);
  }

  /** Shows every payment around the one a money in pays back or refunds, that one marked. */
  function openPaid(credit: Row) {
    const spot = paidSpot(credit);
    if (!spot) return;
    const next = contextOf(spot, limit);
    jumpTo.current = next.date;
    setContext(next);
    setLimit(PAGE);
  }

  function closeContext() {
    if (!around) return;
    jumpTo.current = around.backTo ?? around.date;
    setLimit(around.back);
    setContext(null);
  }

  /** Another search or filter: the list starts again from its top. */
  function narrow(change: () => void) {
    change();
    setLimit(PAGE);
  }

  /** Turns on the switch some matches are under. */
  function switchOn(name: 'moneyIn' | 'own' | 'incoming') {
    const [set, save] = {
      moneyIn: [setMoneyIn, savePaymentsEverything],
      own: [setOwn, savePaymentsOwn],
      incoming: [setIncoming, savePaymentsIncoming],
    }[name];
    set(true);
    save(true);
  }

  /** After a change to all the ticked payments, they are unticked. */
  function untickAfter(changed: Row[]) {
    if (changed.length > 1) setPicked(new Set());
  }

  // A label's filter chip says # before it, a trip's does not (as on the payments' chips).
  const focusLabel =
    focus?.type === 'label'
      ? tripLabels.has(focus.key.toLowerCase())
        ? focus.key
        : `# ${focus.key}`
      : focus?.type === 'store'
        ? focus.name
        : onlyMoneyIn
          ? 'Money in'
          : null;
  // A pay from the end of the month before counts in this one: the list shows its real day.
  const earlyPay = onlyMoneyIn && !around && visible.some(row => row.date < from);
  const sortButtons = <SortButtons sort={sort} onSort={sortBy} />;
  const switches = (
    <ListSwitches
      moneyIn={moneyIn}
      own={own}
      incoming={incoming}
      moves={moves}
      onMoneyIn={setMoneyIn}
      onOwn={setOwn}
      onIncoming={setIncoming}
    />
  );

  return (
    <section className={`card payments${picked.size > 0 ? ' has-picks' : ''}`}>
      <header className="card-head">
        <h2 className="view-title">Payments</h2>
        {/* In context the list covers every period: no totals, no filter, no sort. */}
        {!around && <span className="view-total">{money(onlyMoneyIn ? totals.cameIn : totals.spent, currency)}</span>}
        {!around && (
          <span className="hint">
            {paymentCount(paid)}
            {earlyPay && ' · pay counts in the month it is for'}
            {moneyIn && totals.movedOut > 0 && ` · ${money(totals.movedOut, currency)} moved out`}
            {moneyIn && !onlyMoneyIn && totals.cameIn > 0 && ` · ${money(totals.cameIn, currency)} in`}
            {focus?.type === 'label' && ' · all time'}
          </span>
        )}
        {focusLabel && !around && (
          <button type="button" className="chip" aria-label={`Remove the filter ${focusLabel}`} onClick={onClearFocus}>
            {focus?.type === 'store' ? <Name>{focusLabel}</Name> : focusLabel} <span aria-hidden="true">✕</span>
          </button>
        )}
        {focus?.type === 'store' && !around && (
          <button type="button" className="link-button" onClick={() => onEditStore(focus.key)}>
            Rename or merge
          </button>
        )}
        {!around && sortButtons}
        {(!onlyMoneyIn || around) && switches}
      </header>
      {around && (
        <div className="payments-context">
          <span>
            Every payment around <strong>{dayLabel(around.date, true)}</strong>,{' '}
            {around.marked
              ? `the ${around.matches.size > 1 ? around.matches.size : 'one'} at ${around.marked} marked`
              : `the ones ${searching ? 'your search' : 'your filter'} found marked`}
          </span>
          <button type="button" className="button is-quiet" onClick={closeContext}>
            ← Back to the {around.marked ? 'list' : searching ? 'search' : 'filtered list'}
          </button>
        </div>
      )}
      {!around && (
        <PaymentFilters
          categories={categories}
          listed={visible.length}
          allPicked={allPicked}
          onPickAll={() => setPicked(allPicked ? new Set() : new Set(visible.map(row => row.id)))}
          query={query}
          onQuery={next => narrow(() => setQuery(next))}
          unsure={rows.filter(isUnsure).length}
          toCheck={toCheck}
          onToCheck={() => narrow(toCheck ? onClearFocus : onFocusCheck)}
          keys={pickedCategories}
          onCategories={keys =>
            // On a label or a store, the categories narrow it; otherwise they are the filter.
            narrow(() => (narrows && focus ? setNarrowed({focus, keys}) : onFocusCategories(keys)))
          }
          bank={bank}
          onBank={next => narrow(() => setBank(next))}
          showBanks={showBanks}
          counts={filterCounts(rows, filter, categories)}
          filtersOn={
            [
              sort.key !== 'date' || !sort.descending,
              pickedCategories.length > 0,
              bank !== null,
              !onlyMoneyIn && moneyIn,
              !onlyMoneyIn && own,
              !onlyMoneyIn && !incoming,
            ].filter(Boolean).length
          }
          open={filtersOpen}
          onOpen={() => setFiltersOpen(open => !open)}
          sortButtons={sortButtons}
          switches={!onlyMoneyIn && switches}
        />
      )}
      {hidden && (
        <MoreMatches
          hidden={hidden}
          onSwitch={switchOn}
          onAllCategories={() => (narrows ? setNarrowed(null) : onFocusCategories([]))}
          onAllTime={onAllTime}
        />
      )}
      {visible.length === 0 ? (
        <p className="empty">
          {toCheck ? 'Nothing left to check here.' : searching ? 'No payment matches.' : 'No payments here.'}
        </p>
      ) : (
        <>
          {around && start > 0 && (
            <button
              type="button"
              className="link-button payments-newer"
              onClick={() => setContext({...around, newer: around.newer + PAGE})}
            >
              Show newer payments
            </button>
          )}
          <PaymentTable
            visible={visible}
            page={page}
            rows={rows}
            picked={picked}
            marked={around?.matches ?? null}
            onlyMoneyIn={onlyMoneyIn}
            isApart={isSoldApart}
            categories={categories}
            byDay={around !== null || sort.key === 'date'}
            showBanks={showBanks}
            given={given}
            labelNames={labelNames}
            onLabels={onLabels}
            onFocusLabel={onFocusLabel}
            onCategorize={onCategorize}
            onOpenStore={onOpenStore}
            onSheet={row => setSheet([row])}
            onPick={pick}
            onContext={filtered ? openContext : undefined}
            onShowPaid={openPaid}
          />
        </>
      )}
      {hasMore && <div ref={moreRef} className="payments-more" aria-hidden="true" />}
      {selection.length > 0 && (
        <SelectionBar
          selection={selection}
          currency={currency}
          label={pickedLabel}
          onLabel={setPickedLabel}
          labelNames={labelNames}
          onLabels={onLabels}
          onSheet={() => setSheet(selection)}
          onIgnore={ignored => onCategorize(selection, ignored ? 'ignored' : null, 'payment')}
          onPayback={(credit, paymentId) => {
            onPayback(credit, paymentId);
            setPicked(new Set());
          }}
          onUntick={() => setPicked(new Set())}
        />
      )}
      {sheet && (
        <PaymentSheet
          sheet={sheet}
          rows={rows}
          allRows={allRows}
          currency={currency}
          categories={categories}
          given={given}
          labelNames={labelNames}
          onLabels={onLabels}
          onFocusLabel={onFocusLabel}
          onCategorize={(changed, category, scope) => {
            onCategorize(changed, category, scope);
            untickAfter(changed);
          }}
          onCreateCategory={(changed, label, icon, scope) => {
            onCreateCategory(changed, label, icon, scope);
            untickAfter(changed);
          }}
          onPayback={onPayback}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  );
}
