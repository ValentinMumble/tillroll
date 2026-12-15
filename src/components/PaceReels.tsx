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

/** A tape deck, drawn 330 by 132: the two reels' centres, and how thin and how thick the tape on one can be. */
const MONEY_REEL = 70;
const TIME_REEL = 260;
const REEL_Y = 54;
const RIM = 52;
const EMPTY = 19;
const FULL = 47;
/** Between two turns of the tape. */
const TURN = 4;
/** The rollers that guide the tape to the head, at the same distance from each side. */
const ROLLER = {x: 118, y: 119, radius: 5};

const percent = (share: number) => `${Math.round(share * 100)}%`;

const tapeRadius = (share: number) => EMPTY + (FULL - EMPTY) * Math.min(1, Math.max(0, share));

/** A point at an angle (in degrees, clockwise from the right) and a distance from a reel's centre. */
function point(angle: number, radius: number) {
  const turned = (angle * Math.PI) / 180;
  return `${(radius * Math.cos(turned)).toFixed(2)} ${(radius * Math.sin(turned)).toFixed(2)}`;
}

/** A window between two spokes of a reel, its middle at this angle: the spokes are as wide at the rim as at the hub. */
function windowPath(middle: number) {
  const [inner, outer, spoke, corner] = [17, 48, 5, 4];
  const side = (radius: number) => 60 - (Math.asin(spoke / radius) * 180) / Math.PI;
  const round = (radius: number) => (corner / radius) * (180 / Math.PI);
  const [near, far] = [side(inner), side(outer)];
  return [
    `M${point(middle - far + round(outer), outer)}`,
    `A${outer} ${outer} 0 0 1 ${point(middle + far - round(outer), outer)}`,
    `Q${point(middle + far, outer)} ${point(middle + side(outer - corner), outer - corner)}`,
    `L${point(middle + side(inner + 2), inner + 2)}`,
    `Q${point(middle + near, inner)} ${point(middle + near - 6, inner)}`,
    `A${inner} ${inner} 0 0 0 ${point(middle - near + 6, inner)}`,
    `Q${point(middle - near, inner)} ${point(middle - side(inner + 2), inner + 2)}`,
    `L${point(middle - side(outer - corner), outer - corner)}`,
    `Q${point(middle - far, outer)} ${point(middle - far + round(outer), outer)}Z`,
  ].join('');
}

/** A reel's wheel: a disc with three windows cut in it. */
const WHEEL = `M${RIM} 0A${RIM} ${RIM} 0 1 1 ${-RIM} 0A${RIM} ${RIM} 0 1 1 ${RIM} 0Z${[30, 150, 270].map(windowPath).join('')}`;

/** Where the tape leaves the left reel's turns for the roller, straight along both. */
function tapeLeaves(radius: number) {
  const [across, down] = [ROLLER.x - MONEY_REEL, ROLLER.y - REEL_Y];
  const apart = Math.hypot(across, down);
  const angle = Math.atan2(down, across) + Math.acos((radius - ROLLER.radius) / apart);
  return {
    x: MONEY_REEL + radius * Math.cos(angle),
    y: REEL_Y + radius * Math.sin(angle),
    rollerX: ROLLER.x + ROLLER.radius * Math.cos(angle),
    rollerY: ROLLER.y + ROLLER.radius * Math.sin(angle),
  };
}

/** The tape's way from the left reel, under the rollers and through the head, to the right one (the same, mirrored). */
function tapePath(left: number, right: number) {
  const [start, end] = [tapeLeaves(left), tapeLeaves(right)];
  const bottom = ROLLER.y + ROLLER.radius;
  const roll = `A${ROLLER.radius} ${ROLLER.radius} 0 0 0`;
  return (
    `M${start.x} ${start.y}L${start.rollerX} ${start.rollerY}${roll} ${ROLLER.x} ${bottom}H${330 - ROLLER.x}` +
    `${roll} ${330 - end.rollerX} ${end.rollerY}L${330 - end.x} ${end.y}`
  );
}

/** A reel: the tape wound on it as far as the share says, seen through its wheel's three windows, and its slotted hub. */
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
        <g className="reel-wheel">
          <path className="reel-disc" d={WHEEL} />
          <circle className="reel-hole" r="4.5" />
          {[30, 150, 270].map(angle => (
            <path key={angle} className="reel-slot" d={`M0 0L${point(angle, 9)}`} />
          ))}
          <circle className="reel-spindle" r="2.5" />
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
        <svg viewBox="0 0 330 132" aria-hidden="true">
          <path className="reel-run reel-path" d={tapePath(tapeRadius(moneyShare), tapeRadius(timeShare))} />
          <Reel at={MONEY_REEL} share={moneyShare} className={moneyShare > 1 ? 'is-money is-over' : 'is-money'} />
          <Reel at={TIME_REEL} share={timeShare} className="is-time" />
          <g className="reel-run">
            <circle className="reel-roller" cx={ROLLER.x} cy={ROLLER.y} r={ROLLER.radius - 1} />
            <circle className="reel-roller" cx={330 - ROLLER.x} cy={ROLLER.y} r={ROLLER.radius - 1} />
            <path className="reel-head" d="M147 121v-10a3 3 0 0 1 3 -3h30a3 3 0 0 1 3 3v10z" />
            <path className="reel-gap" d="M165 112v9" />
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
