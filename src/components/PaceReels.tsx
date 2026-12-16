import {useState} from 'react';
import type {Grain} from '../periods';
import {type Pace, timeAndMoney} from '../report';
import {counter} from '../keypad';
import {Readout} from './Digits';

interface Props {
  pace: Pace;
  ongoing: boolean;
  grain: Grain;
  currency: string;
}

/** A tape deck, drawn 232 by 136: the two reels' centres, almost touching as on a real one, and how thin and how thick
 * the tape on one can be. */
const WIDTH = 232;
const MONEY_REEL = 62;
const TIME_REEL = WIDTH - MONEY_REEL;
const REEL_Y = 54;
const RIM = 52;
const EMPTY = 19;
const FULL = 47;
/** Between two turns of the tape. */
const TURN = 2.4;
/** A wheel's three spokes, and the windows between them. */
const SPOKES = [90, 210, 330];
const WINDOWS = [30, 150, 270];
/** The left side's roller (the right one's is the same, mirrored): the tape goes round it, then straight to the heads. */
const ROLLER = {x: 20, y: 117, radius: 5};
const TAPE_Y = ROLLER.y + ROLLER.radius;

const percent = (share: number) => `${Math.round(share * 100)}%`;

const tapeRadius = (share: number) => EMPTY + (FULL - EMPTY) * Math.min(1, Math.max(0, share));

/** A point at an angle (in degrees, clockwise from the right) and a distance from a reel's centre. */
function point(angle: number, radius: number) {
  const turned = (angle * Math.PI) / 180;
  return `${(radius * Math.cos(turned)).toFixed(2)} ${(radius * Math.sin(turned)).toFixed(2)}`;
}

/** A window between two spokes of a reel, its middle at this angle and its corners round: the spokes are as wide at the
 * rim as at the hub. */
function windowPath(middle: number) {
  const [inner, outer, spoke, corner] = [15.5, 48, 3.4, 4];
  const [from, to] = [middle - 60, middle + 60];
  const degrees = (sine: number) => (Math.asin(sine) * 180) / Math.PI;
  // Where a corner's circle touches the rim and the hub, as an angle from the spoke, and the spoke, as a distance.
  const [atRim, atHub] = [(spoke + corner) / (outer - corner), (spoke + corner) / (inner + corner)].map(degrees);
  const [far, near] = [outer - corner, inner + corner].map(distance =>
    Math.sqrt(distance ** 2 - (spoke + corner) ** 2),
  );
  /** A point of a spoke's edge, at a distance from the hub's centre along it. */
  const edge = (angle: number, along: number, side: number) =>
    point(angle + side * degrees(spoke / Math.hypot(along, spoke)), Math.hypot(along, spoke));
  const turn = `A${corner} ${corner} 0 0 1 `;
  return [
    `M${point(from + atRim, outer)}`,
    `A${outer} ${outer} 0 0 1 ${point(to - atRim, outer)}`,
    `${turn}${edge(to, far, -1)}L${edge(to, near, -1)}`,
    `${turn}${point(to - atHub, inner)}`,
    `A${inner} ${inner} 0 0 0 ${point(from + atHub, inner)}`,
    `${turn}${edge(from, near, 1)}L${edge(from, far, 1)}`,
    `${turn}${point(from + atRim, outer)}Z`,
  ].join('');
}

/** A reel's wheel: a disc with three windows cut in it. */
const WHEEL = `M${RIM} 0A${RIM} ${RIM} 0 1 1 ${-RIM} 0A${RIM} ${RIM} 0 1 1 ${RIM} 0Z${WINDOWS.map(windowPath).join('')}`;

/** A slice of the tape that catches the light, from the hub to the tape's edge. */
function slicePath(middle: number, half: number, radius: number) {
  return `M0 0L${point(middle - half, radius)}A${radius} ${radius} 0 0 1 ${point(middle + half, radius)}Z`;
}

/** A point on a circle, at an angle in radians. */
const on = ({x, y, radius}: {x: number; y: number; radius: number}, angle: number) =>
  `${(x + radius * Math.cos(angle)).toFixed(2)} ${(y + radius * Math.sin(angle)).toFixed(2)}`;

/** The tape's way from the left reel, down its outer side and round the roller, to the middle of the heads' cover. */
function tapePath(tape: number) {
  // Just inside the tape's edge: the line's own width stays on it.
  const reel = {x: MONEY_REEL, y: REEL_Y, radius: tape - 0.8};
  const [across, down] = [ROLLER.x - reel.x, ROLLER.y - reel.y];
  // Straight along both circles: it touches them at the same angle.
  const touches = Math.atan2(down, across) + Math.acos((reel.radius - ROLLER.radius) / Math.hypot(across, down));
  return (
    `M${on(reel, touches)}L${on(ROLLER, touches)}` +
    `A${ROLLER.radius} ${ROLLER.radius} 0 0 0 ${ROLLER.x} ${TAPE_Y}H${WIDTH / 2}`
  );
}

/** One side of the tape's way, with its roller. */
function TapeSide({share}: {share: number}) {
  return (
    <>
      <path className="reel-path" d={tapePath(tapeRadius(share))} />
      <circle className="reel-roller" cx={ROLLER.x} cy={ROLLER.y} r={ROLLER.radius - 0.6} />
    </>
  );
}

/** A reel: the tape wound on it as far as the share says, seen through its wheel's three windows, and its hub, bolted
 * at the spokes, on the deck's three-toothed spindle. */
function Reel({at, share, className}: {at: number; share: number; className: string}) {
  const tape = tapeRadius(share);
  const turns = Array.from({length: Math.floor((tape - EMPTY) / TURN)}, (_value, index) => EMPTY + index * TURN);
  return (
    <g transform={`translate(${at} ${REEL_Y})`}>
      <g className={`reel ${className}`}>
        <circle className="reel-tape" r={tape} />
        {turns.map(radius => (
          <circle key={radius} className="reel-turn" r={radius} />
        ))}
        {[-52, 128].flatMap(middle =>
          [27, 18, 9].map(half => (
            <path key={`${middle} ${half}`} className="reel-sheen" d={slicePath(middle, half, tape)} />
          )),
        )}
        <circle className="reel-edge" r={tape - 1} />
        <g className="reel-wheel">
          <path className="reel-disc" d={WHEEL} />
          {SPOKES.map(angle => (
            <circle key={angle} className="reel-bolt" r="1.2" transform={`translate(${point(angle, 11.6)})`} />
          ))}
          <circle className="reel-hole" r="7.4" />
          {WINDOWS.map(angle => (
            <path key={angle} className="reel-tooth" d={`M0 0L${point(angle, 5.6)}`} />
          ))}
          <circle className="reel-spindle" r="3.4" />
          <circle className="reel-centre" r="1.1" />
        </g>
      </g>
    </g>
  );
}

/**
 * Time against money as a tape deck's two reels: on the left, how much of a usual period was spent (blue, orange past
 * it), on the right, how much of the period has gone (white). More tape on the left than on the right: spending faster
 * than the period goes. Under them, the deck's counters give both in percent, the day and the days left: the amounts are
 * in the figures above. A tap rolls the reels over each other for a moment, to compare them, then apart again.
 */
export function PaceReels(props: Props) {
  const [meeting, setMeeting] = useState(false);
  const {whole, timeShare, moneyShare, left, word, time} = timeAndMoney(
    props.pace,
    props.ongoing,
    props.grain,
    props.currency,
  );
  if (!whole) return null;
  const gone = `${props.pace.days - left} of ${props.pace.days} days`;
  const spentWords = `${percent(moneyShare)} of a usual ${word}`;
  return (
    <figure className="reels">
      <button
        type="button"
        className={`reel-deck${meeting ? ' is-meeting' : ''}`}
        aria-label={`Spent: ${spentWords}. ${time.label}: ${percent(timeShare)}, ${gone}`}
        title="Lay the reels over each other"
        onClick={() => setMeeting(true)}
        // The reels and what is around them move for the same time: the first to end ends them all.
        onAnimationEnd={() => setMeeting(false)}
      >
        <svg viewBox={`0 0 ${WIDTH} 136`} aria-hidden="true">
          {/* The metal of the wheels and the heads' cover, lit from above. */}
          <linearGradient id="reel-metal" x1="0" y1="0" x2="0" y2="1">
            <stop className="reel-metal-top" offset="0" />
            <stop className="reel-metal-bottom" offset="1" />
          </linearGradient>
          <g className="reel-run">
            <TapeSide share={moneyShare} />
            <g transform={`translate(${WIDTH} 0) scale(-1 1)`}>
              <TapeSide share={timeShare} />
            </g>
          </g>
          <Reel at={MONEY_REEL} share={moneyShare} className={moneyShare > 1 ? 'is-money is-over' : 'is-money'} />
          <Reel at={TIME_REEL} share={timeShare} className="is-time" />
          {/* The heads, under their cover: its two screws, and the light of the one that reads. */}
          <g className="reel-run" transform={`translate(${WIDTH / 2} ${TAPE_Y})`}>
            <rect className="reel-cover" x="-36" y="-11.5" width="72" height="23" rx="11.5" />
            <circle className="reel-bolt" cx="-25" r="1.2" />
            <circle className="reel-bolt" cx="25" r="1.2" />
            <path className="reel-light" d="M0 -4.5v9" />
          </g>
        </svg>
      </button>
      {/* The deck's counters. The button above says the same in words, for a screen reader. */}
      <figcaption className="reel-counters" aria-hidden="true">
        <Readout label="% of usual" value={counter(moneyShare * 100)} />
        <Readout label="Day" value={counter(props.pace.days - left)} />
        <Readout label="Days left" value={counter(left)} />
        <Readout label={`% of ${word}`} value={counter(timeShare * 100)} />
      </figcaption>
    </figure>
  );
}
