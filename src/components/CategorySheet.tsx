import {type ReactNode, useState} from 'react';
import {type Categories, colourStyle, DEFAULT_ICON} from '../categories';
import {loadSheetScope, saveSheetScope} from '../storage';
import type {FromOrder} from '../orders';
import type {CategoryKey} from '../types';
import {useDialog} from '../useDialog';
import {CategoryIcon} from './CategoryIcon';
import {CategoryPicker} from './CategoryPicker';
import {IconPicker} from './IconPicker';
import {SlideSwitch} from './SlideSwitch';

export interface Scope {
  key: string;
  label: string;
  /** A rare choice, never the one the sheet starts on next time. */
  once?: boolean;
  /** The one to start on when none was ever picked here (the first one otherwise). */
  first?: boolean;
  /** The question to say yes to before a category (its label, null for the automatic one) goes there; none to ask. */
  ask?: (label: string | null) => string | null;
}

interface Props {
  title: ReactNode;
  detail: ReactNode;
  /** Where the choice applies: two or three, side by side. */
  scopes: Scope[];
  /** The screen over them, for the one picked: the category now, and the payments it would go to. */
  screen: (scope: string) => ReactNode;
  categories: Categories;
  /** The category now, lit. */
  current: CategoryKey | null;
  /** The category now is Tillroll's guess: a tap on it keeps it. */
  guess: boolean;
  /** What the bank writes, when it says more than the title: last, in small type. */
  bankText?: string | null;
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
 * Pick a category for one payment or several: first where it applies (these payments, or their stores, as picked last
 * time), as a tap on a category is the choice; then every one, group by group, the labels under them, and what paid it
 * back. A guess can be kept as it is, or a new category made.
 */
export function CategorySheet({
  title,
  detail,
  scopes,
  screen,
  categories,
  current: given,
  guess,
  bankText,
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
    return (scopes.find(item => item.key === saved) ?? scopes.find(item => item.first) ?? scopes[0]).key;
  });
  const [adding, setAdding] = useState(false);
  // An order's photo that fails to load is left out.
  const [photoBroken, setPhotoBroken] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const suggested = fromOrder?.category ? categories.byKey[fromOrder.category] : undefined;

  /** Whether the choice may go ahead: a far-reaching one is asked first, and a no leaves the sheet open. */
  function agreed(label: string | null, scopeKey: string) {
    const question = scopes.find(item => item.key === scopeKey)?.ask?.(label);
    return !question || window.confirm(question);
  }

  function pick(category: CategoryKey | null, scopeKey = scope) {
    // Automatic already: nothing to change, nor to ask.
    if (category || !guess) {
      if (!agreed(category && categories.byKey[category].label, scopeKey)) return;
      onPick(category, scopeKey);
    }
    closeDialog();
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
            {suggested && (
              <div className="sheet-order-pick">
                <button
                  type="button"
                  className="category-chip is-big"
                  style={colourStyle(categories.colours[suggested.key])}
                  onClick={() => pick(suggested.key, 'payment')}
                >
                  <CategoryIcon icon={suggested.icon} />
                  {suggested.label}
                </button>
                <span className="hint">Suggested by its title, for this payment alone</span>
              </div>
            )}
          </section>
        )}
        {screen(scope)}
        <SlideSwitch
          scopes={scopes}
          scope={scope}
          onPick={picked => {
            setScope(picked);
            if (!scopes.find(item => item.key === picked)?.once) saveSheetScope(picked);
          }}
        />
        <CategoryPicker
          categories={categories}
          current={current}
          guess={guess}
          onPick={category => pick(category)}
          onNew={() => setAdding(shown => !shown)}
        >
          {labels && <div className="sheet-labels">{labels}</div>}
        </CategoryPicker>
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
            <IconPicker icon={icon} label="Icon of the new category" onPick={setIcon} />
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
        {payback && (
          <section className="sheet-group" aria-labelledby="sheet-payback">
            <h3 id="sheet-payback">{paybackTitle}</h3>
            {payback}
          </section>
        )}
        {bankText && <p className="sheet-bank-text">{bankText}</p>}
      </div>
    </dialog>
  );
}
