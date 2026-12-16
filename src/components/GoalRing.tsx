import type {CSSProperties} from 'react';

/**
 * How much of a month's savings goal went to savings: a ring filled clockwise from the top, whole with a ✓ once the
 * goal is reached. Decoration: the words beside it or under it say the same.
 */
export function GoalRing({share, met}: {share: number; met: boolean}) {
  return (
    <span
      className={`goal-ring${met ? ' is-met' : ''}`}
      style={{'--share': Math.min(Math.max(share, 0), 1)} as CSSProperties}
      aria-hidden="true"
    >
      {met && (
        <svg viewBox="0 0 16 16">
          <path d="M4 8.5 7 11.5 12 5.5" />
        </svg>
      )}
    </span>
  );
}
