import {seenTimeOf} from '../moments';
import type {Row} from '../rows';

/**
 * A payment's time, else, when the bank gives none, when the sync first saw it that day: "~15:05", which it was paid
 * before. Its ~ stays out of the way in a column of times, so their digits line up.
 */
export function PaymentTime({row}: {row: Pick<Row, 'date' | 'time' | 'seenAt'>}) {
  if (row.time) return <>{row.time}</>;
  const seen = seenTimeOf(row);
  if (!seen) return null;
  return (
    <span className="seen-time" title="The bank gives no time: Tillroll's sync first saw it then">
      <span className="seen-about">~</span>
      {seen}
    </span>
  );
}
