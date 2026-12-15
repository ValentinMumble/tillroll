import type {CSSProperties} from 'react';
import {CategoryIcon} from './CategoryIcon';

interface Props {
  icon: string | undefined;
  /** How far round it is filled, from 0 to 1. */
  share: number;
  /** Where it sits in its list. */
  className?: string;
}

/**
 * A category's icon in a ring that fills like a knob's lights, in the category's colour (the --cat of what holds it).
 * What the share is of is up to the list: the biggest group, what was spent, or a payment's amount (see ringShare).
 */
export function Ring({icon, share, className = ''}: Props) {
  return (
    <span
      className={`ring ${className}`.trim()}
      style={{'--share': Math.min(1, Math.max(0, share)).toFixed(3)} as CSSProperties}
      aria-hidden="true"
    >
      <CategoryIcon icon={icon} />
    </span>
  );
}
