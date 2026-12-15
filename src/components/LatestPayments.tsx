import {type CSSProperties, useContext, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {type Categories, colourStyle} from '../categories';
import {money} from '../format';
import {recentDayLabel} from '../periods';
import {
  givenBack,
  givenTitle,
  isListed,
  isIncoming,
  isUnsure,
  partlyGivenBack,
  ringShare,
  type Row,
  topCategories,
  totalsByDay,
} from '../rows';
import {PaymentTime} from './PaymentTime';
import {useFromOrder} from '../orders';
import type {CategoryKey, Labels} from '../types';
import {BankBadge} from './BankBadge';
import {CategorySheet, MOST_USED} from './CategorySheet';
import {PaymentOrder} from './PaymentOrder';
import {SuggestedCategory} from './OrderSuggestion';
import {PaymentDetail} from './PaymentDetail';
import {PaymentLabels} from './PaymentLabels';
import {PaidBackBy, PaybackPicker} from './PaybackPicker';
import {RefundTags} from './RefundTags';
import {Ring} from './Ring';
import {opensCategory} from '../device';
import {FreshPayments} from '../freshPayments';
import {Logo} from './Logo';
import {Name} from './Name';

interface Props {
  /** The period's payments, newest first. */
  rows: Row[];
  categories: Categories;
  onSeeAll: () => void;
  /** The category of a payment, for its store or for this payment only (scope "store" or "payment"). */
  onCategorize: (rows: Row[], category: CategoryKey | null, scope: string) => void;
  onCreateCategory: (rows: Row[], label: string, icon: string, scope: string) => void;
  /** The payments come from more than one bank: each shows its bank's letter. */
  showBanks: boolean;
  /** Every label in use, offered while typing one. */
  labelNames: string[];
  /** Each changed payment's full list of labels. */
  onLabels: (changes: Labels) => void;
  onFocusLabel: (label: string) => void;
  /** The store's dialog, from its name. */
  onOpenStore: (store: {key: string; name: string}) => void;
  /** Every payment in this currency, from every period: money in may pay back a payment of an earlier month. */
  allRows: Row[];
  /** Money in linked to the payment it pays back; null takes the link off. */
  onPayback: (row: Row, paymentId: string | null) => void;
  /** Opens the payment list around the payment a money in pays back or refunds. */
  onShowPaid: (row: Row) => void;
  /** New payments are on their way: the moving logo shows beside the title. */
  fetching?: boolean;
}

/** The overview shows whole days: at least this many payments, and at least this many days. */
const SHOWN = 8;
const DAYS = 4;

/** Where the list is against the screen. */
type Place = 'in' | 'above' | 'below';

/** How long new payments that slid in when the list came on the screen stay marked: their slide and highlight. */
const ARRIVED_MS = 6000;

/** The overview's last few payments of the period, each with its category to change, and the way to the full list. */
export function LatestPayments({
  rows,
  categories,
  onSeeAll,
  onCategorize,
  onCreateCategory,
  showBanks,
  labelNames,
  onLabels,
  onFocusLabel,
  onOpenStore,
  allRows,
  onPayback,
  onShowPaid,
  fetching = false,
}: Props) {
  const [sheet, setSheet] = useState<Row | null>(null);
  const fromOrder = useFromOrder(sheet ?? undefined);
  // Everything that moved, money in and moves between one's own accounts too: the payment list has the switches.
  const shown = rows.filter(row => isListed(row, {moneyIn: true, own: true}));
  // Newest first, a day at a time, until there are enough days and enough payments.
  const given = givenBack(allRows);
  const fresh = useContext(FreshPayments);
  const latest: Row[] = [];
  const days = new Set<string>();
  for (const row of shown) {
    if (!days.has(row.date) && days.size >= DAYS && latest.length >= SHOWN) break;
    latest.push(row);
    days.add(row.date);
  }

  // Payments a fetch brings in while the list is off the screen wait, unmarked, with a button that brings the list
  // into view; once it is on the screen, however it got there, they slide in there.
  const [waiting, setWaiting] = useState<string[]>([]);
  const waitingNow = useRef<string[]>([]);
  const [arrived, setArrived] = useState<Set<string>>(() => new Set());

  // Where the list is against the screen, the period bar on top and the tab bar at the bottom hiding what is under
  // them.
  const section = useRef<HTMLElement>(null);
  const [place, setPlace] = useState<Place>('in');
  const placeNow = useRef<Place>('in');
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        placeNow.current = entry.isIntersecting ? 'in' : entry.boundingClientRect.top < 0 ? 'above' : 'below';
        setPlace(placeNow.current);
        if (placeNow.current !== 'in' || waitingNow.current.length === 0) return;
        setArrived(new Set(waitingNow.current));
        waitingNow.current = [];
        setWaiting([]);
      },
      {rootMargin: '-80px 0px -100px 0px'},
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (fresh.size === 0 || placeNow.current === 'in') return;
    waitingNow.current = [...new Set([...waitingNow.current, ...fresh])];
    setWaiting(waitingNow.current);
  }, [fresh]);
  useEffect(() => {
    if (arrived.size === 0) return;
    const timer = window.setTimeout(() => setArrived(new Set()), ARRIVED_MS);
    return () => window.clearTimeout(timer);
  }, [arrived]);
  const waitingShown = latest.filter(row => waiting.includes(row.id)).length;

  // The payments sliding in, in the list's order: each a little after the one above.
  const freshOrder = new Map(
    latest
      .filter(row => arrived.has(row.id) || (fresh.has(row.id) && place === 'in' && !waiting.includes(row.id)))
      .map((row, index) => [row.id, index]),
  );
  // A new day's heading comes with its first payment: the days with a payment that was already there have theirs.
  const oldDays = new Set(latest.filter(row => !freshOrder.has(row.id)).map(row => row.date));
  // How tall each new row is, for its slide (see payment-out), before the first picture of it.
  const list = useRef<HTMLUListElement>(null);
  const freshIds = [...freshOrder.keys()].join();
  useLayoutEffect(() => {
    if (!freshIds) return;
    for (const item of list.current?.querySelectorAll<HTMLElement>('.is-new') ?? [])
      item.style.setProperty('--tall', `${item.getBoundingClientRect().height}px`);
  }, [freshIds]);
  // What each day spent, refunds taken off, over every listed payment of the day, not only the ones shown.
  const dayTotals = totalsByDay(shown);
  const dayCounts = new Map<string, number>();
  for (const row of shown) dayCounts.set(row.date, (dayCounts.get(row.date) ?? 0) + 1);
  return (
    <section ref={section} className="card is-preview latest">
      <header className="card-head">
        <h2>Latest payments</h2>
        {fetching && <Logo busy />}
        {shown.length > latest.length && (
          <button type="button" className="link-button" onClick={onSeeAll}>
            All {shown.length} payments →
          </button>
        )}
      </header>
      {latest.length === 0 ? (
        <p className="empty">No payments in this period.</p>
      ) : (
        <ul ref={list}>
          {latest.map((row, index) => {
            const category = categories.byKey[row.category];
            // A day with one payment already shows its amount on the row.
            const dayTotal = (dayCounts.get(row.date) ?? 0) > 1 ? dayTotals.get(row.date) : undefined;
            return [
              // A heading above each day's payments, as in the payment list.
              row.date !== latest[index - 1]?.date && (
                <li
                  key={`day-${row.date}`}
                  className={`latest-day-head${oldDays.has(row.date) ? '' : ' is-new'}`}
                  style={oldDays.has(row.date) ? undefined : ({'--order': freshOrder.get(row.id)} as CSSProperties)}
                >
                  <h3>{recentDayLabel(row.date)}</h3>
                  <span className={`payment-amount${(dayTotal ?? 0) > 0 ? ' is-in' : ''}`}>
                    {dayTotal ? money(dayTotal, row.currency, true) : ''}
                  </span>
                </li>
              ),
              <li
                key={row.id}
                // Faded like in the payment list: not spending, or nothing spent in the end (€0, refunded in full).
                className={
                  `${(row.counts && row.spend !== 0) || isIncoming(row) ? '' : 'is-muted'}${row.pending ? ' is-pending' : ''}${
                    freshOrder.has(row.id) ? ' is-new' : ''
                  }${partlyGivenBack(row) ? ' has-net' : ''}` || undefined
                }
                style={freshOrder.has(row.id) ? ({'--order': freshOrder.get(row.id)} as CSSProperties) : undefined}
                onClick={event => {
                  if (opensCategory(event)) setSheet(row);
                }}
              >
                <span className="latest-store">
                  {showBanks && <BankBadge bank={row.bank} />}
                  <button
                    type="button"
                    className="payment-store-name latest-name"
                    title={`${row.description}\nRename ${row.store} or change its category`}
                    onClick={() => onOpenStore({key: row.storeKey, name: row.store})}
                  >
                    <Name>{row.store}</Name>
                  </button>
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
                    <RefundTags
                      row={row}
                      givenBack={given}
                      onOpen={() => setSheet(row)}
                      onShowPaid={() => onShowPaid(row)}
                    />
                    <PaymentLabels row={row} names={labelNames} onLabels={onLabels} onFocusLabel={onFocusLabel} />
                  </span>
                </span>
                <span className="latest-day">
                  <PaymentTime row={row} />
                </span>
                <button
                  type="button"
                  className={`category-button${row.basis === 'picked' ? '' : ' is-auto'}${
                    isUnsure(row) ? ' is-unsure' : ''
                  }`}
                  style={colourStyle(categories.colours[row.category])}
                  aria-label={`Category of this payment at ${row.store}: ${category?.label}. Change it`}
                  onClick={() => setSheet(row)}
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
                <span className={`payment-amount${row.amount > 0 ? ' is-in' : ''}`}>
                  {money(row.amount, row.currency, true)}
                  {partlyGivenBack(row) && (
                    <span className="payment-net">{money(row.spend, row.currency, true)} net</span>
                  )}
                </span>
              </li>,
            ];
          })}
        </ul>
      )}
      {sheet && (
        <CategorySheet
          title={<Name>{sheet.store}</Name>}
          detail={<PaymentDetail row={sheet} />}
          fromOrder={fromOrder}
          scopes={[
            {
              key: 'store',
              label: 'Whole store',
              hint: (
                <>
                  Every payment at <Name>{sheet.store}</Name>, past and future
                </>
              ),
            },
            {
              key: 'from',
              label: 'From here on',
              hint: (
                <>
                  This payment and the later ones at <Name>{sheet.store}</Name>: the earlier ones keep their category
                </>
              ),
              once: true,
            },
            {
              key: 'payment',
              label: 'This payment',
              hint: (
                <>
                  This payment only: the others at <Name>{sheet.store}</Name> keep theirs
                </>
              ),
            },
          ]}
          categories={categories}
          current={sheet.category}
          guess={sheet.basis !== 'picked'}
          frequent={topCategories(rows, MOST_USED + 1)}
          payback={
            sheet.amount > 0 ? (
              <PaybackPicker
                row={rows.find(row => row.id === sheet.id) ?? sheet}
                rows={allRows}
                onLink={paymentId => {
                  onPayback(sheet, paymentId);
                  setSheet(null);
                }}
              />
            ) : (
              given.has(sheet.id) && (
                <PaidBackBy
                  credits={given.get(sheet.id) ?? []}
                  onUnlink={credit => {
                    onPayback(credit, null);
                    setSheet(null);
                  }}
                />
              )
            )
          }
          paybackTitle={sheet.amount < 0 ? givenTitle(given.get(sheet.id)) : undefined}
          labels={
            <PaymentLabels
              // The payment as it is now: labels added in the sheet show at once.
              row={rows.find(row => row.id === sheet.id) ?? sheet}
              names={labelNames}
              onLabels={onLabels}
              onFocusLabel={label => {
                setSheet(null);
                onFocusLabel(label);
              }}
            />
          }
          onPick={(category, scope) => onCategorize([sheet], category, scope)}
          onCreate={(label, icon, scope) => onCreateCategory([sheet], label, icon, scope)}
          onClose={() => setSheet(null)}
        />
      )}
      {/* On the page itself, out of the view, which slides sideways with a transform during a swipe. */}
      {waitingShown > 0 &&
        place !== 'in' &&
        createPortal(
          <button
            type="button"
            className="new-payments"
            onClick={() =>
              section.current?.scrollIntoView({
                behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                block: 'start',
              })
            }
          >
            <span aria-hidden="true">{place === 'above' ? '↑' : '↓'}</span>
            {waitingShown === 1 ? '1 new payment' : `${waitingShown} new payments`}
          </button>,
          document.body,
        )}
    </section>
  );
}
