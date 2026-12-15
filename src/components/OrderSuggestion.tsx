import {useContext} from 'react';
import {type Categories, colourStyle} from '../categories';
import {CategorySuggestions, SURE} from '../orders';
import type {Row} from '../rows';
import type {CategoryKey} from '../types';
import {CategoryIcon} from './CategoryIcon';

/**
 * A payment whose order's title surely belongs to another category than the payment's (one not picked for it alone):
 * that category as a dashed pill among its tags, "Bike?". A tap files this payment alone under it.
 */
export function SuggestedCategory({
  row,
  categories,
  onPick,
}: {
  row: Row;
  categories: Categories;
  onPick: (category: CategoryKey) => void;
}) {
  const suggestion = useContext(CategorySuggestions).get(row.id);
  const category = suggestion && categories.byKey[suggestion.category];
  if (!suggestion || !category || suggestion.score < SURE || suggestion.category === row.category || row.ownCategory) {
    return null;
  }
  return (
    <button
      type="button"
      className="suggested-category"
      style={colourStyle(categories.colours[suggestion.category])}
      title={`The order looks like ${category.label}: file this payment alone under it`}
      onClick={() => onPick(suggestion.category)}
    >
      <CategoryIcon icon={category.icon} />
      {category.label}?
    </button>
  );
}
