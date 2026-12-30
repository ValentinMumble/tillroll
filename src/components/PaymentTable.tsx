import {type CSSProperties, Fragment, useContext} from 'react';
import {type Categories, colourStyle} from '../categories';
import {onPhone, opensCategory} from '../device';
import {money} from '../format';
import {FreshPayments} from '../freshPayments';
import {dayLabel, recentDayLabel} from '../periods';
import {isIncoming, isUnsure, partlyGivenBack, ringShare, totalsByDay} from '../rowPicks';
import type {Row} from '../rows';
import {seenTimeOf} from '../moments';
import type {CategoryKey, Labels} from '../types';
import {BankBadge} from './BankBadge';
import {Name} from './Name';
import {SuggestedCategory} from './OrderSuggestion';
import {PaymentLabels} from './PaymentLabels';
import {PaymentOrder} from './PaymentOrder';
import {PaymentTime} from './PaymentTime';
import {RefundTags} from './RefundTags';
import {Ring} from './Ring';
import {WebSearch} from './WebSearch';

/** What every row needs, whatever its payment. */
interface Shared {
  categories: Categories;
  /** By date, the list reads like a bank statement: a heading per day, with what went out that day. */
  byDay: boolean;
  /** The payments come from more than one bank: each shows its bank's letter. */
  showBanks: boolean;
  /** The money in that gave each payment back, refunds and paybacks, for their tags. */
  given: Map<string, Row[]>;
  labelNames: string[];
  onLabels: (changes: Labels) => void;
  onFocusLabel: (label: string) => void;
  onCategorize: (rows: Row[], category: CategoryKey | null, scope: string) => void;
  onOpenStore: (store: {key: string; name: string}) => void;
  /** Opens the category sheet on a payment. */
  onSheet: (row: Row) => void;
  /** Ticks or unticks a payment; with shift, the whole run from the last one ticked. */
  onPick: (row: Row, run: boolean) => void;
  /** Shows every payment around a day; none when the list already shows them all. */
  onContext?: (date: string) => void;
  /** Shows every payment around the one a money in pays back or refunds. */
  onShowPaid: (credit: Row) => void;
}

interface Props extends Shared {
  /** The payments listed, and the ones drawn so far. */
  visible: Row[];
  page: Row[];
  /** The period's rows, for the years it covers. */
  rows: Row[];
  picked: Set<string>;
  /** In context: the payments marked. */
  marked: Set<string> | null;
  /** The list of what the period's money in adds up. */
  onlyMoneyIn: boolean;
  /** Under the money in, a sale put in a category: it has a part of its own. */
  isApart: (row: Row) => boolean;
}

/** The payments, a heading a day when they are by date. */
export function PaymentTable({visible, page, rows, picked, marked, onlyMoneyIn, isApart, ...shared}: Props) {
  const {categories, byDay, onContext} = shared;
  const fresh = useContext(FreshPayments);
  // The payments the last fetch brought in, in the table's order: each fades in a little after the one above.
  const freshOrder = new Map(page.filter(row => fresh.has(row.id)).map((row, index) => [row.id, index]));
  // A time column only when some payments listed have a time (statements and Revolut give one, see revolutMoment):
  // over the whole list, not only the rows drawn, so it never appears while the list scrolls.
  const withTimes = visible.some(row => row.time || seenTimeOf(row));
  // Dates carry their year when the list covers more than one (all time, a label, the context of a day): the period's
  // years, not only the ones a search or a filter leaves, so one match over all time still says its year. A week, a
  // month or a year has its year in the period picker already.
  const withYears = new Set([...rows, ...visible].map(row => row.date.slice(0, 4))).size > 1;
  const dayTotals = totalsByDay(visible);
  // A day of the sales apart is another one than the same day of the money in.
  const dayOf = (row: Row) => (isApart(row) ? `sold-${row.date}` : row.date);
  const dayCounts = new Map<string, number>();
  // What each day spent by category, for the strip of colours beside its heading.
  const dayParts = new Map<string, Map<CategoryKey, number>>();
  for (const row of visible) {
    dayCounts.set(dayOf(row), (dayCounts.get(dayOf(row)) ?? 0) + 1);
    if (row.spend > 0) {
      const parts = dayParts.get(row.date) ?? new Map<CategoryKey, number>();
      parts.set(row.category, (parts.get(row.category) ?? 0) + row.spend);
      dayParts.set(row.date, parts);
    }
  }
  const columns = !byDay || withTimes ? 4 : 3;
  const sold = visible.filter(isApart);

  return (
    <table>
      {/* Fixed column widths, so the payments coming in as the list scrolls never move the columns. */}
      <colgroup>
        <col className="col-pick" />
        {(!byDay || withTimes) && (
          <col
            className={`col-day${!byDay && withYears ? ' with-year' : ''}${!byDay && withTimes ? ' with-time' : ''}`}
          />
        )}
        <col />
        <col className="col-category" />
        <col className="col-amount" />
      </colgroup>
      <thead className="visually-hidden">
        <tr>
          <th>Pick</th>
          {(!byDay || withTimes) && <th>{byDay ? 'Time' : 'Day'}</th>}
          <th>Store</th>
          <th>Category</th>
          <th>Amount</th>
        </tr>
      </thead>
      <tbody>
        {page.map((row, index) => {
          // A day with one payment already shows its amount on the row.
          // The money in list's own days have none: they are in no day's spending.
          const hasDayTotal = (dayCounts.get(dayOf(row)) ?? 0) > 1 && (!onlyMoneyIn || marked !== null || row.counts);
          const dayTotal = hasDayTotal ? dayTotals.get(row.date) : undefined;
          const before = page[index - 1];
          return (
            // By payment, not by line: a label being typed stays open when payments come in above it.
            <Fragment key={row.id}>
              {isApart(row) && !(before && isApart(before)) && <SoldHeading sold={sold} columns={columns} />}
              {byDay && !(before && dayOf(before) === dayOf(row)) && (
                <DayHeading
                  row={row}
                  // A day in both parts is found at its first heading.
                  again={isApart(row) && dayCounts.has(row.date)}
                  columns={columns}
                  withYears={withYears}
                  total={dayTotal}
                  parts={dayParts.get(row.date)}
                  categories={categories}
                  onContext={onContext}
                />
              )}
              <PaymentRow
                {...shared}
                row={row}
                withTimes={withTimes}
                withYears={withYears}
                isPicked={picked.has(row.id)}
                isMatch={marked?.has(row.id) ?? false}
                freshOrder={freshOrder.get(row.id)}
              />
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/** Above the sales, under the money in: what they brought in all. */
function SoldHeading({sold, columns}: {sold: Row[]; columns: number}) {
  return (
    <tr className="day-row part-row">
      <th colSpan={columns} scope="rowgroup">
        Sales <span className="hint">taken off their categories, not in the total above</span>
      </th>
      <td className="payment-amount is-in">
        {money(
          sold.reduce((sum, sale) => sum + sale.amount, 0),
          sold[0].currency,
          true,
        )}
      </td>
    </tr>
  );
}

interface DayProps {
  /** The day's first payment listed. */
  row: Row;
  /** The day has a heading above already. */
  again: boolean;
  columns: number;
  withYears: boolean;
  /** What went out that day, with more than one payment. */
  total: number | undefined;
  /** What it spent by category, for the strip of colours. */
  parts: Map<CategoryKey, number> | undefined;
  categories: Categories;
  onContext?: (date: string) => void;
}

function DayHeading({row, again, columns, withYears, total, parts, categories, onContext}: DayProps) {
  return (
    <tr
      // A day in both parts is found at its first heading.
      id={again ? undefined : `payments-day-${row.date}`}
      className="day-row"
    >
      <th colSpan={columns} scope="rowgroup">
        {recentDayLabel(row.date, withYears)}
        {parts && (
          <span className="day-strip" aria-hidden="true">
            {[...parts]
              .sort((first, second) => second[1] - first[1])
              .map(([key, value]) => (
                <span key={key} style={{...colourStyle(categories.colours[key]), flexGrow: value}} />
              ))}
          </span>
        )}
        {onContext && (
          <button
            type="button"
            className="link-button day-context"
            aria-label={`See every payment around ${dayLabel(row.date, true)}`}
            onClick={() => onContext(row.date)}
          >
            See in context
          </button>
        )}
      </th>
      <td className={`payment-amount${(total ?? 0) > 0 ? ' is-in' : ''}`}>
        {total ? money(total, row.currency, true) : ''}
      </td>
    </tr>
  );
}

interface RowProps extends Shared {
  row: Row;
  withTimes: boolean;
  withYears: boolean;
  isPicked: boolean;
  isMatch: boolean;
  /** Its place among the payments the last fetch brought in, which fade in one after the other. */
  freshOrder: number | undefined;
}

function PaymentRow({
  row,
  withTimes,
  withYears,
  isPicked,
  isMatch,
  freshOrder,
  categories,
  byDay,
  showBanks,
  given,
  labelNames,
  onLabels,
  onFocusLabel,
  onCategorize,
  onOpenStore,
  onSheet,
  onPick,
  onContext,
  onShowPaid,
}: RowProps) {
  const category = categories.byKey[row.category];
  return (
    <tr
      className={`${(row.counts && row.spend !== 0) || isIncoming(row) ? '' : 'is-muted'}${isPicked ? ' is-picked' : ''}${isMatch ? ' is-match' : ''}${row.pending ? ' is-pending' : ''}${freshOrder !== undefined ? ' is-new' : ''}${partlyGivenBack(row) ? ' has-net' : ''}`}
      style={freshOrder !== undefined ? ({'--order': freshOrder} as CSSProperties) : undefined}
      onClick={event => {
        if (opensCategory(event)) onSheet(row);
      }}
    >
      <td className="payment-pick">
        <input
          type="checkbox"
          aria-label={`Tick ${row.store}, ${dayLabel(row.date)}`}
          checked={isPicked}
          readOnly
          onClick={event => onPick(row, event.shiftKey)}
        />
      </td>
      {!byDay && (
        <td className={`payment-day${withYears ? ' with-year' : ''}`}>
          {/* Sorted by amount or store, there are no day headings: the date opens the context. */}
          {onContext ? (
            <button
              type="button"
              className="payment-day-link"
              title="See every payment around this day"
              onClick={() => onContext(row.date)}
            >
              {dayLabel(row.date, withYears)}
            </button>
          ) : (
            dayLabel(row.date, withYears)
          )}
          {(row.time || seenTimeOf(row)) && (
            <span className="payment-time">
              {' '}
              <PaymentTime row={row} />
            </span>
          )}
        </td>
      )}
      {byDay && withTimes && (
        <td className="payment-day">
          <PaymentTime row={row} />
        </td>
      )}
      <td className="payment-store">
        {showBanks && <BankBadge bank={row.bank} />}
        <button
          type="button"
          className="payment-store-name"
          title={`${row.description}\nRename ${row.store} or change its category`}
          // On a phone a tap anywhere on a payment opens its sheet, its name too: the sheet holds all.
          onClick={() => (onPhone() ? onSheet(row) : onOpenStore({key: row.storeKey, name: row.store}))}
        >
          <Name>{row.store}</Name>
        </button>
        <WebSearch name={row.store} />
        {/* The tags and labels: after the name, or on a phone's second line, after the category. */}
        <span className="payment-extras">
          <PaymentOrder row={row} />
          <SuggestedCategory
            row={row}
            categories={categories}
            onPick={category => onCategorize([row], category, 'payment')}
          />
          {row.pending && <span className="tag is-pending">pending</span>}
          {row.viaPayPal && (
            <span
              className="tag"
              title="It paid a PayPal purchase, which counts at its shop: a move between your accounts"
            >
              via PayPal
            </span>
          )}
          {isUnsure(row) && <span className="tag is-check">to check</span>}
          <RefundTags row={row} givenBack={given} onOpen={() => onSheet(row)} onShowPaid={() => onShowPaid(row)} />
          <PaymentLabels row={row} names={labelNames} onLabels={onLabels} onFocusLabel={onFocusLabel} />
        </span>
      </td>
      <td className="payment-category">
        <button
          type="button"
          className={`category-button${row.basis === 'picked' ? '' : ' is-auto'}${isUnsure(row) ? ' is-unsure' : ''}`}
          aria-label={`Category of this payment at ${row.store}: ${category?.label}${
            row.basis === 'picked' ? '' : isUnsure(row) ? ' (a guess, to check)' : ' (automatic)'
          }. Change it`}
          style={colourStyle(categories.colours[row.category])}
          onClick={() => onSheet(row)}
        >
          <Ring icon={category?.icon} share={ringShare(row.amount)} className="category-button-icon" />
          <span className="category-button-label">{category?.label}</span>
          {row.ownCategory && (
            <span className="own-mark" title="Picked for this payment only">
              •
            </span>
          )}
          {/* On a phone a pending payment says so here, under its store, instead of a tag. */}
          {row.pending && <span className="category-button-pending"> · pending</span>}
        </button>
      </td>
      <td className={`payment-amount${row.amount > 0 ? ' is-in' : ''}`}>
        {money(row.amount, row.currency, true)}
        {partlyGivenBack(row) && <span className="payment-net">{money(row.spend, row.currency, true)} net</span>}
      </td>
    </tr>
  );
}
