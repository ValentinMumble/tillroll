import {type ReactNode, useMemo, useState} from 'react';
import {type Categories, colourStyle} from '../categories';
import {money} from '../format';
import {dayLabel, periodLabel, today} from '../periods';
import type {Row} from '../rows';
import {spendByMonth} from '../rowPicks';
import type {StoreInfo} from '../duplicates';
import type {CategoryKey, Merges, Rules} from '../types';
import {useDialog} from '../useDialog';
import {BankBadge} from './BankBadge';
import {BarStrip} from './BarStrip';
import {CategoryPicker} from './CategoryPicker';
import {Name} from './Name';
import {Ring} from './Ring';
import {WebSearch} from './WebSearch';
import {paymentCount, saysMore} from '../text';

interface Props {
  store: {key: string; name: string};
  rows: Row[];
  rules: Rules;
  categories: Categories;
  /** The whole store's category; null for the automatic one. */
  onCategory: (category: CategoryKey | null) => void;
  onRename: (newName: string) => void;
  /** Opens the full store editor, to merge this store with others. */
  onMerge: () => void;
  merges: Merges;
  /** Look-alike stores (names sharing a rare word), from the duplicates finder. */
  similar: StoreInfo[];
  onSeparate: (storeKey: string) => void;
  onMergeInto: (storeKey: string, into: string) => void;
  /** Another store's dialog in this one's place: a look-alike's, to compare their payments before merging. */
  onOpenStore: (store: {key: string; name: string}) => void;
  onClose: () => void;
}

/** The payments listed at first; the rest are a tap away. */
const PAYMENTS_SHOWN = 6;
const SIMILAR_SHOWN = 5;

/** The rename and merge keys' drawings, in the pencil's thin line. */
function KeyIcon({path}: {path: string}) {
  return (
    <svg className="store-key-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
const PENCIL = 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4';
const TWO_IN_ONE = 'M5 5l7 7M19 5l-7 7M12 12v8M8.5 16.5L12 20l3.5-3.5';

/**
 * One store, opened from its pencil or its name: a screen with what it cost and its months, a key for each thing to do
 * (its category, its name, a merge), then its payments when it has several, and the names merged into it or like it.
 * Each change is made at once: there is nothing to save.
 */
export function StoreDialog({
  store,
  rows,
  rules,
  categories,
  onCategory,
  onRename,
  onMerge,
  merges,
  similar,
  onSeparate,
  onMergeInto,
  onOpenStore,
  onClose,
}: Props) {
  const {ref: dialogRef, onKeyDown: onDialogKeyDown, close: closeDialog} = useDialog();
  const [open, setOpen] = useState<'category' | 'name' | null>(null);
  const [name, setName] = useState(store.name);
  const [allPayments, setAllPayments] = useState(false);

  const facts = useMemo(() => {
    const own = rows.filter(row => row.storeKey === store.key);
    const counts = new Map<CategoryKey, number>();
    for (const row of own) counts.set(row.guessed, (counts.get(row.guessed) ?? 0) + 1);
    return {
      // Newest first, money in and out alike.
      list: [...own].sort((first, second) => second.date.localeCompare(first.date)),
      spent: own.reduce((sum, row) => sum + Math.max(0, -row.amount), 0),
      received: own.reduce((sum, row) => sum + Math.max(0, row.amount), 0),
      currency: own[0]?.currency ?? 'EUR',
      // What the bank writes, and the banks: on each payment when they differ, else said once, or not at all.
      texts: [...new Set(own.map(row => row.description))],
      banks: new Set(own.map(row => row.bank)).size,
      guessed: [...counts].sort((first, second) => second[1] - first[1])[0]?.[0] ?? 'other',
      // Month by month, the last 12 months the store was used in at most, months with nothing included.
      months: spendByMonth(own, 12),
      // The stores merged into this one: their own names, before the merge.
      parts: [...new Map(own.filter(row => row.partKey !== store.key).map(row => [row.partKey, row.partName]))]
        .filter(([key]) => merges[key])
        .map(([key, partName]) => ({key, name: partName})),
    };
  }, [rows, store.key, merges]);

  const picked = categories.byKey[rules[store.key]] ? rules[store.key] : null;
  const current = picked ?? facts.guessed;
  const [only] = facts.list;
  const isSingle = facts.list.length === 1;
  // A day of another year says its year.
  const thisYear = today().slice(0, 4);
  const dayOf = (row: Row) => dayLabel(row.date, row.date.slice(0, 4) !== thisYear);
  const monthly = facts.months.reduce((sum, item) => sum + item.total, 0) / Math.max(1, facts.months.length);
  const hasMonths = facts.months.length > 1;

  const toggle = (part: 'category' | 'name') => setOpen(shown => (shown === part ? null : part));

  /** One of the keys that open something under them. */
  const opener = (part: 'category' | 'name', icon: ReactNode, words: string, label: string) => (
    <button
      type="button"
      className="button store-key"
      aria-expanded={open === part}
      aria-label={label}
      onClick={() => toggle(part)}
    >
      {icon}
      <span className="store-key-name">{words}</span>
    </button>
  );

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={onDialogKeyDown}
      className="dialog store-dialog"
      aria-labelledby="store-dialog-title"
      onClose={onClose}
    >
      <header className="dialog-head">
        <h2 id="store-dialog-title">
          <Name>{store.name}</Name> <WebSearch name={store.name} />
        </h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={closeDialog}>
          ✕
        </button>
      </header>
      <div className="store-body">
        <div className="store-screen">
          <div>
            <p className={`store-total${facts.spent === 0 && facts.received > 0 ? ' is-in' : ''}`}>
              {facts.spent === 0 && facts.received > 0
                ? money(facts.received, facts.currency, true)
                : money(facts.spent, facts.currency)}
            </p>
            <p className="store-screen-line">
              {paymentCount(facts.list.length)}
              {isSingle && `, ${dayOf(only)}`}
              {hasMonths && `, ${money(monthly, facts.currency)} a month`}
            </p>
          </div>
          {hasMonths && (
            <BarStrip
              small
              caption={facts.months.length >= 12 ? 'Last 12 months' : 'Month by month'}
              values={facts.months.map(item => Math.max(0, item.total))}
              labels={facts.months.map(item => periodLabel(item.month, 'month'))}
              currency={facts.currency}
            />
          )}
        </div>
        <div className="store-keys" style={colourStyle(categories.colours[current])}>
          {opener(
            'category',
            <Ring icon={categories.byKey[current]?.icon} share={1} />,
            categories.byKey[current]?.label ?? current,
            `Category: ${categories.byKey[current]?.label}${picked ? '' : ' (automatic)'}. Change it`,
          )}
          {opener('name', <KeyIcon path={PENCIL} />, 'Rename', 'Rename')}
          {/* The store editor takes this dialog's place (closing first would end with no dialog at all). */}
          <button type="button" className="button store-key" onClick={onMerge}>
            <KeyIcon path={TWO_IN_ONE} />
            <span className="store-key-name">Merge</span>
          </button>
        </div>
        {open === 'category' && (
          <CategoryPicker
            categories={categories}
            current={current}
            guess={!picked}
            onPick={category => {
              if (category !== picked) onCategory(category);
              setOpen(null);
            }}
          />
        )}
        {open === 'name' && (
          <form
            className="store-rename"
            onSubmit={event => {
              event.preventDefault();
              const newName = name.trim();
              if (newName && newName !== store.name) {
                onRename(newName);
                closeDialog();
              } else setOpen(null);
            }}
          >
            <input
              className="text-input"
              aria-label={`New name of ${store.name}`}
              value={name}
              maxLength={80}
              autoFocus
              onFocus={event => event.target.select()}
              onChange={event => setName(event.target.value)}
            />
            <button type="submit" className="button is-primary" disabled={!name.trim()}>
              Save
            </button>
          </form>
        )}
        {facts.list.length > 1 && (
          <section className="store-list" aria-label="Payments">
            {/* Each payment: its day, its bank and what the bank writes when those differ, its amount. */}
            <ul className="store-payments">
              {(allPayments ? facts.list : facts.list.slice(0, PAYMENTS_SHOWN)).map(row => (
                <li key={row.id}>
                  <span className="store-payment-day">{dayOf(row)}</span>
                  <span className="store-payment-text">
                    {facts.banks > 1 && <BankBadge bank={row.bank} />}
                    {facts.texts.length > 1 && saysMore(row.description, store.name) && (
                      <span className="store-payment-words">{row.description}</span>
                    )}
                  </span>
                  <span className={`payment-amount${row.amount > 0 ? ' is-in' : ''}`}>
                    {money(row.amount, row.currency, true)}
                  </span>
                </li>
              ))}
            </ul>
            {!allPayments && facts.list.length > PAYMENTS_SHOWN && (
              <button type="button" className="link-button" onClick={() => setAllPayments(true)}>
                All {facts.list.length}
              </button>
            )}
          </section>
        )}
        {facts.texts.length === 1 && saysMore(facts.texts[0], store.name) && (
          <p className="sheet-bank-text">{facts.texts[0]}</p>
        )}
        {facts.parts.length > 0 && (
          <p className="store-names">
            Made of{' '}
            {facts.parts.map(part => (
              <span key={part.key} className="store-name">
                <Name>{part.name}</Name>
                <button
                  type="button"
                  aria-label={`Separate ${part.name}`}
                  title="Separate: its own store again"
                  onClick={() => onSeparate(part.key)}
                >
                  ✕
                </button>
              </span>
            ))}
          </p>
        )}
        {similar.length > 0 && (
          <p className="store-names">
            Looks like{' '}
            {similar.slice(0, SIMILAR_SHOWN).map(other => (
              <span key={other.key} className="store-name">
                <button
                  type="button"
                  className="link-button"
                  title={`See its ${paymentCount(other.payments)}`}
                  onClick={() => onOpenStore({key: other.key, name: other.name})}
                >
                  <Name>{other.name}</Name>
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-label={`Merge ${other.name} into ${store.name}`}
                  onClick={() => onMergeInto(other.key, store.name)}
                >
                  Merge
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
    </dialog>
  );
}
