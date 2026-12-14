import {seenTimeOf, type Row} from '../rows';

/**
 * A payment's time, else, when the bank gives none, when the sync first saw it that day: "~15:05", which it was paid
 * before.
 */
export function PaymentTime({row}: {row: Pick<Row, 'date' | 'time' | 'seenAt'>}) {
  if (row.time) return <>{row.time}</>;
  const seen = seenTimeOf(row);
  return seen ? <span title="The bank gives no time: Tillroll's sync first saw it then">~{seen}</span> : null;
}
