import {type CSSProperties, useEffect, useRef} from 'react';
import {money} from '../format';
import {litLights} from '../worth';
import {BankBadge} from './BankBadge';
import {Name} from './Name';

/** One account of the net worth: a savings account, or a bank's current accounts. */
export interface WorthMeter {
  key: string;
  name: string;
  /** Its bank, for its letter; none when neither its payments nor its name say it. */
  bank: string | null;
  side: 'savings' | 'bank';
  /** What it holds now; null with no value typed yet. */
  amount: number | null;
  /** Worked out from its latest value and the payments since. */
  estimated: boolean;
  /** What a savings account grew beyond what was paid in, when its values tell. */
  grown: number | null;
  /** It holds all its ceiling allows (an LDDS at €12,000): nothing more can be paid in. */
  isFull: boolean;
}

/** The lights of a meter, from the top one down. */
const LIGHTS = Array.from({length: 18}, (_item, index) => 18 - index);

/** The two kinds of money a net worth holds, each in a case of its own. */
const SIDES = [
  {key: 'savings', label: 'Savings'},
  {key: 'bank', label: 'Current accounts'},
] as const;

/**
 * The net worth as level meters, a channel per account, in two cases: the savings (green lights), then the banks'
 * current accounts (white ones), each case under its name and what it holds in all. Every account is lit against the
 * largest of its own case (large savings would leave the current accounts one light each), with its amount under it and
 * what a savings account grew. The one picked shows beside them (see Savings), as in the Categories mixer.
 */
export function WorthMeters({
  meters,
  picked,
  onPick,
  currency,
}: {
  meters: WorthMeter[];
  picked: string;
  onPick: (key: string) => void;
  currency: string;
}) {
  // With one case its total is the net worth's, said above already.
  const hasTotals = new Set(meters.map(meter => meter.side)).size > 1;
  const cases = useRef<HTMLDivElement>(null);
  // On a phone the one picked comes whole into sight: a cut one tapped, or an account just added past the edge.
  useEffect(() => {
    const button = cases.current?.querySelector('[aria-pressed="true"]');
    const row = button?.closest('ul');
    if (!row || !button) return;
    const channel = button.getBoundingClientRect();
    const {left, right} = row.getBoundingClientRect();
    if (channel.left < left) row.scrollLeft -= left - channel.left;
    else if (channel.right > right) row.scrollLeft += channel.right - right;
  }, [picked]);
  return (
    <div className="worth-meters" ref={cases}>
      {SIDES.map(side => {
        const accounts = meters.filter(meter => meter.side === side.key);
        if (accounts.length === 0) return null;
        const total = accounts.reduce((sum, meter) => sum + (meter.amount ?? 0), 0);
        const largest = Math.max(0, ...accounts.map(meter => meter.amount ?? 0));
        return (
          <section
            key={side.key}
            className={`worth-side is-${side.key}`}
            style={{'--accounts': accounts.length} as CSSProperties}
            aria-labelledby={`worth-${side.key}`}
          >
            <header>
              <h3 id={`worth-${side.key}`}>{side.label}</h3>
              {hasTotals && accounts.some(meter => meter.amount !== null) && (
                <span className={total <= -0.5 ? 'is-down-bad' : undefined}>
                  {total <= -0.5 ? '−' : ''}
                  {money(Math.abs(total), currency)}
                </span>
              )}
            </header>
            <ul className="mixer">
              {accounts.map(meter => (
                <Channel
                  key={meter.key}
                  meter={meter}
                  largest={largest}
                  isPicked={meter.key === picked}
                  onPick={onPick}
                  currency={currency}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** An account's channel: its name, its bank's letter, its lights, its amount, whether it is full and what it grew. */
function Channel({
  meter,
  largest,
  isPicked,
  onPick,
  currency,
}: {
  meter: WorthMeter;
  largest: number;
  isPicked: boolean;
  onPick: (key: string) => void;
  currency: string;
}) {
  const lit = litLights(meter.amount ?? 0, largest, LIGHTS.length);
  const grown = meter.grown !== null && Math.abs(meter.grown) >= 0.5 ? meter.grown : null;
  return (
    <li>
      <button
        type="button"
        className="channel"
        aria-pressed={isPicked}
        aria-controls="worth-account"
        onClick={() => onPick(meter.key)}
      >
        <span className="channel-name">
          <Name>{meter.name}</Name>
        </span>
        <span className="worth-bank">{meter.bank && <BankBadge bank={meter.bank} />}</span>
        <span className="worth-lights" aria-hidden="true">
          {LIGHTS.map(light => (
            <i key={light} className={light <= lit ? 'is-lit' : undefined} />
          ))}
        </span>
        {meter.amount === null ? (
          <span className="worth-none">no value</span>
        ) : (
          <span className={`channel-value${meter.amount <= -0.5 ? ' is-down-bad' : ''}`}>
            {meter.estimated ? '≈ ' : ''}
            {meter.amount <= -0.5 ? '−' : ''}
            {money(Math.abs(meter.amount), currency)}
          </span>
        )}
        {meter.isFull && <span className="worth-grown is-up-good">✓ full</span>}
        {grown !== null && (
          <span className={`worth-grown ${grown > 0 ? 'is-up-good' : 'is-down-bad'}`}>
            <span className="visually-hidden">grown </span>
            {grown > 0 ? '+' : '−'}
            {money(Math.abs(grown), currency)}
          </span>
        )}
      </button>
    </li>
  );
}
