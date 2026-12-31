import {money} from '../format';
import type {SharePart} from '../shares';

/** The ring's radius, and how far from the middle its percentages stand. */
const RADIUS = 58;
const LABELS = 85;
/** The space between two parts, and the least of one that shows, in hundredths of the ring. */
const GAP = 0.8;
const LEAST = 0.6;
/** A part under this has no room for its percentage beside it: its line under the ring has its amount. */
const NAMED_FROM = 0.04;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * What the PEA is made of, as a ring: each share held in its colour, the largest first from the top, then the cash, each
 * with its percentage beside it and the total in the middle. The list under it names the colours, in the same order.
 */
export function HoldingRing({parts, currency}: {parts: SharePart[]; currency: string}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, part) => sum + part.share, 0));
  return (
    <svg
      className="holding-ring"
      viewBox="-104 -96 208 192"
      role="img"
      aria-label={`${money(total, currency)}: ${parts.map(part => `${part.name} ${percent(part.share)}`).join(', ')}`}
    >
      {parts.map((part, index) => (
        <circle
          key={part.key}
          r={RADIUS}
          pathLength={100}
          transform="rotate(-90)"
          stroke={part.colour}
          strokeDasharray={`${Math.max(LEAST, part.share * 100 - GAP)} 100`}
          strokeDashoffset={-starts[index] * 100}
        >
          <title>{`${part.name}, ${percent(part.share)}`}</title>
        </circle>
      ))}
      {parts.map((part, index) => {
        if (part.share < NAMED_FROM) return null;
        const angle = (starts[index] + part.share / 2) * 2 * Math.PI;
        return (
          <text key={part.key} className="holding-percent" x={LABELS * Math.sin(angle)} y={-LABELS * Math.cos(angle)}>
            {percent(part.share)}
          </text>
        );
      })}
      <text className="holding-total">{money(total, currency)}</text>
    </svg>
  );
}
