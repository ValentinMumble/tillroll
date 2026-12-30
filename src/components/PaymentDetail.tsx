import {money} from '../format';
import {dayLabel, today} from '../periods';
import {partlyGivenBack} from '../rowPicks';
import {seenTimeOf} from '../moments';
import type {Row} from '../rows';

/** Under a payment sheet's title, on one line: its day and time, its amount (and what it still costs when partly given back). */
export function PaymentDetail({row}: {row: Row}) {
  return (
    <>
      {dayLabel(row.date, row.date.slice(0, 4) !== today().slice(0, 4))}
      {row.time ? `, ${row.time}` : seenTimeOf(row) ? `, ~${seenTimeOf(row)}` : ''} ·{' '}
      {money(row.amount, row.currency, true)}
      {partlyGivenBack(row) ? ` · ${money(row.spend, row.currency, true)} net` : ''}
    </>
  );
}
