import type {ReactNode} from 'react';
import {bankName} from '../banks';
import type {Categories} from '../categories';
import {type HiddenMatches, SORTS} from '../paymentList';
import type {PaymentSort} from '../storage';
import type {CategoryKey} from '../types';
import {CategoryFilter} from './CategoryFilter';
import {CategoryIcon} from './CategoryIcon';

/** By date, amount or store; a second tap on the same one turns the list around. */
export function SortButtons({sort, onSort}: {sort: PaymentSort; onSort: (key: PaymentSort['key']) => void}) {
  return (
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
            onClick={() => onSort(item.key)}
          >
            {item.label}
            {active && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface Props {
  categories: Categories;
  /** How many payments are listed, and whether every one is ticked. */
  listed: number;
  allPicked: boolean;
  onPickAll: () => void;
  query: string;
  onQuery: (query: string) => void;
  /** The period's payments to check, and whether the list shows only them. */
  unsure: number;
  toCheck: boolean;
  onToCheck: () => void;
  /** The categories picked. */
  keys: CategoryKey[];
  onCategories: (keys: CategoryKey[]) => void;
  bank: string | null;
  onBank: (bank: string | null) => void;
  showBanks: boolean;
  /** The payments of each category and of each bank. */
  counts: {byCategory: Map<CategoryKey, number>; byBank: Map<string, number>};
  /** How many of a phone's folded filters are not the usual ones: its Filters button counts them. */
  filtersOn: number;
  /** On a phone, whether they show under the search. */
  open: boolean;
  onOpen: () => void;
  sortButtons: ReactNode;
  /** None on the money in list, where they have nothing to hide. */
  switches: ReactNode;
}

/** The search above the payment list, with its filters: folded behind a Filters button on a phone. */
export function PaymentFilters({
  categories,
  listed,
  allPicked,
  onPickAll,
  query,
  onQuery,
  unsure,
  toCheck,
  onToCheck,
  keys,
  onCategories,
  bank,
  onBank,
  showBanks,
  counts,
  filtersOn,
  open,
  onOpen,
  sortButtons,
  switches,
}: Props) {
  return (
    <div className="payments-filters">
      <label className="pick-all" title={allPicked ? 'Untick all' : `Tick all ${listed}`}>
        <input
          type="checkbox"
          aria-label={allPicked ? 'Untick all payments' : `Tick all ${listed} payments`}
          checked={allPicked}
          onChange={onPickAll}
        />
      </label>
      <input
        className="text-input"
        type="search"
        aria-label="Search payments: a store, the bank's text, a label or an amount"
        placeholder="Store, label, amount"
        value={query}
        onChange={event => onQuery(event.target.value)}
      />
      {(unsure > 0 || toCheck) && (
        <button
          type="button"
          className={`chip to-check${toCheck ? ' is-on' : ''}`}
          aria-pressed={toCheck}
          title="The payments whose category Tillroll guessed with little to go on"
          onClick={onToCheck}
        >
          {unsure} to check
          {toCheck && <span aria-hidden="true">✕</span>}
        </button>
      )}
      {/* A phone's Filters button shows the sort, the switches, the category and the bank under the search. */}
      <button
        type="button"
        className="chip payments-filters-toggle"
        aria-expanded={open}
        aria-controls="payments-selects"
        onClick={onOpen}
      >
        Filters
        {filtersOn > 0 && <span className="chip-count">{filtersOn}</span>}
      </button>
      <div id="payments-selects" className={`payments-selects${open ? ' is-open' : ''}`}>
        {/* A computer has these two in the card's head. */}
        {sortButtons}
        {switches}
        <CategoryFilter categories={categories} counts={counts.byCategory} picked={keys} onChange={onCategories} />
        {(showBanks || bank) && (
          <select
            className="select"
            aria-label="Bank"
            value={bank ?? ''}
            onChange={event => onBank(event.target.value || null)}
          >
            <option value="">All banks</option>
            {/* The bank picked stays listed in a period without its payments. */}
            {[...new Set([...counts.byBank.keys(), ...(bank ? [bank] : [])])].sort().map(name => (
              <option key={name} value={name}>
                {bankName(name)} ({counts.byBank.get(name) ?? 0})
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

interface MoreProps {
  hidden: HiddenMatches;
  /** Turns one of the list's switches on. */
  onSwitch: (name: 'moneyIn' | 'own' | 'incoming') => void;
  onAllCategories: () => void;
  onAllTime: () => void;
}

/** The matches of a search left out of the list, each a tap away; nothing with none. */
export function MoreMatches({hidden, onSwitch, onAllCategories, onAllTime}: MoreProps) {
  if (Object.values(hidden).every(count => count === 0)) return null;
  return (
    <p className="search-hidden">
      More matches:{' '}
      {[
        hidden.moneyIn > 0 && (
          <button key="money-in" type="button" className="link-button" onClick={() => onSwitch('moneyIn')}>
            {hidden.moneyIn} under <CategoryIcon icon="💶" /> Not spending
          </button>
        ),
        hidden.own > 0 && (
          <button key="own" type="button" className="link-button" onClick={() => onSwitch('own')}>
            {hidden.own} under <CategoryIcon icon="🔁" /> My accounts
          </button>
        ),
        hidden.incoming > 0 && (
          <button key="incoming" type="button" className="link-button" onClick={() => onSwitch('incoming')}>
            {hidden.incoming} under <CategoryIcon icon="📥" /> Money in
          </button>
        ),
        hidden.category > 0 && (
          <button key="category" type="button" className="link-button" onClick={onAllCategories}>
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
  );
}
