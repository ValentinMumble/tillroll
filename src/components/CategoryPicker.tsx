import type {ReactNode} from 'react';
import {type Categories, colourStyle, pickerGroups, pickerName} from '../categories';
import type {CategoryKey} from '../types';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  categories: Categories;
  /** The category now, outlined; null when several payments have different ones. */
  current: CategoryKey | null;
  /** The category now is Tillroll's guess: dashed, and a tap on it keeps it. */
  guess: boolean;
  /** Null goes back to the automatic category. */
  onPick: (category: CategoryKey | null) => void;
  /** Opens the form of a new category, when there is one. */
  onNew?: () => void;
  /** At the left of the line under the categories: a payment's labels. */
  children?: ReactNode;
}

/**
 * Every category to pick from, group by group, each group's colour as a bar at its left: its icon and its name in
 * columns that line up from one group to the next. Under them, quietly, the automatic category and a new one.
 */
export function CategoryPicker({categories, current, guess, onPick, onNew, children}: Props) {
  return (
    <>
      <div className="category-picker">
        {pickerGroups(categories).map(group => (
          <div
            key={group.label}
            className="picker-group"
            role="group"
            aria-label={group.label}
            style={colourStyle(group.colour)}
          >
            <span className="picker-group-name" aria-hidden="true">
              {group.label}
            </span>
            <div className="picker-choices">
              {group.categories.map(category => {
                const isCurrent = category.key === current;
                return (
                  <button
                    key={category.key}
                    type="button"
                    className={`picker-choice${isCurrent && guess ? ' is-guess' : ''}`}
                    aria-pressed={isCurrent}
                    aria-label={category.label}
                    title={isCurrent && guess ? `${category.label}: a guess, tap to keep it` : category.label}
                    onClick={() => onPick(category.key)}
                  >
                    <CategoryIcon icon={category.icon} />
                    <span className="picker-name">{pickerName(category.label)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="picker-foot">
        {children}
        <div className="picker-links">
          {guess ? (
            <span className="picker-guess">A guess, tap to keep</span>
          ) : (
            <button
              type="button"
              className="link-button"
              title="The category Tillroll guesses"
              onClick={() => onPick(null)}
            >
              Back to auto
            </button>
          )}
          {onNew && (
            <button type="button" className="link-button" onClick={onNew}>
              New category
            </button>
          )}
        </div>
      </div>
    </>
  );
}
