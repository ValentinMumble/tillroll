import {money} from '../format';
import {dayLabel, today} from '../periods';
import {givenTitle} from '../rowPicks';
import type {Row} from '../rows';
import {WithNames} from './Name';

interface Props {
  row: Row;
  /** The money in that gave each payment back (see givenBack). */
  givenBack: Map<string, Row[]>;
  /** Opens the payment's sheet, which lists what gave it back. */
  onOpen: () => void;
  /** Shows the payment a money in pays back or refunds among the payments around it. */
  onShowPaid: () => void;
}

/**
 * What refunds and paybacks change, as tags after the store: money in names the payment it gives back, by its label
 * when it has one ("refund of 3 Aug", "refund of Amazon, 19 Oct", "pays back Lisbon, 22 Sept"), and shows that
 * payment among the ones around it,
 * or says none was found ("refund"); a payment says it came back ("paid back", "refunded", "partly paid back": its net
 * is under its amount, the sheet lists how much each gave back), names who gave it back on hover, and opens its sheet. The payment list and the overview's latest payments show
 * the same tags.
 */
export function RefundTags({row, givenBack, onOpen, onShowPaid}: Props) {
  const day = (date: string) => dayLabel(date, date.slice(0, 4) !== today().slice(0, 4));
  const credits = givenBack.get(row.id) ?? [];
  const paidBack = credits.some(credit => credit.refundOf?.byHand);
  return (
    <>
      {row.refundOf && (
        <button
          type="button"
          className="tag is-refund"
          title={`See the payment at ${row.refundOf.store} among the ones around it${
            row.beyond > 0
              ? `\n${money(row.beyond, row.currency, true)} more than was left of it: that lowers this month's spending`
              : ''
          }`}
          onClick={event => {
            // The row's own tap opens its sheet: this one shows the payment instead.
            event.stopPropagation();
            onShowPaid();
          }}
        >
          {/* A refund that does not name its shop (a card refund named after the holder) says which it is. */}
          <WithNames
            text={
              row.refundOf.byHand
                ? `pays back ${row.refundOf.name}, ${day(row.refundOf.date)}`
                : `refund of ${row.refundOf.name === row.store ? '' : `${row.refundOf.name}, `}${day(row.refundOf.date)}`
            }
            names={[row.refundOf.name]}
          />
        </button>
      )}
      {row.refund && !row.refundOf && (
        <span
          className="tag is-refund"
          title="No payment found for it: it lowers the spending of its own week and month"
        >
          refund
        </span>
      )}
      {row.refunded > 0 && (
        <button
          type="button"
          className="tag is-refund"
          title={`${givenTitle(credits)} ${credits
            .map(credit => `${credit.store}, ${day(credit.date)}, ${money(credit.amount, credit.currency, true)}`)
            .join('; ')}`}
          onClick={event => {
            // The row's own tap opens the sheet too: once is enough.
            event.stopPropagation();
            onOpen();
          }}
        >
          {`${row.spend === 0 ? '' : 'partly '}${paidBack ? 'paid back' : 'refunded'}`}
        </button>
      )}
    </>
  );
}
