import {useState} from 'react';
import {money} from '../format';
import {dayLabel} from '../periods';
import {priceChanged, type Subscription} from '../report';
import {type ComingPayment, priceMoved, type YearAhead} from '../yearAhead';
import {Info} from './Info';
import {Name} from './Name';

interface Props {
  subscriptions: Subscription[];
  yearAhead: YearAhead | null;
  currency: string;
  /** Opens one store's dialog (name and category). */
  onOpenStore: (store: {key: string; name: string}) => void;
}

/** A payment of either list: its name, how its price moved, its dates and its amount. */
function PaymentLine({
  item,
  change,
  against,
  isNew = false,
  dates,
  amount,
  currency,
  onOpenStore,
}: {
  item: {storeKey: string; store: string; name: string};
  /** How much the price moved, 0 when it did not for real. */
  change: number;
  /** What the price is compared with, on hover. */
  against: string;
  isNew?: boolean;
  dates: string;
  amount: number;
} & Pick<Props, 'currency' | 'onOpenStore'>) {
  return (
    <li>
      <span className="regular-name">
        <button
          type="button"
          className="payment-store-name"
          title={`Rename ${item.store} or change its category`}
          onClick={() => onOpenStore({key: item.storeKey, name: item.store})}
        >
          <Name>{item.name}</Name>
        </button>
        {isNew && <span className="tag">new</span>}
        {change !== 0 && (
          <span className={`tag ${change > 0 ? 'is-up' : 'is-down'}`} title={against}>
            {change > 0 ? 'up' : 'down'} {money(Math.abs(change), currency, true)}
          </span>
        )}
      </span>
      <span className="regular-dates">{dates}</span>
      <span className="payment-amount">{money(amount, currency, true)}</span>
    </li>
  );
}

/** How much a payment's price moved in a year, 0 when it did not for real or has no year behind it. */
function movedInYear({price, yearAgo}: ComingPayment) {
  const change = yearAgo === null ? 0 : price - yearAgo;
  return priceMoved(change, price) ? change : 0;
}

/** What a year costs: the bills that come once a year, by date, then each regular payment twelve times. */
function YearList({
  yearAhead: {yearly, monthly},
  currency,
  onOpenStore,
}: {yearAhead: YearAhead} & Pick<Props, 'currency' | 'onOpenStore'>) {
  const line = (item: ComingPayment, dates: string) => (
    <PaymentLine
      key={item.key}
      item={item}
      change={movedInYear(item)}
      against={`It was ${money(item.yearAgo ?? 0, currency, true)} a year before`}
      dates={dates}
      amount={item.yearly}
      currency={currency}
      onOpenStore={onOpenStore}
    />
  );
  return (
    <>
      {yearly.length > 0 && (
        <>
          <h3>Once a year</h3>
          <ul>{yearly.map(item => line(item, `next about ${dayLabel(item.next, true)}`))}</ul>
        </>
      )}
      {monthly.length > 0 && (
        <>
          <h3>Every month</h3>
          <ul>{monthly.map(item => line(item, `${money(item.price, currency, true)} a month`))}</ul>
        </>
      )}
    </>
  );
}

/**
 * The regular payments, by month or by year. By month: stores charged about the same each month, what they cost in
 * all, and for each its latest charge, when the next one should come, and whether it is new or its price changed. By
 * year: the bills that come once a year with their next day, then what each regular payment costs a year, with how
 * much its price moved in a year.
 */
export function RegularPayments({subscriptions, yearAhead, currency, onOpenStore}: Props) {
  const [byYear, setByYear] = useState(false);
  const bills = yearAhead?.yearly.length ?? 0;
  if (subscriptions.length + bills === 0) return null;
  // Yearly bills alone have no month to show.
  const year = byYear || subscriptions.length === 0 ? yearAhead : null;
  const count = subscriptions.length + (year ? bills : 0);
  const total = year ? year.total : subscriptions.reduce((sum, item) => sum + item.monthly, 0);
  return (
    <section className="card regular">
      <header className="card-head">
        <h2>Regular payments</h2>
        <span className="view-total">{money(total, currency)}</span>
        <span className="hint">
          a {year ? 'year' : 'month'}, {count === 1 ? '1 store' : `${count} stores`}
        </span>
        <Info label="About regular payments">
          {year
            ? 'Stores that charged about the same a year apart and nothing in between, and the monthly ones twelve times. A bill shows once it has come twice.'
            : 'Stores that charged about the same amount each month.'}
        </Info>
        {subscriptions.length > 0 && yearAhead && (
          <div className="segmented is-small regular-span" role="group" aria-label="By month or by year">
            <button type="button" aria-pressed={!year} onClick={() => setByYear(false)}>
              Month
            </button>
            <button type="button" aria-pressed={!!year} onClick={() => setByYear(true)}>
              Year
            </button>
          </div>
        )}
      </header>
      {year ? (
        <YearList yearAhead={year} currency={currency} onOpenStore={onOpenStore} />
      ) : (
        <ul>
          {subscriptions.map(item => (
            <PaymentLine
              key={item.key}
              item={item}
              change={priceChanged(item) ? item.change : 0}
              against="The latest charge against the one before it"
              isNew={item.isNew}
              dates={`last ${dayLabel(item.last.date)} · next about ${dayLabel(item.next)}`}
              amount={item.monthly}
              currency={currency}
              onOpenStore={onOpenStore}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
