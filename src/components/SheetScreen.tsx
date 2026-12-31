import {type Categories, colourStyle, GROUPS} from '../categories';
import {dayLabel, today} from '../periods';
import {marksOf, reachOf, type ReachScope, reachText} from '../reach';
import type {Row} from '../rows';
import type {CategoryKey} from '../types';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  /** The payments the sheet is open for, and every one. */
  sheet: Row[];
  allRows: Row[];
  categories: Categories;
  /** Their category now; null when they have different ones. */
  current: CategoryKey | null;
  scope: ReachScope;
}

/** The marks after today, for the payments to come. */
const NEXT = [0, 1, 2, 3];

/**
 * A payment's sheet's screen: its category in large, then every payment at the store as a mark, oldest first, the one
 * the sheet is open for taller; a line is today, and the hollow marks after it the payments to come. Those the category
 * would go to are lit, so the switch under it shows what it does.
 */
export function SheetScreen({sheet, allRows, categories, current, scope}: Props) {
  const category = current ? categories.byKey[current] : undefined;
  const group = GROUPS.find(item => item.key === category?.group);
  const {payments, reached, next} = reachOf(sheet, allRows, scope);
  const marks = marksOf(payments, new Set(sheet.map(row => row.id)), reached);
  const first = payments[0]?.date;

  return (
    <div className="sheet-screen">
      <div className="sheet-now">
        {category && <CategoryIcon icon={category.icon} />}
        <div>
          <p className="sheet-now-name">{category?.label ?? 'Several categories'}</p>
          {category && (
            <p className="sheet-now-group" style={colourStyle(categories.colours[category.key])}>
              {group?.short ?? 'Not spending'}
            </p>
          )}
        </div>
      </div>
      <div className="reach">
        <p className="reach-text" aria-live="polite">
          {reachText(reached.size, payments.length, next)}
        </p>
        <div className="reach-line" aria-hidden="true">
          <div className="reach-marks">
            {marks.map((mark, index) => (
              <span key={index} className={`${mark.here ? 'is-here' : ''}${mark.lit ? ' is-lit' : ''}`.trim()} />
            ))}
          </div>
          <div className="reach-marks is-next">
            {NEXT.map(index => (
              <span key={index} className={next ? 'is-lit' : ''} />
            ))}
          </div>
          <span className="reach-first">{first && dayLabel(first, first.slice(0, 4) !== today().slice(0, 4))}</span>
          <span className="reach-today">Today</span>
          <span className="reach-next">Next</span>
        </div>
      </div>
    </div>
  );
}
