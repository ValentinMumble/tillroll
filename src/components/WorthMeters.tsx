import {type CSSProperties, useEffect, useRef} from 'react';
import {money} from '../format';
import {litLights} from '../worth';
import {BankBadge} from './BankBadge';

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
}

/** The lights of a meter, from the top one down. */
const LIGHTS = Array.from({length: 18}, (_item, index) => 18 - index);

/**
 * The net worth as a row of level meters: a channel per account, the savings first (green lights), then past a thicker
 * line the banks (white ones), each lit against the largest account, with its amount under it and what a savings
 * account grew. The one picked shows beside them (see Savings), as in the Categories mixer.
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
  const largest = Math.max(0, ...meters.map(meter => meter.amount ?? 0));
  const firstBank = meters.findIndex(meter => meter.side === 'bank');
  const list = useRef<HTMLUListElement>(null);
  // On a phone the one picked comes whole into sight: a cut one tapped, or an account just added past the edge.
  useEffect(() => {
    const row = list.current;
    const channel = row?.querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
    if (!row || !channel) return;
    const {left, right} = row.getBoundingClientRect();
    if (channel.left < left) row.scrollLeft -= left - channel.left;
    else if (channel.right > right) row.scrollLeft += channel.right - right;
  }, [picked]);
  return (
    <ul className="mixer worth-meters" ref={list} style={{'--accounts': meters.length} as CSSProperties}>
      {meters.map((meter, index) => {
        const lit = litLights(meter.amount ?? 0, largest, LIGHTS.length);
        const grown = meter.grown !== null && Math.abs(meter.grown) >= 0.5 ? meter.grown : null;
        return (
          <li key={meter.key} className={`is-${meter.side}${index > 0 && index === firstBank ? ' is-next-side' : ''}`}>
            <button
              type="button"
              className="channel"
              aria-pressed={meter.key === picked}
              aria-controls="worth-account"
              onClick={() => onPick(meter.key)}
            >
              <span className="channel-name">{meter.name}</span>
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
      })}
    </ul>
  );
}
