import {type CSSProperties, useContext, useEffect, useRef, useState} from 'react';
import {bankName} from '../banks';
import {type Categories, colourStyle} from '../categories';
import {money} from '../format';
import {suggestLabels, tidyLabel, withLabel} from '../labels';
import {dayLabel, recentDayLabel} from '../periods';
import {
  bankOf,
  givenBack,
  givenTitle,
  isListed,
  isOwnMove,
  isIncoming,
  isSale,
  isUnsure,
  type Row,
  matchesSearch,
  momentOf,
  partlyGivenBack,
  ringShare,
  searchTerms,
  seenTimeOf,
  topCategories,
  totalsByDay,
} from '../rows';
import {CategoryIcon} from './CategoryIcon';
import {PaymentTime} from './PaymentTime';
import {useFromOrder} from '../orders';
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
import type {CategoryKey, Labels} from '../types';
import {BankBadge} from './BankBadge';
import type {Focus} from './Breakdown';
import {CategoryFilter} from './CategoryFilter';
import {CategorySheet, MOST_USED, type Scope} from './CategorySheet';
import {LabelSuggestions} from './LabelSuggestions';
import {PaymentOrder} from './PaymentOrder';
import {paidSpot, type Spot} from '../spot';
import {SuggestedCategory} from './OrderSuggestion';
import {PaymentDetail} from './PaymentDetail';
import {ListSwitches} from './ListSwitches';
import {Name} from './Name';
import {PaymentLabels} from './PaymentLabels';
import {PaidBackBy, PaybackPicker} from './PaybackPicker';
import {RefundTags} from './RefundTags';
import {Ring} from './Ring';
import {WebSearch} from './WebSearch';
import {paymentCount} from '../text';
import {FreshPayments} from '../freshPayments';
import {TripLabels} from '../tripLabels';
import {onPhone, opensCategory} from '../device';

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

/** The sort buttons, with the way each one starts: newest, biggest, A to Z. */
const SORTS: {key: PaymentSort['key']; label: string; descending: boolean}[] = [
  {key: 'date', label: 'Date', descending: true},
  {key: 'amount', label: 'Amount', descending: true},
  {key: 'store', label: 'Store', descending: false},
];

/** How the list in context reads, whatever the sort: by day, newest first. */
const NEWEST: PaymentSort = {key: 'date', descending: true};

function compare(first: Row, second: Row, {key, descending}: PaymentSort) {
  // The day, then where it sits in the day (see momentOf).
  const firstMoment = momentOf(first);
  const secondMoment = momentOf(second);
  const byDate = firstMoment < secondMoment ? -1 : firstMoment > secondMoment ? 1 : 0;
  const order =
    key === 'amount'
      ? Math.abs(first.amount) - Math.abs(second.amount)
      : key === 'store'
        ? first.store.localeCompare(second.store, 'en', {sensitivity: 'base'})
        : byDate;
  // Ties (same store, same amount) stay newest first.
  return (descending ? -order : order) || -byDate;
}

/**
 * The period's payments, by date, amount or store, with a search and a category filter. A payment's category is a
 * button: it asks whether the choice is for its store (every payment there, or from this one on) or for this payment
 * only. Ticking
 * payments (shift-click for a run) gives one category or one label to all of them.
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
  // On a phone, the filters shown under the search (see filtersOn).
  const [filtersOpen, setFiltersOpen] = useState(false);
  // One bank's payments only; null shows every bank's.
  const [bank, setBank] = useState<string | null>(null);
  // Ticked payments, the last one ticked (for shift-click runs), and the label typed for them.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lastPicked, setLastPicked] = useState<string | null>(null);
  const [pickedLabel, setPickedLabel] = useState('');
  // The payments the category sheet is open for.
  const [sheet, setSheet] = useState<Row[] | null>(null);
  const fromOrder = useFromOrder(sheet?.length === 1 ? sheet[0] : undefined);
  const tripLabels = useContext(TripLabels);
  const fresh = useContext(FreshPayments);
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
  // Only what the period's money in adds up, then its sales apart: the rows are those, and the switches have nothing
  // to hide.
  const onlyMoneyIn = focus?.type === 'money-in';
  const unsure = rows.filter(isUnsure).length;

  // "lidl or aldi" finds either (see searchTerms).
  const terms = searchTerms(query);
  const searching = terms.length > 0;
  const matches = (row: Row) => matchesSearch(row, terms);
  // The label or store picked, alone: what the category filter counts in.
  const inLabelOrStore = (row: Row) => {
    if (focus?.type === 'label' && !row.labels.some(label => label.toLowerCase() === focus.key.toLowerCase())) {
      return false;
    }
    return focus?.type !== 'store' || row.storeKey === focus.key;
  };
  const inFocus = (row: Row) => {
    if (bank && bankOf(row) !== bank) return false;
    if (toCheck && !isUnsure(row)) return false;
    if (pickedCategories.length && !pickedCategories.includes(row.category)) return false;
    if (focus?.type === 'label' && !row.labels.some(label => label.toLowerCase() === focus.key.toLowerCase())) {
      return false;
    }
    return focus?.type !== 'store' || row.storeKey === focus.key;
  };
  // A category picked in the filter shows its payments, even the ones that are not spending. With Money in off, a
  // payment that brought money in is left out wherever it is (but in the payments to check).
  const signShown = (row: Row) => incoming || row.amount <= 0;
  const listedHere = (row: Row) => isListed(row, {moneyIn, own}) || pickedCategories.length > 0;
  const switchedOn = (row: Row) => toCheck || onlyMoneyIn || (listedHere(row) && signShown(row));
  // Under the money in, the sales put in a category have a part of their own: they are not in its total.
  const isSoldApart = (row: Row) => onlyMoneyIn && !around && isSale(row);
  // In context, every period and every category, newest first; the switches still apply, but never to the matches.
  const visible = around
    ? allRows
        .filter(row => (isListed(row, {moneyIn, own}) && signShown(row)) || around.matches.has(row.id))
        .sort((first, second) => compare(first, second, NEWEST))
    : rows
        .filter(row => inFocus(row) && switchedOn(row) && matches(row))
        .sort(
          (first, second) => Number(isSoldApart(first)) - Number(isSoldApart(second)) || compare(first, second, sort),
        );
  const soldApart = visible.filter(isSoldApart);
  const filtered = !around && (searching || focus !== null || bank !== null);
  // A search also counts the matches the switches, the category filter and the period leave out.
  const found = searching && !around ? rows.filter(matches) : [];
  const hiddenBySwitch = found.filter(row => inFocus(row) && !switchedOn(row));
  const hidden = {
    moneyIn: hiddenBySwitch.filter(row => !listedHere(row) && !isOwnMove(row)).length,
    own: hiddenBySwitch.filter(row => !listedHere(row) && isOwnMove(row)).length,
    incoming: hiddenBySwitch.filter(listedHere).length,
    category: pickedCategories.length
      ? found.filter(
          row =>
            !pickedCategories.includes(row.category) &&
            inLabelOrStore(row) &&
            (onlyMoneyIn || (isListed(row, {moneyIn, own}) && signShown(row))),
        ).length
      : 0,
    period: 0,
  };
  // Money in is another list in each period: a search in it stays in this one.
  if (searching && !around && !onlyMoneyIn) {
    const here = new Set(rows.map(row => row.id));
    hidden.period = allRows.filter(
      row => !here.has(row.id) && inFocus(row) && isListed(row, {moneyIn, own}) && signShown(row) && matches(row),
    ).length;
  }
  // By date, the list reads like a bank statement: a heading per day, with what went out that day.
  const byDay = around !== null || sort.key === 'date';
  // The totals of what is listed: they follow the filters and the search.
  const currency = rows[0]?.currency ?? 'EUR';
  const spent = visible.reduce((sum, row) => sum + row.spend, 0);
  // A payment counts when it cost something (a refund, or one refunded in full, does not); in a category that is not
  // spending (transfers, money in), every one counts. The header and the category filter count the same way.
  const counted = (row: Row) =>
    onlyMoneyIn || categories.byKey[row.category]?.spending === false ? true : row.spend > 0;
  const paid = visible.filter(row => counted(row) && !isSoldApart(row)).length;
  const movedOut = visible.reduce(
    (sum, row) => sum + (!row.counts && !row.leftOut && row.amount < 0 ? -row.amount : 0),
    0,
  );
  const cameIn = visible.reduce(
    (sum, row) => sum + (!row.counts && !row.leftOut && row.amount > 0 ? row.amount : 0),
    0,
  );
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
  // The payments the last fetch brought in, in the table's order: each fades in a little after the one above.
  const freshOrder = new Map(page.filter(row => fresh.has(row.id)).map((row, index) => [row.id, index]));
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
  // A time column only when some payments listed have a time (statements and Revolut give one, see revolutMoment):
  // over the whole list, not only the rows drawn, so it never appears while the list scrolls.
  const withTimes = visible.some(row => row.time || seenTimeOf(row));
  // Dates carry their year when the list covers more than one (all time, a label, the context of a day): the period's
  // years, not only the ones a search or a filter leaves, so one match over all time still says its year. A week, a
  // month or a year has its year in the period picker already.
  const withYears = new Set([...rows, ...visible].map(row => row.date.slice(0, 4))).size > 1;
  const dayTotals = totalsByDay(visible);
  // A day of the sales apart is another one than the same day of the money in.
  const dayOf = (row: Row) => (isSoldApart(row) ? `sold-${row.date}` : row.date);
  const dayCounts = new Map<string, number>();
  // What each day spent by category, for the strip of colours beside its heading.
  const dayParts = new Map<string, Map<CategoryKey, number>>();
  for (const row of visible) {
    dayCounts.set(dayOf(row), (dayCounts.get(dayOf(row)) ?? 0) + 1);
    if (row.spend > 0) {
      const parts = dayParts.get(row.date) ?? new Map<CategoryKey, number>();
      parts.set(row.category, (parts.get(row.category) ?? 0) + row.spend);
      dayParts.set(row.date, parts);
    }
  }
  // Every category with payments, with their number: picking one shows them all.
  // The filters' counts: each category's within the bank and the label or store picked, each bank's in the whole
  // period.
  const categoryCounts = new Map<CategoryKey, number>();
  const bankCounts = new Map<string, number>();
  for (const row of rows) {
    bankCounts.set(bankOf(row), (bankCounts.get(bankOf(row)) ?? 0) + (counted(row) ? 1 : 0));
    if ((bank && bankOf(row) !== bank) || !inLabelOrStore(row)) continue;
    categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + (counted(row) ? 1 : 0));
  }
  const selection = visible.filter(row => picked.has(row.id));
  const allIgnored = selection.length > 0 && selection.every(row => row.category === 'ignored');
  const allPicked = visible.length > 0 && selection.length === visible.length;
  // One money in and one payment with something left to pay back ticked: the money in can pay it back in one tap (as
  // the money in's sheet links it, see PaybackPicker).
  const credit = selection.length === 2 ? selection.find(row => row.amount > 0) : undefined;
  const repaid =
    credit && !credit.refundOf?.byHand
      ? selection.find(row => row.amount < 0 && row.counts && -row.amount - row.refunded >= 0.005)
      : undefined;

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

  function labelPicked() {
    const label = tidyLabel(pickedLabel);
    if (!label || selection.length === 0) return;
    onLabels(Object.fromEntries(selection.map(row => [row.id, withLabel(row.labels, label)])));
    setPickedLabel('');
  }

  // The category sheet: where the choice applies, and what it shows.
  const sheetStores = sheet ? [...new Set(sheet.map(row => row.store))] : [];
  // A whole store is asked first when it changes other payments than these: a slip there moves years of them. The ones
  // with a category of their own keep it.
  function askWholeStore(label: string | null) {
    if (!sheet) return null;
    const ids = new Set(sheet.map(row => row.id));
    const keys = new Set(sheet.map(row => row.storeKey));
    const others = allRows.filter(row => keys.has(row.storeKey) && !ids.has(row.id) && !row.ownCategory).length;
    if (others === 0) return null;
    const stores = sheetStores.length === 1 ? `all of ${sheetStores[0]}` : `these ${sheetStores.length} stores`;
    const where = label ? `in ${label}` : `back to the automatic category`;
    return `Put ${stores} ${where}? It changes ${others} other ${others === 1 ? 'payment' : 'payments'} too, and the next ones.`;
  }
  const scopes: Scope[] = !sheet
    ? []
    : sheet.length === 1
      ? [
          {
            key: 'store',
            label: 'Whole store',
            hint: (
              <>
                Every payment at <Name>{sheet[0].store}</Name>, past and future
              </>
            ),
            ask: askWholeStore,
          },
          {
            key: 'from',
            label: 'From here on',
            hint: (
              <>
                This payment and the later ones at <Name>{sheet[0].store}</Name>: the earlier ones keep their category
              </>
            ),
            once: true,
          },
          {
            key: 'payment',
            label: 'This payment',
            hint: (
              <>
                This payment only: the others at <Name>{sheet[0].store}</Name> keep theirs
              </>
            ),
          },
        ]
      : [
          {key: 'payment', label: `Only these ${sheet.length}`, hint: `These ${sheet.length} payments only`},
          {
            key: 'store',
            label: sheetStores.length === 1 ? 'Whole store' : 'Their stores',
            hint:
              sheetStores.length === 1
                ? `Every payment at ${sheetStores[0]}, past and future`
                : `Every payment at these ${sheetStores.length} stores, past and future`,
            ask: askWholeStore,
          },
        ];
  const sheetCategories = sheet ? new Set(sheet.map(row => row.category)) : new Set<CategoryKey>();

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

  const sortButtons = (
    <div className="segmented is-small" role="group" aria-label="Sort payments by">
      {SORTS.map(item => {
        const active = sort.key === item.key;
        const way = item.key === 'store' ? (sort.descending ? 'Z to A' : 'A to Z') : sort.descending ? 'down' : 'up';
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            aria-label={active ? `${item.label}, ${way}` : item.label}
            onClick={() => sortBy(item.key)}
          >
            {item.label}
            {active && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
          </button>
        );
      })}
    </div>
  );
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
  // How many of a phone's folded filters are not the usual ones: its Filters button counts them.
  const filtersOn = [
    sort.key !== 'date' || !sort.descending,
    pickedCategories.length > 0,
    bank !== null,
    !onlyMoneyIn && moneyIn,
    !onlyMoneyIn && own,
    !onlyMoneyIn && !incoming,
  ].filter(Boolean).length;

  return (
    <section className={`card payments${picked.size > 0 ? ' has-picks' : ''}`}>
      <header className="card-head">
        <h2 className="view-title">Payments</h2>
        {/* In context the list covers every period: no totals, no filter, no sort. */}
        {!around && <span className="view-total">{money(onlyMoneyIn ? cameIn : spent, currency)}</span>}
        {!around && (
          <span className="hint">
            {paymentCount(paid)}
            {earlyPay && ' · pay counts in the month it is for'}
            {moneyIn && movedOut > 0 && ` · ${money(movedOut, currency)} moved out`}
            {moneyIn && !onlyMoneyIn && cameIn > 0 && ` · ${money(cameIn, currency)} in`}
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
        <div className="payments-filters">
          <label className="pick-all" title={allPicked ? 'Untick all' : `Tick all ${visible.length}`}>
            <input
              type="checkbox"
              aria-label={allPicked ? 'Untick all payments' : `Tick all ${visible.length} payments`}
              checked={allPicked}
              onChange={() => setPicked(allPicked ? new Set() : new Set(visible.map(row => row.id)))}
            />
          </label>
          <input
            className="text-input"
            type="search"
            aria-label="Search payments: a store, the bank's text, a label or an amount"
            placeholder="Store, label, amount"
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setLimit(PAGE);
            }}
          />
          {(unsure > 0 || toCheck) && (
            <button
              type="button"
              className={`chip to-check${toCheck ? ' is-on' : ''}`}
              aria-pressed={toCheck}
              title="The payments whose category Tillroll guessed with little to go on"
              onClick={() => {
                if (toCheck) onClearFocus();
                else onFocusCheck();
                setLimit(PAGE);
              }}
            >
              {unsure} to check
              {toCheck && <span aria-hidden="true">✕</span>}
            </button>
          )}
          {/* A phone's Filters button shows the sort, the switches, the category and the bank under the search. */}
          <button
            type="button"
            className="chip payments-filters-toggle"
            aria-expanded={filtersOpen}
            aria-controls="payments-selects"
            onClick={() => setFiltersOpen(open => !open)}
          >
            Filters
            {filtersOn > 0 && <span className="chip-count">{filtersOn}</span>}
          </button>
          <div id="payments-selects" className={`payments-selects${filtersOpen ? ' is-open' : ''}`}>
            {/* A computer has these two in the card's head. */}
            {sortButtons}
            {!onlyMoneyIn && switches}
            <CategoryFilter
              categories={categories}
              counts={categoryCounts}
              picked={pickedCategories}
              onChange={keys => {
                // On a label or a store, the categories narrow it; otherwise they are the filter.
                if (narrows && focus) setNarrowed({focus, keys});
                else onFocusCategories(keys);
                setLimit(PAGE);
              }}
            />
            {(showBanks || bank) && (
              <select
                className="select"
                aria-label="Bank"
                value={bank ?? ''}
                onChange={event => {
                  setBank(event.target.value || null);
                  setLimit(PAGE);
                }}
              >
                <option value="">All banks</option>
                {/* The bank picked stays listed in a period without its payments. */}
                {[...new Set([...bankCounts.keys(), ...(bank ? [bank] : [])])].sort().map(name => (
                  <option key={name} value={name}>
                    {bankName(name)} ({bankCounts.get(name) ?? 0})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}
      {(hidden.moneyIn > 0 || hidden.own > 0 || hidden.incoming > 0 || hidden.category > 0 || hidden.period > 0) && (
        <p className="search-hidden">
          More matches:{' '}
          {[
            hidden.moneyIn > 0 && (
              <button
                key="money-in"
                type="button"
                className="link-button"
                onClick={() => {
                  setMoneyIn(true);
                  savePaymentsEverything(true);
                }}
              >
                {hidden.moneyIn} under <CategoryIcon icon="💶" /> Not spending
              </button>
            ),
            hidden.own > 0 && (
              <button
                key="own"
                type="button"
                className="link-button"
                onClick={() => {
                  setOwn(true);
                  savePaymentsOwn(true);
                }}
              >
                {hidden.own} under <CategoryIcon icon="🔁" /> My accounts
              </button>
            ),
            hidden.incoming > 0 && (
              <button
                key="incoming"
                type="button"
                className="link-button"
                onClick={() => {
                  setIncoming(true);
                  savePaymentsIncoming(true);
                }}
              >
                {hidden.incoming} under <CategoryIcon icon="📥" /> Money in
              </button>
            ),
            hidden.category > 0 && (
              <button
                key="category"
                type="button"
                className="link-button"
                onClick={() => (narrows ? setNarrowed(null) : onFocusCategories([]))}
              >
                {hidden.category} in other categories
              </button>
            ),
            hidden.period > 0 && (
              <button key="period" type="button" className="link-button" onClick={onAllTime}>
                {hidden.period} in other periods
              </button>
            ),
          ]
            .filter(Boolean)
            .flatMap((item, index) => (index === 0 ? [item] : [' · ', item]))}
        </p>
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
          <table>
            {/* Fixed column widths, so the payments coming in as the list scrolls never move the columns. */}
            <colgroup>
              <col className="col-pick" />
              {(!byDay || withTimes) && (
                <col
                  className={`col-day${!byDay && withYears ? ' with-year' : ''}${!byDay && withTimes ? ' with-time' : ''}`}
                />
              )}
              <col />
              <col className="col-category" />
              <col className="col-amount" />
            </colgroup>
            <thead className="visually-hidden">
              <tr>
                <th>Pick</th>
                {(!byDay || withTimes) && <th>{byDay ? 'Time' : 'Day'}</th>}
                <th>Store</th>
                <th>Category</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {page.map((row, index) => {
                const category = categories.byKey[row.category];
                // A day with one payment already shows its amount on the row.
                // The money in list's own days have none: they are in no day's spending.
                const hasDayTotal =
                  (dayCounts.get(dayOf(row)) ?? 0) > 1 && (!onlyMoneyIn || around !== null || row.counts);
                const dayTotal = hasDayTotal ? dayTotals.get(row.date) : undefined;
                const before = page[index - 1];
                return [
                  isSoldApart(row) && !(before && isSoldApart(before)) && (
                    <tr key="sold" className="day-row part-row">
                      <th colSpan={!byDay || withTimes ? 4 : 3} scope="rowgroup">
                        Sales <span className="hint">taken off their categories, not in the total above</span>
                      </th>
                      <td className="payment-amount is-in">
                        {money(
                          soldApart.reduce((sum, sale) => sum + sale.amount, 0),
                          currency,
                          true,
                        )}
                      </td>
                    </tr>
                  ),
                  byDay && !(before && dayOf(before) === dayOf(row)) && (
                    <tr
                      key={`day-${dayOf(row)}`}
                      // A day in both parts is found at its first heading.
                      id={isSoldApart(row) && dayCounts.has(row.date) ? undefined : `payments-day-${row.date}`}
                      className="day-row"
                    >
                      <th colSpan={withTimes ? 4 : 3} scope="rowgroup">
                        {recentDayLabel(row.date, withYears)}
                        {dayParts.get(row.date) && (
                          <span className="day-strip" aria-hidden="true">
                            {[...(dayParts.get(row.date) ?? [])]
                              .sort((first, second) => second[1] - first[1])
                              .map(([key, value]) => (
                                <span key={key} style={{...colourStyle(categories.colours[key]), flexGrow: value}} />
                              ))}
                          </span>
                        )}
                        {filtered && (
                          <button
                            type="button"
                            className="link-button day-context"
                            aria-label={`See every payment around ${dayLabel(row.date, true)}`}
                            onClick={() => openContext(row.date)}
                          >
                            See in context
                          </button>
                        )}
                      </th>
                      <td className={`payment-amount${(dayTotal ?? 0) > 0 ? ' is-in' : ''}`}>
                        {dayTotal ? money(dayTotal, row.currency, true) : ''}
                      </td>
                    </tr>
                  ),
                  <tr
                    key={row.id}
                    className={`${(row.counts && row.spend !== 0) || isIncoming(row) ? '' : 'is-muted'}${picked.has(row.id) ? ' is-picked' : ''}${around?.matches.has(row.id) ? ' is-match' : ''}${row.pending ? ' is-pending' : ''}${freshOrder.has(row.id) ? ' is-new' : ''}${partlyGivenBack(row) ? ' has-net' : ''}`}
                    style={freshOrder.has(row.id) ? ({'--order': freshOrder.get(row.id)} as CSSProperties) : undefined}
                    onClick={event => {
                      if (opensCategory(event)) setSheet([row]);
                    }}
                  >
                    <td className="payment-pick">
                      <input
                        type="checkbox"
                        aria-label={`Tick ${row.store}, ${dayLabel(row.date)}`}
                        checked={picked.has(row.id)}
                        readOnly
                        onClick={event => pick(row, event.shiftKey)}
                      />
                    </td>
                    {!byDay && (
                      <td className={`payment-day${withYears ? ' with-year' : ''}`}>
                        {/* Sorted by amount or store, there are no day headings: the date opens the context. */}
                        {filtered ? (
                          <button
                            type="button"
                            className="payment-day-link"
                            title="See every payment around this day"
                            onClick={() => openContext(row.date)}
                          >
                            {dayLabel(row.date, withYears)}
                          </button>
                        ) : (
                          dayLabel(row.date, withYears)
                        )}
                        {(row.time || seenTimeOf(row)) && (
                          <span className="payment-time">
                            {' '}
                            <PaymentTime row={row} />
                          </span>
                        )}
                      </td>
                    )}
                    {byDay && withTimes && (
                      <td className="payment-day">
                        <PaymentTime row={row} />
                      </td>
                    )}
                    <td className="payment-store">
                      {showBanks && <BankBadge bank={row.bank} />}
                      <button
                        type="button"
                        className="payment-store-name"
                        title={`${row.description}\nRename ${row.store} or change its category`}
                        // On a phone a tap anywhere on a payment opens its sheet, its name too: the sheet holds all.
                        onClick={() =>
                          onPhone() ? setSheet([row]) : onOpenStore({key: row.storeKey, name: row.store})
                        }
                      >
                        <Name>{row.store}</Name>
                      </button>
                      <WebSearch name={row.store} />
                      {/* The tags and labels: after the name, or on a phone's second line, after the category. */}
                      <span className="payment-extras">
                        <PaymentOrder row={row} />
                        <SuggestedCategory
                          row={row}
                          categories={categories}
                          onPick={category => onCategorize([row], category, 'payment')}
                        />
                        {row.pending && <span className="tag is-pending">pending</span>}
                        {row.viaPayPal && (
                          <span
                            className="tag"
                            title="It paid a PayPal purchase, which counts at its shop: a move between your accounts"
                          >
                            via PayPal
                          </span>
                        )}
                        {isUnsure(row) && <span className="tag is-check">to check</span>}
                        <RefundTags
                          row={row}
                          givenBack={given}
                          onOpen={() => setSheet([row])}
                          onShowPaid={() => openPaid(row)}
                        />
                        <PaymentLabels row={row} names={labelNames} onLabels={onLabels} onFocusLabel={onFocusLabel} />
                      </span>
                    </td>
                    <td className="payment-category">
                      <button
                        type="button"
                        className={`category-button${row.basis === 'picked' ? '' : ' is-auto'}${
                          isUnsure(row) ? ' is-unsure' : ''
                        }`}
                        aria-label={`Category of this payment at ${row.store}: ${category?.label}${
                          row.basis === 'picked' ? '' : isUnsure(row) ? ' (a guess, to check)' : ' (automatic)'
                        }. Change it`}
                        style={colourStyle(categories.colours[row.category])}
                        onClick={() => setSheet([row])}
                      >
                        <Ring icon={category?.icon} share={ringShare(row.amount)} className="category-button-icon" />
                        <span className="category-button-label">{category?.label}</span>
                        {row.ownCategory && (
                          <span className="own-mark" title="Picked for this payment only">
                            •
                          </span>
                        )}
                        {/* On a phone a pending payment says so here, under its store, instead of a tag. */}
                        {row.pending && <span className="category-button-pending"> · pending</span>}
                      </button>
                    </td>
                    <td className={`payment-amount${row.amount > 0 ? ' is-in' : ''}`}>
                      {money(row.amount, row.currency, true)}
                      {partlyGivenBack(row) && (
                        <span className="payment-net">{money(row.spend, row.currency, true)} net</span>
                      )}
                    </td>
                  </tr>,
                ];
              })}
            </tbody>
          </table>
        </>
      )}
      {hasMore && <div ref={moreRef} className="payments-more" aria-hidden="true" />}
      {selection.length > 0 && (
        <div className="selection-bar" role="region" aria-label="Ticked payments">
          <strong>{selection.length} ticked</strong>
          <span className="muted">
            {money(
              selection.reduce((sum, row) => sum + row.spend, 0),
              currency,
              true,
            )}
          </span>
          {credit && repaid && (
            <button
              type="button"
              className="button"
              title={`${credit.store}, ${money(credit.amount, credit.currency, true)}, pays back ${repaid.store}`}
              onClick={() => {
                onPayback(credit, repaid.id);
                setPicked(new Set());
              }}
            >
              Link as payback
            </button>
          )}
          <button type="button" className="button" onClick={() => setSheet(selection)}>
            Set category
          </button>
          <button
            type="button"
            className="button is-quiet"
            title={allIgnored ? 'Back to their usual category' : 'Leave them out of every total'}
            onClick={() => onCategorize(selection, allIgnored ? null : 'ignored', 'payment')}
          >
            {allIgnored ? 'Count again' : 'Ignore'}
          </button>
          <form
            className="selection-label"
            onSubmit={event => {
              event.preventDefault();
              labelPicked();
            }}
          >
            <input
              className="text-input"
              aria-label="Label for the ticked payments"
              placeholder="Label them"
              value={pickedLabel}
              maxLength={40}
              onChange={event => setPickedLabel(event.target.value)}
            />
            <button type="submit" className="button" disabled={!tidyLabel(pickedLabel)}>
              Add label
            </button>
            {pickedLabel.trim() && (
              <LabelSuggestions
                labels={suggestLabels(labelNames, pickedLabel)}
                onPick={label => {
                  onLabels(Object.fromEntries(selection.map(row => [row.id, withLabel(row.labels, label)])));
                  setPickedLabel('');
                }}
              />
            )}
          </form>
          <button type="button" className="link-button" onClick={() => setPicked(new Set())}>
            Untick all
          </button>
        </div>
      )}
      {sheet && (
        <CategorySheet
          title={sheet.length === 1 ? <Name>{sheet[0].store}</Name> : `${sheet.length} payments`}
          detail={
            sheet.length === 1 ? (
              <PaymentDetail row={sheet[0]} />
            ) : (
              `${sheetStores.length === 1 ? sheetStores[0] : `${sheetStores.length} stores`} · ${money(
                sheet.reduce((sum, row) => sum + row.spend, 0),
                currency,
                true,
              )}`
            )
          }
          scopes={scopes}
          categories={categories}
          current={sheetCategories.size === 1 ? [...sheetCategories][0] : null}
          guess={sheet.every(row => row.basis !== 'picked')}
          frequent={topCategories(rows, MOST_USED + 1)}
          fromOrder={fromOrder}
          payback={
            sheet.length !== 1 ? null : sheet[0].amount > 0 ? (
              <PaybackPicker
                row={rows.find(row => row.id === sheet[0].id) ?? sheet[0]}
                rows={allRows}
                onLink={paymentId => {
                  onPayback(sheet[0], paymentId);
                  setSheet(null);
                }}
              />
            ) : (
              given.has(sheet[0].id) && (
                <PaidBackBy
                  credits={given.get(sheet[0].id) ?? []}
                  onUnlink={credit => {
                    onPayback(credit, null);
                    setSheet(null);
                  }}
                />
              )
            )
          }
          paybackTitle={sheet.length === 1 && sheet[0].amount < 0 ? givenTitle(given.get(sheet[0].id)) : undefined}
          labels={
            sheet.length === 1 && (
              <PaymentLabels
                // The payment as it is now: labels added in the sheet show at once.
                row={rows.find(row => row.id === sheet[0].id) ?? sheet[0]}
                names={labelNames}
                onLabels={onLabels}
                onFocusLabel={label => {
                  setSheet(null);
                  onFocusLabel(label);
                }}
              />
            )
          }
          onPick={(category, scope) => {
            onCategorize(sheet, category, scope);
            if (sheet.length > 1) setPicked(new Set());
          }}
          onCreate={(label, icon, scope) => {
            onCreateCategory(sheet, label, icon, scope);
            if (sheet.length > 1) setPicked(new Set());
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  );
}
