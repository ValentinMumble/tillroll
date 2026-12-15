import {useEffect, useRef} from 'react';
import {type Categories, type Category, GROUPS} from '../categories';
import type {CategoryKey} from '../types';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  categories: Categories;
  /** Each category's payments: the ones with none are left out, unless picked. */
  counts: Map<CategoryKey, number>;
  /** The categories shown; none shows every one. */
  picked: CategoryKey[];
  onChange: (keys: CategoryKey[]) => void;
}

/**
 * The payment list's category filter, several at once: a button like a select ("All categories", "Transfers",
 * "Transfers + 2", "Food", with the icon of what is picked) that opens the categories with their payments, under their groups and then what is
 * not spending. A tick adds a category or a whole group to the ones shown, a name shows it alone and closes the menu.
 * A click outside or Escape closes it too.
 */
export function CategoryFilter({categories, counts, picked, onChange}: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (ref.current?.open && !ref.current.contains(event.target as Node)) ref.current.open = false;
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  const first = categories.byKey[picked[0]];
  const isPicked = (keys: CategoryKey[]) => keys.length === picked.length && keys.every(key => picked.includes(key));
  const pickedGroup = GROUPS.find(group => isPicked(categories.members[group.key]));
  const label =
    picked.length === 0 || !first
      ? 'All categories'
      : pickedGroup
        ? pickedGroup.label
        : `${first.label}${picked.length > 1 ? ` + ${picked.length - 1}` : ''}`;
  const icon = first && (pickedGroup ?? first).icon;
  const shown = categories.alphabetical.filter(category => counts.has(category.key) || picked.includes(category.key));
  const notSpending = shown.filter(category => category.group === null);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  /** A category's line: its tick, then its name and payments, which show it alone. */
  const option = (category: Category) => (
    <div key={category.key} className="category-filter-option is-in-group">
      <input
        type="checkbox"
        aria-label={`Also show ${category.label}`}
        checked={picked.includes(category.key)}
        onChange={event =>
          onChange(event.target.checked ? [...picked, category.key] : picked.filter(key => key !== category.key))
        }
      />
      <button
        type="button"
        className="category-filter-only"
        title={`Only ${category.label}`}
        onClick={() => {
          onChange([category.key]);
          close();
        }}
      >
        <CategoryIcon icon={category.icon} />
        <span className="category-filter-name">{category.label}</span>
        <span className="muted">{counts.get(category.key) ?? 0}</span>
      </button>
    </div>
  );
  return (
    <details
      ref={ref}
      className="category-filter"
      onKeyDown={event => {
        if (event.key === 'Escape' && ref.current?.open) {
          ref.current.open = false;
          ref.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary className="select" aria-label={`Categories: ${label}`}>
        <span className="category-filter-label">
          {icon && <CategoryIcon icon={icon} />} {label}
        </span>
      </summary>
      <div className="category-filter-menu">
        <button type="button" className="link-button" disabled={picked.length === 0} onClick={() => onChange([])}>
          All categories
        </button>
        {/* A tick adds a group or a category to the ones shown (or takes it off); a name shows that one alone. */}
        {GROUPS.map(group => {
          const inside = shown.filter(category => category.group === group.key);
          if (inside.length === 0) return null;
          const members = categories.members[group.key];
          const all = members.every(key => picked.includes(key));
          const some = members.some(key => picked.includes(key));
          return (
            <div key={group.key} className="category-filter-group">
              <div className="category-filter-option is-group">
                <input
                  type="checkbox"
                  aria-label={`Also show ${group.label}`}
                  checked={all}
                  ref={input => {
                    if (input) input.indeterminate = some && !all;
                  }}
                  onChange={event =>
                    onChange(
                      event.target.checked
                        ? [...picked, ...members.filter(key => !picked.includes(key))]
                        : picked.filter(key => !members.includes(key)),
                    )
                  }
                />
                <button
                  type="button"
                  className="category-filter-only"
                  title={`Only ${group.label}`}
                  onClick={() => {
                    onChange(members);
                    close();
                  }}
                >
                  <CategoryIcon icon={group.icon} />
                  <span className="category-filter-name">{group.label}</span>
                  <span className="muted">{members.reduce((sum, key) => sum + (counts.get(key) ?? 0), 0)}</span>
                </button>
              </div>
              {inside.map(option)}
            </div>
          );
        })}
        {notSpending.length > 0 && (
          <div className="category-filter-group">
            <p className="category-filter-heading">Not spending</p>
            {notSpending.map(option)}
          </div>
        )}
      </div>
    </details>
  );
}
