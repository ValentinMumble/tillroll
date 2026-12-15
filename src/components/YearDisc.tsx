import {useMemo, useState} from 'react';
import {money} from '../format';
import {counter} from '../keypad';
import {MONTHS, periodLabel} from '../periods';
import type {Row} from '../rows';
import {discYears} from '../stats';
import {Readout} from './Digits';
import {PadIcon, PadKey} from './PadKey';

interface Props {
  /** The payments of one currency, all time. */
  rows: Row[];
  currency: string;
}

/** The disc is drawn around 0, 150 to its edge: the bars start past the hub, the letters stand past the longest. */
const EDGE = 148;
const HUB = 50;
const START = 62;
const LONGEST = 60;
const LETTERS = 137;

const turned = (angle: number, radius: number) => {
  const radians = ((angle - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(radians)).toFixed(1)} ${(radius * Math.sin(radians)).toFixed(1)}`;
};

/** A month's slice of the disc, from the hub to the edge: what a finger can hit, far wider than its bar. */
const slice = (angle: number) =>
  `M${turned(angle - 15, HUB)}L${turned(angle - 15, EDGE)}A${EDGE} ${EDGE} 0 0 1 ${turned(angle + 15, EDGE)}L${turned(angle + 15, HUB)}Z`;

/**
 * A year on a compact disc: a bar for each month from the hub out, January at the top, as long as what it cost against
 * the dearest. The month picked is in orange, the dearest at first; a tap (or the pointer) picks another, named with its
 * amount beside the disc. The keys change the disc for another year's, which spins into place.
 */
export function YearDisc({rows, currency}: Props) {
  const years = useMemo(() => discYears(rows), [rows]);
  const [index, setIndex] = useState(years.length - 1);
  const [picked, setPicked] = useState<number | null>(null);
  const [way, setWay] = useState<'next' | 'back' | null>(null);
  const shown = years[Math.min(index, years.length - 1)];
  if (!shown) return null;
  const top = Math.max(1, ...shown.months);
  const dearest = shown.months.indexOf(Math.max(...shown.months));
  const month = picked ?? dearest;
  const monthName = periodLabel(`${shown.year}-${String(month + 1).padStart(2, '0')}`, 'month').split(' ')[0];

  function change(steps: number) {
    setIndex(index + steps);
    setPicked(null);
    setWay(steps > 0 ? 'next' : 'back');
  }

  return (
    <figure className="year-disc">
      <svg
        viewBox="-150 -150 300 300"
        role="img"
        aria-label={`${shown.year}, month by month: ${shown.months
          .map((value, at) => `${MONTHS[at]} ${money(value, currency)}`)
          .join(', ')}`}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse') setPicked(null);
        }}
      >
        <defs>
          <linearGradient id="disc-sheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="disc-sheen-top" />
            <stop offset="1" className="disc-sheen-bottom" />
          </linearGradient>
        </defs>
        <circle className="disc-rim" r={EDGE} />
        {/* A new key draws it again, so another year's disc spins in. */}
        <g key={shown.year} className={way ? `disc-turn is-${way}` : undefined}>
          <circle className="disc-face" r={EDGE - 2} fill="url(#disc-sheen)" />
          {shown.months.map((value, at) => (
            <g
              key={MONTHS[at]}
              className={`disc-month${at === month ? ' is-on' : ''}`}
              onPointerEnter={event => {
                if (event.pointerType === 'mouse') setPicked(at);
              }}
              onClick={() => setPicked(at)}
            >
              <path className="disc-slice" d={slice(at * 30)} />
              <path
                className="disc-bar"
                d={`M${turned(at * 30, START)}L${turned(at * 30, START + 2 + (LONGEST * value) / top)}`}
              />
              <text transform={`translate(${turned(at * 30, LETTERS)})`} dy="0.35em">
                {MONTHS[at].charAt(0)}
              </text>
            </g>
          ))}
          <circle className="disc-hub" r={HUB} />
          <circle className="disc-clamp" r="24" />
          {[0, 120, 240].map(angle => (
            <path key={angle} className="disc-clip" d={`M${turned(angle, 14)}L${turned(angle, 19)}`} />
          ))}
          <circle className="disc-spindle" r="4" />
        </g>
      </svg>
      <figcaption>
        <p className="disc-month-name" aria-live="polite">
          {monthName}
          {picked === null && <span className="muted"> · the dearest month</span>}
        </p>
        <p className="disc-amount">{money(shown.months[month], currency)}</p>
        <div className="disc-keys">
          <Readout label="Year" value={shown.year} windowed />
          <PadKey aria-label="The year before" disabled={index <= 0} onClick={() => change(-1)}>
            <PadIcon shape="back" />
          </PadKey>
          <PadKey aria-label="The year after" disabled={index >= years.length - 1} onClick={() => change(1)}>
            <PadIcon shape="next" />
          </PadKey>
        </div>
        <div className="disc-counts">
          <Readout label="Payments" value={String(shown.payments)} places={4} windowed />
          <Readout label="Stores" value={counter(shown.stores)} places={3} windowed />
        </div>
      </figcaption>
    </figure>
  );
}
