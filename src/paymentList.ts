import type {Categories} from './categories';
import type {Focus} from './components/Breakdown';
import {bankOf, isListed, isOwnMove, isSale, isUnsure, matchesSearch, searchTerms} from './rowPicks';
import {momentOf} from './moments';
import type {Row} from './rows';
import type {PaymentSort} from './storage';
import type {CategoryKey} from './types';

/** The sort buttons, with the way each one starts: newest, biggest, A to Z. */
export const SORTS: {key: PaymentSort['key']; label: string; descending: boolean}[] = [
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

/** What the payment list is narrowed to and sorted by. */
export interface ListFilter {
  focus: Focus | null;
  /** The categories picked, one at least to count; with none, every category shows. */
  keys: CategoryKey[];
  /** One bank's payments only; null shows every bank's. */
  bank: string | null;
  query: string;
  /** The switches: what is not spending, the moves between one's own accounts, the payments that brought money in. */
  moneyIn: boolean;
  own: boolean;
  incoming: boolean;
  sort: PaymentSort;
}

/** How many payments a search also matches, that each switch, the category filter and the period leave out. */
export interface HiddenMatches {
  moneyIn: number;
  own: number;
  incoming: number;
  category: number;
  period: number;
}

/** The label or store picked, alone: what the category filter counts in. */
function inLabelOrStore(row: Row, focus: Focus | null) {
  if (focus?.type === 'label' && !row.labels.some(label => label.toLowerCase() === focus.key.toLowerCase())) {
    return false;
  }
  return focus?.type !== 'store' || row.storeKey === focus.key;
}

/** Under the money in, the sales put in a category have a part of their own: they are not in its total. */
export function isSoldApart(row: Row, focus: Focus | null) {
  return focus?.type === 'money-in' && isSale(row);
}

/**
 * The payments listed, in their order, and the matches of a search left out. Money in is a list of its own: its rows
 * are only what the period's money in adds up, then its sales apart, so the switches have nothing to hide there.
 */
export function listPayments(rows: Row[], allRows: Row[], filter: ListFilter): {visible: Row[]; hidden: HiddenMatches} {
  const {focus, keys, bank, moneyIn, own, incoming, sort} = filter;
  const toCheck = focus?.type === 'check';
  const onlyMoneyIn = focus?.type === 'money-in';
  // "lidl or aldi" finds either (see searchTerms).
  const terms = searchTerms(filter.query);
  const searching = terms.length > 0;
  const matches = (row: Row) => matchesSearch(row, terms);
  const inFocus = (row: Row) => {
    if (bank && bankOf(row) !== bank) return false;
    if (toCheck && !isUnsure(row)) return false;
    if (keys.length && !keys.includes(row.category)) return false;
    return inLabelOrStore(row, focus);
  };
  // A category picked in the filter shows its payments, even the ones that are not spending. With Money in off, a
  // payment that brought money in is left out wherever it is (but in the payments to check).
  const signShown = (row: Row) => incoming || row.amount <= 0;
  const listedHere = (row: Row) => isListed(row, {moneyIn, own}) || keys.length > 0;
  const switchedOn = (row: Row) => toCheck || onlyMoneyIn || (listedHere(row) && signShown(row));

  const visible = rows
    .filter(row => inFocus(row) && switchedOn(row) && matches(row))
    .sort(
      (first, second) =>
        Number(isSoldApart(first, focus)) - Number(isSoldApart(second, focus)) || compare(first, second, sort),
    );

  const found = searching ? rows.filter(matches) : [];
  const hiddenBySwitch = found.filter(row => inFocus(row) && !switchedOn(row));
  const hidden = {
    moneyIn: hiddenBySwitch.filter(row => !listedHere(row) && !isOwnMove(row)).length,
    own: hiddenBySwitch.filter(row => !listedHere(row) && isOwnMove(row)).length,
    incoming: hiddenBySwitch.filter(listedHere).length,
    category: keys.length
      ? found.filter(
          row =>
            !keys.includes(row.category) &&
            inLabelOrStore(row, focus) &&
            (onlyMoneyIn || (isListed(row, {moneyIn, own}) && signShown(row))),
        ).length
      : 0,
    period: 0,
  };
  // Money in is another list in each period: a search in it stays in this one.
  if (searching && !onlyMoneyIn) {
    const here = new Set(rows.map(row => row.id));
    hidden.period = allRows.filter(
      row => !here.has(row.id) && inFocus(row) && isListed(row, {moneyIn, own}) && signShown(row) && matches(row),
    ).length;
  }
  return {visible, hidden};
}

/** In context: every period and every category, newest first; the switches still apply, but never to the matches. */
export function listAround(
  allRows: Row[],
  matches: Set<string>,
  {moneyIn, own, incoming}: Pick<ListFilter, 'moneyIn' | 'own' | 'incoming'>,
) {
  return allRows
    .filter(row => (isListed(row, {moneyIn, own}) && (incoming || row.amount <= 0)) || matches.has(row.id))
    .sort((first, second) => compare(first, second, NEWEST));
}

/**
 * A payment counts when it cost something (a refund, or one refunded in full, does not); in a category that is not
 * spending (transfers, money in), every one counts. The header and the category filter count the same way.
 */
export function isCounted(row: Row, focus: Focus | null, categories: Categories) {
  return focus?.type === 'money-in' || categories.byKey[row.category]?.spending === false ? true : row.spend > 0;
}

/** The totals of what is listed: they follow the filters and the search. */
export function listTotals(visible: Row[]) {
  const outside = visible.filter(row => !row.counts && !row.leftOut);
  return {
    spent: visible.reduce((sum, row) => sum + row.spend, 0),
    movedOut: outside.reduce((sum, row) => sum + Math.max(0, -row.amount), 0),
    cameIn: outside.reduce((sum, row) => sum + Math.max(0, row.amount), 0),
  };
}

/**
 * The filters' counts: each category's within the bank and the label or store picked, each bank's in the whole period.
 */
export function filterCounts(rows: Row[], {focus, bank}: Pick<ListFilter, 'focus' | 'bank'>, categories: Categories) {
  const byCategory = new Map<CategoryKey, number>();
  const byBank = new Map<string, number>();
  for (const row of rows) {
    const one = isCounted(row, focus, categories) ? 1 : 0;
    byBank.set(bankOf(row), (byBank.get(bankOf(row)) ?? 0) + one);
    if ((bank && bankOf(row) !== bank) || !inLabelOrStore(row, focus)) continue;
    byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + one);
  }
  return {byCategory, byBank};
}
