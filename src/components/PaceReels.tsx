import {useState} from 'react';
import type {Grain} from '../periods';
import {compactMoney, money} from '../format';
import {type Pace, timeAndMoney} from '../report';
import {counter} from '../keypad';
import {Readout} from './Digits';

interface Props {
  pace: Pace;
  ongoing: boolean;
  grain: Grain;
  currency: string;
}

/** A tape deck, drawn 244 by 126: the two reels' centres, close together as on a real one, and how thin and how thick
 * the tape on one can be. */
const WIDTH = 244;
const HEIGHT = 126;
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
/** The left side's roller, under its reel's centre so the tape never swings outside (the right one's is the same,
 * mirrored): the tape goes round it, then straight under the head. */
const ROLLER = {x: MONEY_REEL, y: 117, radius: 5};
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

/** The tape's way from the left reel, down its outer side and round the roller, to the head. */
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

/** How far each side of a window's middle the usual mark goes, in degrees. */
const MARK = 13;

/** A reel: the tape wound on it as far as the share says, seen through its wheel's three windows, and its hub, bolted
 * at the spokes, on the deck's three-toothed spindle. `usual`: the share it usually has by now, a short mark in each
 * window; the tape past it is orange. */
function Reel({at, share, usual, className}: {at: number; share: number; usual?: number; className: string}) {
  const tape = tapeRadius(share);
  const mark = usual === undefined ? null : tapeRadius(usual);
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
        {mark !== null && (
          <>
            {tape > mark && <circle className="reel-past" r={(tape + mark) / 2} strokeWidth={tape - mark} />}
            {WINDOWS.map(middle => (
              <path
                key={middle}
                className="reel-usual"
                d={`M${point(middle - MARK, mark)}A${mark} ${mark} 0 0 1 ${point(middle + MARK, mark)}`}
              />
            ))}
          </>
        )}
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

/** The amount on the head's plate: "€640", or "€12.6K" when the whole of it would not fit. */
function plateMoney(amount: number, currency: string) {
  const whole = money(amount, currency);
  return whole.length > '€9,999'.length ? compactMoney(amount, currency) : whole;
}

/** The deck's head: a small plate resting on the tape, with how far from usual the spending is (orange when over). */
function Head({over, currency}: {over: number; currency: string}) {
  const same = Math.abs(over) < 1;
  const sign = same ? '' : over > 0 ? '+' : '−';
  const amount = sign + plateMoney(same ? 0 : Math.abs(over), currency);
  const looks = ['reel-amount', over >= 1 && 'is-over', amount.length > '+€9,999'.length && 'is-long'];
  return (
    <g className="reel-run" transform={`translate(${WIDTH / 2} ${TAPE_Y - 0.6})`}>
      <text className="reel-label" y="-18.6">
        vs usual
      </text>
      <path
        className="reel-head"
        d="M-19 -12.2Q-19 -14.2 -17 -14.2H17Q19 -14.2 19 -12.2V-3.2Q19 0 15.8 0H-15.8Q-19 0 -19 -3.2Z"
      />
      <text className={looks.filter(Boolean).join(' ')} y="-3.9">
        {amount}
      </text>
    </g>
  );
}

/**
 * Time against money as a tape deck's two reels: on the left, how much of a usual period was spent (blue), with a mark
 * for what usually is by the same day, the tape past it orange (all of it past a whole usual period); on the right, how
 * much of the period has gone (white). Between them, on the head, how far from usual the spending is, in money. Under each
 * its counter, in percent, and the days left between them. A tap rolls the reels over each other for a moment, to compare
 * them, then apart again.
 */
export function PaceReels(props: Props) {
  const [meeting, setMeeting] = useState(false);
  const {spent, whole, usualByNow, timeShare, moneyShare, left, word, time} = timeAndMoney(
    props.pace,
    props.ongoing,
    props.grain,
    props.currency,
  );
  if (!whole) return null;
  const gone = `${props.pace.days - left} of ${props.pace.days} days`;
  const spentWords = `${percent(moneyShare)} of a usual ${word}`;
  const over = spent - usualByNow;
  // A period that is over compares whole; a year's days have no number worth saying.
  const day = props.grain === 'year' ? 'today' : `day ${props.pace.days - left}`;
  const usualWords = props.ongoing ? `usual by ${day}` : `a usual ${word}`;
  const overWords =
    Math.abs(over) < 1
      ? `As much as ${usualWords}`
      : `${money(Math.abs(over), props.currency)} ${over > 0 ? 'more' : 'less'} than ${usualWords}`;
  return (
    <figure className="reels">
      <button
        type="button"
        className={`reel-deck${meeting ? ' is-meeting' : ''}`}
        aria-label={`Spent: ${spentWords}, ${overWords}. ${time.label}: ${percent(timeShare)}, ${gone}`}
        title={`${overWords}. Click to lay the reels over each other`}
        onClick={() => setMeeting(true)}
        // The reels and what is around them move for the same time: the first to end ends them all.
        onAnimationEnd={() => setMeeting(false)}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
          {/* The metal of the wheels and the head, lit from above. */}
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
          <Reel
            at={MONEY_REEL}
            share={moneyShare}
            usual={usualByNow / whole}
            className={moneyShare > 1 ? 'is-money is-over' : 'is-money'}
          />
          <Reel at={TIME_REEL} share={timeShare} className="is-time" />
          <Head over={over} currency={props.currency} />
        </svg>
      </button>
      {/* The deck's counters. The button above says the same in words, for a screen reader. */}
      <figcaption className="reel-counters" aria-hidden="true">
        <Readout label="Spent, % of usual" value={counter(moneyShare * 100)} />
        <Readout label="Days left" value={counter(left)} />
        <Readout label={`${word} gone, %`} value={counter(timeShare * 100)} />
      </figcaption>
    </figure>
  );
}
