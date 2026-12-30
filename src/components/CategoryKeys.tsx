import {type Categories, colourStyle, inKeyOrder, keyName} from '../categories';
import type {CategoryKey} from '../types';
import {CategoryIcon} from './CategoryIcon';
import {PadKey} from './PadKey';

interface Props {
  categories: Categories;
  /** The category now, lit; null when several payments have different ones. */
  current: CategoryKey | null;
  /** The category now is Tillroll's guess: dashed, and the automatic key is the one lit. A tap on it keeps it. */
  guess: boolean;
  /** Null goes back to the automatic category. */
  onPick: (category: CategoryKey | null) => void;
  /** Opens the form of a new category, when there is one. */
  onNew?: () => void;
}

/**
 * Every category as a small square key in one black bed, its icon over its name and its group's colour as a line at its
 * foot: all in sight, nothing to scroll. In grey, the automatic category and a new one.
 */
export function CategoryKeys({categories, current, guess, onPick, onNew}: Props) {
  return (
    <div className="category-keys" role="group" aria-label="Category">
      {inKeyOrder(categories).map(category => {
        const isCurrent = category.key === current;
        return (
          <PadKey
            key={category.key}
            className={isCurrent && guess ? 'is-guess' : ''}
            aria-pressed={isCurrent}
            aria-label={category.label}
            title={isCurrent && guess ? `${category.label}: a guess, tap to keep it` : category.label}
            style={colourStyle(categories.colours[category.key])}
            onClick={() => onPick(category.key)}
          >
            <CategoryIcon icon={category.icon} />
            <span className="category-key-name">{keyName(category.label)}</span>
          </PadKey>
        );
      })}
      <PadKey tone="grey" on={guess} title="The category Tillroll guesses" onClick={() => onPick(null)}>
        <span className="category-key-name">Auto</span>
      </PadKey>
      {onNew && (
        <PadKey tone="grey" aria-label="New category" title="New category" onClick={onNew}>
          <span className="category-key-plus" aria-hidden="true">
            +
          </span>
          <span className="category-key-name">New</span>
        </PadKey>
      )}
    </div>
  );
}
