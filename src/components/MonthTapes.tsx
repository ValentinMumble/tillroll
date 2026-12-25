import {useMemo, useState} from 'react';
import {type Categories, colourStyle, groupColour} from '../categories';
import {money} from '../format';
import {periodLabel} from '../periods';
import type {Row} from '../rows';
import {type MonthTape, monthTapes} from '../stats';
import {Name} from './Name';

interface Props {
  /** The payments of one currency, all time. */
  rows: Row[];
  year: string;
  currency: string;
  categories: Categories;
  /** Opens a month in the overview. */
  onOpenMonth: (month: string) => void;
}

/** A cassette, drawn 240 by 152: its paper label, and the window its two reels show through. */
const LABEL = {left: 14, width: 212};
const REELS = {left: 82, right: 158, y: 88};
/** The tape wound on a reel, from an empty one to the year's dearest month. */
const EMPTY = 14;
const FULL = 32;

/** A spine is as thick as its month was dear, but never too thin to read and to tap. */
const THICKEST = 50;
const THINNEST = 22;

const monthName = (month: string) => periodLabel(month, 'month').split(' ')[0];

/** A reel seen through the window: its tape, turn by turn, and its hub's six teeth. */
function Reel({at, tape}: {at: number; tape: number}) {
  const turns = Array.from({length: Math.max(0, Math.ceil((tape - EMPTY) / 3))}, (_value, index) => EMPTY + index * 3);
  return (
    <g transform={`translate(${at} ${REELS.y})`}>
      <circle className="tape-wound" r={tape} />
      {turns.map(radius => (
        <circle key={radius} className="tape-turn" r={radius} />
      ))}
      <circle className="tape-hub" r="12" />
      <circle className="tape-hole" r="8" />
      {[0, 60, 120, 180, 240, 300].map(angle => (
        <rect
          key={angle}
          className="tape-hole"
          x="-1.2"
          y="-10.5"
          width="2.4"
          height="5"
          transform={`rotate(${angle})`}
        />
      ))}
    </g>
  );
}

/** A month's cassette: its name and what it cost on the label, a stripe of its groups' colours, each as long as its
 * share, and the left reel as full as the month was dear. */
function Cassette({tape, share, currency}: {tape: MonthTape; share: number; currency: string}) {
  const stripes = tape.groups.map(({key, share: part}, index) => {
    const before = tape.groups.slice(0, index).reduce((sum, group) => sum + group.share, 0);
    return {key, x: LABEL.left + LABEL.width * before, width: LABEL.width * part};
  });
  return (
    <svg className="tape" viewBox="0 0 240 152" aria-hidden="true">
      <clipPath id="tape-window">
        <rect x="56" y="66" width="128" height="44" rx="22" />
      </clipPath>
      <rect className="tape-shell" x="1" y="1" width="238" height="150" rx="8" />
      <rect className="tape-label" x={LABEL.left} y="12" width={LABEL.width} height="104" rx="4" />
      <text className="tape-month" x="24" y="38">
        {monthName(tape.month)}
      </text>
      <text className="tape-total" x="216" y="37">
        {money(tape.total, currency)}
      </text>
      {stripes.map(({key, x, width}) => (
        <rect
          key={key}
          className="tape-stripe"
          style={{fill: groupColour(key)}}
          x={x}
          y="52"
          width={width}
          height="5"
        />
      ))}
      <rect className="tape-hole" x="56" y="66" width="128" height="44" rx="22" />
      <g clipPath="url(#tape-window)">
        <Reel at={REELS.left} tape={EMPTY + (FULL - EMPTY) * share} />
        <Reel at={REELS.right} tape={FULL - (FULL - EMPTY) * share} />
      </g>
      <rect className="tape-frame" x="56" y="66" width="128" height="44" rx="22" />
      <path className="tape-foot" d="M48 151l8-24h128l8 24" />
      <circle className="tape-hole" cx="82" cy="140" r="3.5" />
      <circle className="tape-hole" cx="120" cy="138" r="2.5" />
      <circle className="tape-hole" cx="158" cy="140" r="3.5" />
      {[9, 231].flatMap(x =>
        [9, 143].map(y => <circle key={`${x} ${y}`} className="tape-screw" cx={x} cy={y} r="2.6" />),
      )}
    </svg>
  );
}

/**
 * A year's months as cassettes in a pile, the last one on top: the dearer the month, the thicker its spine, with its
 * biggest group's colour at the end. The one picked (the last at first) sticks out and lies open beside the pile, its top
 * stores as the track list. A tap on it opens the month in the overview.
 */
export function MonthTapes({rows, year, currency, categories, onOpenMonth}: Props) {
  const tapes = useMemo(() => monthTapes(rows, year, categories), [rows, year, categories]);
  const [picked, setPicked] = useState<string | null>(null);
  const open = tapes.find(tape => tape.month === picked) ?? tapes.at(-1);
  if (!open) return null;
  const dearest = Math.max(...tapes.map(tape => tape.total));
  return (
    <figure className="month-tapes">
      <figcaption>{year} on tape, the dearer the month the thicker</figcaption>
      <div className="tape-pile">
        {[...tapes].reverse().map(tape => (
          <button
            key={tape.month}
            type="button"
            className="tape-spine"
            aria-pressed={tape === open}
            aria-label={`${monthName(tape.month)}, ${money(tape.total, currency)}`}
            style={{
              ...colourStyle(groupColour(tape.groups[0]?.key ?? null)),
              height: Math.max(THINNEST, (THICKEST * tape.total) / dearest),
            }}
            onClick={() => setPicked(tape.month)}
          >
            <span>{monthName(tape.month)}</span>
            <span className="tape-spine-total">{money(tape.total, currency)}</span>
          </button>
        ))}
      </div>
      <div key={open.month} className="tape-open">
        <button
          type="button"
          className="tape-case"
          aria-label={`Open ${periodLabel(open.month, 'month')} in the overview`}
          title="Open this month in the overview"
          onClick={() => onOpenMonth(open.month)}
        >
          <Cassette tape={open} share={open.total / dearest} currency={currency} />
        </button>
        <ol className="tape-tracks" aria-label={`Top stores of ${monthName(open.month)}`}>
          {open.stores.map(store => (
            <li key={store.key}>
              <Name>{store.name}</Name>
              <span>{money(store.spend, currency)}</span>
            </li>
          ))}
        </ol>
      </div>
    </figure>
  );
}
