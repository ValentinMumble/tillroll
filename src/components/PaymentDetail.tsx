import {bankName} from '../banks';
import {money} from '../format';
import {dayLabel} from '../periods';
import {partlyGivenBack, seenTimeOf, type Row} from '../rows';

/**
 * Under a payment sheet's title: its day and time, its amount (and what it still costs when partly given back), then
 * what the bank writes, with the bank's name, in the system's monospaced type.
 */
export function PaymentDetail({row}: {row: Row}) {
  return (
    <>
      {dayLabel(row.date, true)}
      {row.time ? `, ${row.time}` : seenTimeOf(row) ? `, ~${seenTimeOf(row)}` : ''} ·{' '}
      {money(row.amount, row.currency, true)}
      {partlyGivenBack(row) ? ` · ${money(row.spend, row.currency, true)} net` : ''}
      <span className="sheet-bank-text">
        {bankName(row.bank ?? 'Revolut')}: {row.description}
      </span>
    </>
  );
}
