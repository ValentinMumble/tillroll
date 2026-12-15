import {type ReactNode, useState} from 'react';
import {type Categories, colourStyle, DEFAULT_ICON, oneIcon} from '../categories';
import {loadRecentPicks, loadSheetScope, saveRecentPick, saveSheetScope} from '../storage';
import type {FromOrder} from '../orders';
import type {CategoryKey} from '../types';
import {useDialog} from '../useDialog';

/**
 * The categories offered first, the ones picked lately then the ones most used: one may be the one picked now, which
 * is left out.
 */
export const MOST_USED = 5;

export interface Scope {
  key: string;
  label: string;
  /** What the choice changes, said in full under the switch. */
  hint: ReactNode;
  /** A rare choice, never the one the sheet starts on next time. */
  once?: boolean;
  /** The question to say yes to before a category (its label, null for the automatic one) goes there; none to ask. */
  ask?: (label: string | null) => string | null;
}

interface Props {
  title: ReactNode;
  detail: ReactNode;
  /** Where the choice applies, the first one picked to start with: two or three, side by side. */
  scopes: Scope[];
  categories: Categories;
  /** The category now, outlined. */
  current: CategoryKey | null;
  /** The category now is Tillroll's guess: it can be kept as it is, and it is outlined dashed. */
  guess: boolean;
  /** The categories used most, offered first. */
  frequent: CategoryKey[];
  /**
   * One payment's Colisée order: what it bought, and the category its title suggests, picked for this payment alone
   * whatever the scope above says (it is about this item).
   */
  fromOrder?: FromOrder | null;
  /** One payment's labels, to add or take off here (a phone has no label button on each row). */
  labels?: ReactNode;
  /**
   * For money in, the payment it pays back, to pick or unlink (see PaybackPicker); for a payment, the money in that
   * gave it back (see PaidBackBy), under `paybackTitle`.
   */
  payback?: ReactNode;
  paybackTitle?: string;
  onPick: (category: CategoryKey | null, scope: string) => void;
  onCreate: (label: string, icon: string, scope: string) => void;
  onClose: () => void;
}

/**
 * Pick a category for one payment or several: where it applies (these payments, or their stores, as picked last
 * time), then which, the ones used most first, each in its colour. A guess can be kept as it is, or a new category
 * made.
 */
export function CategorySheet({
  title,
  detail,
  scopes,
  categories,
  current: given,
  guess,
  frequent,
  fromOrder,
  labels,
  payback,
  paybackTitle = 'Pays back',
  onPick,
  onCreate,
  onClose,
}: Props) {
  // Savings is the name Tillroll gives My accounts' moves to and from savings (see withSavingsCategory), never picked:
  // the sheet shows My accounts as the category now, and keeping it keeps My accounts.
  const current = given === 'savings' ? 'own' : given;
  const {ref: dialogRef, onKeyDown: onDialogKeyDown, close: closeDialog} = useDialog();
  // The scope picked last time, when this sheet offers it.
  const [scope, setScope] = useState(() => {
    const saved = loadSheetScope();
    return scopes.find(item => item.key === saved)?.key ?? scopes[0].key;
  });
  const [adding, setAdding] = useState(false);
  // An order's photo that fails to load is left out.
  const [photoBroken, setPhotoBroken] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  // The categories picked lately first (in this browser), then the ones with the most payments, five in all.
  const [recent] = useState(() =>
    loadRecentPicks()
      .filter(key => key !== current && categories.byKey[key])
      .slice(0, MOST_USED),
  );
  const often = [
    ...recent,
    ...frequent.filter(key => key !== current && categories.byKey[key] && !recent.includes(key)),
  ].slice(0, MOST_USED);
  const oftenTitle = recent.length >= MOST_USED ? 'Recent' : recent.length > 0 ? 'Recent and most used' : 'Most used';

  /** Whether the choice may go ahead: a far-reaching one is asked first, and a no leaves the sheet open. */
  function agreed(label: string | null, scopeKey: string) {
    const question = scopes.find(item => item.key === scopeKey)?.ask?.(label);
    return !question || window.confirm(question);
  }

  function pick(category: CategoryKey | null, scopeKey = scope) {
    if (!agreed(category && categories.byKey[category].label, scopeKey)) return;
    if (category) saveRecentPick(category);
    onPick(category, scopeKey);
    closeDialog();
  }

  function categoryButton(key: CategoryKey, big = false, scopeKey = scope) {
    const category = categories.byKey[key];
    const isCurrent = current === key;
    return (
      <button
        key={key}
        type="button"
        className={`category-chip${big ? ' is-big' : ''}${isCurrent ? (guess ? ' is-guess' : ' is-current') : ''}`}
        aria-pressed={isCurrent}
        style={colourStyle(categories.colours[key])}
        onClick={() => pick(key, scopeKey)}
      >
        <span aria-hidden="true">{category.icon}</span>
        {category.label}
      </button>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={onDialogKeyDown}
      className="dialog category-sheet"
      aria-labelledby="category-sheet-title"
      onClose={onClose}
    >
      <header className="dialog-head">
        <h2 id="category-sheet-title">{title}</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={closeDialog}>
          ✕
        </button>
        <p className="hint">{detail}</p>
      </header>
      <div className="sheet-body">
        {fromOrder && (
          <section className="sheet-group" aria-labelledby="sheet-order">
            <h3 id="sheet-order">From the order</h3>
            <div className="sheet-order">
              {fromOrder.photo && !photoBroken && (
                <img
                  className="sheet-order-photo"
                  src={fromOrder.photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoBroken(true)}
                />
              )}
              <p className="sheet-order-title">{fromOrder.title}</p>
            </div>
            {fromOrder.category && categories.byKey[fromOrder.category] && (
              <div className="sheet-order-pick">
                {categoryButton(fromOrder.category, true, 'payment')}
                <span className="hint">Suggested by its title, for this payment alone</span>
              </div>
            )}
          </section>
        )}
        <div className="sheet-scope">
          <div className="scope-switch" role="group" aria-label="Apply to">
            {scopes.map(item => (
              <button
                key={item.key}
                type="button"
                aria-pressed={scope === item.key}
                onClick={() => {
                  setScope(item.key);
                  if (!item.once) saveSheetScope(item.key);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="hint">{scopes.find(item => item.key === scope)?.hint}</p>
        </div>
        {labels && (
          <section className="sheet-group" aria-labelledby="sheet-labels">
            <h3 id="sheet-labels">Labels</h3>
            <div className="sheet-labels">{labels}</div>
          </section>
        )}
        {payback && (
          <section className="sheet-group" aria-labelledby="sheet-payback">
            <h3 id="sheet-payback">{paybackTitle}</h3>
            {payback}
          </section>
        )}
        {often.length > 0 && (
          <section className="sheet-group" aria-labelledby="sheet-often">
            <h3 id="sheet-often">{oftenTitle}</h3>
            <div className="sheet-often">{often.map(key => categoryButton(key, true))}</div>
          </section>
        )}
        <section className="sheet-group" aria-labelledby="sheet-all">
          <h3 id="sheet-all">All categories</h3>
          <div className="chip-grid">{categories.pickable.map(category => categoryButton(category.key))}</div>
          {!adding && (
            <button type="button" className="link-button sheet-new" onClick={() => setAdding(true)}>
              + New category
            </button>
          )}
        </section>
        {adding && (
          <form
            className="category-add"
            onSubmit={event => {
              event.preventDefault();
              if (!name.trim() || !agreed(name.trim(), scope)) return;
              onCreate(name.trim(), icon || DEFAULT_ICON, scope);
              closeDialog();
            }}
          >
            <input
              className="icon-input"
              aria-label="Icon of the new category"
              placeholder={DEFAULT_ICON}
              value={icon}
              onChange={event => setIcon(oneIcon(event.target.value, icon))}
            />
            <input
              className="text-input"
              aria-label="New category"
              placeholder="Its name"
              value={name}
              maxLength={40}
              autoFocus
              onChange={event => setName(event.target.value)}
            />
            <button type="submit" className="button" disabled={!name.trim()}>
              Add
            </button>
          </form>
        )}
      </div>
      <footer className="dialog-foot">
        {guess && current ? (
          <button type="button" className="button sheet-auto" onClick={() => pick(current)}>
            Keep the guess
          </button>
        ) : (
          <button type="button" className="link-button sheet-auto" onClick={() => pick(null)}>
            Back to automatic
          </button>
        )}
      </footer>
    </dialog>
  );
}
