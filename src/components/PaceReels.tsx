import type {Grain} from '../periods';
import {type Pace, timeAndMoney} from '../report';

interface Props {
  pace: Pace;
  ongoing: boolean;
  grain: Grain;
  currency: string;
}

/** A tape deck, drawn 330 by 126: the two reels' centres, and how thin and how thick the tape on one can be. */
const MONEY_REEL = 70;
const TIME_REEL = 260;
const REEL_Y = 56;
const HUB = 12;
const EMPTY = 15;
const FULL = 46;
/** Between two turns of the tape. */
const TURN = 2.6;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** A reel: its rim, the tape wound on it as far as the share says, its hub and three spokes. */
function Reel({at, share, className}: {at: number; share: number; className: string}) {
  const tape = EMPTY + (FULL - EMPTY) * Math.min(1, Math.max(0, share));
  const turns = Array.from({length: Math.floor((tape - EMPTY) / TURN)}, (_value, index) => EMPTY + index * TURN);
  return (
    <g className={`reel ${className}`}>
      <circle className="reel-rim" cx={at} cy={REEL_Y} r={FULL + 3} />
      {turns.map(radius => (
        <circle key={radius} className="reel-turn" cx={at} cy={REEL_Y} r={radius} />
      ))}
      <circle className="reel-tape" cx={at} cy={REEL_Y} r={tape} />
      <circle className="reel-hub" cx={at} cy={REEL_Y} r={HUB} />
      {[90, 210, 330].map(angle => {
        const turned = (angle * Math.PI) / 180;
        return (
          <line
            key={angle}
            className="reel-hub"
            x1={at}
            y1={REEL_Y}
            x2={at + (HUB - 1) * Math.cos(turned)}
            y2={REEL_Y + (HUB - 1) * Math.sin(turned)}
          />
        );
      })}
    </g>
  );
}

/**
 * Time against money as a tape deck's two reels: on the left, how much of a usual period was spent (blue, orange past
 * it), on the right, how much of the period has gone (white). More tape on the left than on the right: spending faster
 * than the period goes. Each is named under it in a few words: the amounts are in the figures above.
 */
export function PaceReels(props: Props) {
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
    <figure
      className="reels"
      role="img"
      aria-label={`Spent: ${spentWords}. ${time.label}: ${percent(timeShare)}, ${gone}`}
    >
      <svg viewBox="0 0 330 126" aria-hidden="true">
        <Reel at={MONEY_REEL} share={moneyShare} className={moneyShare > 1 ? 'is-money is-over' : 'is-money'} />
        <Reel at={TIME_REEL} share={timeShare} className="is-time" />
        <path className="reel-path" d="M32 88 L118 116 H212 L298 88" />
        <circle className="reel-hub" cx="118" cy="114" r="4" />
        <circle className="reel-hub" cx="212" cy="114" r="4" />
        <rect className="reel-hub" x="151" y="104" width="28" height="17" rx="2" />
        <path className="reel-head" d="M165 99 l-5 -8 h10 z" />
      </svg>
      <figcaption className="reel-words">
        <span>
          <strong>{percent(moneyShare)}</strong> of a usual {word}
        </span>
        <span>
          <strong>{percent(timeShare)}</strong> · {gone}
        </span>
      </figcaption>
    </figure>
  );
}
