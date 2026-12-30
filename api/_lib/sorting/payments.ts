import {HttpError} from '../http.js';
import {LABELS, ORDER_PAYMENTS, PAYBACKS, PAYMENT_CATEGORIES, redis, TRIPS} from '../store.js';
import {isCategoryKey} from './checks.js';
import type {Saves} from './entries.js';

/* What is picked for single payments: a category, a payback, labels, and the trips labels make. */

function isLabelList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 10 &&
    value.every(label => typeof label === 'string' && label.trim().length > 0 && label.length <= 40)
  );
}

/** A hash of values by payment, changed for some payments: `dropped` tells the values that take it off. */
async function savePerPayment(
  key: string,
  value: unknown,
  valid: (item: unknown) => boolean,
  dropped: (item: unknown) => boolean,
  error: string,
) {
  const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null;
  if (!entries || entries.length > 2000 || !entries.every(([id, item]) => id.length <= 200 && valid(item))) {
    throw new HttpError(400, error);
  }
  const store = redis();
  const kept = entries.filter(([, item]) => !dropped(item));
  const gone = entries.filter(([, item]) => dropped(item)).map(([id]) => id);
  if (kept.length) await store.hset(key, Object.fromEntries(kept));
  if (gone.length) await store.hdel(key, ...gone);
}

export const paymentsSaves: Saves = {
  /** { categories: { <transaction id>: <category> | null } }: categories picked for single payments. */
  async 'payment-categories'({categories}) {
    return savePerPayment(
      PAYMENT_CATEGORIES,
      categories,
      item => item === null || isCategoryKey(item),
      item => item === null,
      'Expected categories by payment',
    );
  },

  /** { paybacks: { <transaction id>: <payment id> | null } }: money in linked to the payment it pays back. */
  async paybacks({paybacks}) {
    return savePerPayment(
      PAYBACKS,
      paybacks,
      item => item === null || (typeof item === 'string' && item.length > 0 && item.length <= 200),
      item => item === null,
      'Expected payments by payment',
    );
  },

  /** { labels: { <transaction id>: [labels] } }: each payment's full list of labels; an empty one takes them off. */
  async labels({labels}) {
    return savePerPayment(
      LABELS,
      labels,
      isLabelList,
      item => (item as string[]).length === 0,
      'Expected labels by payment',
    );
  },

  /**
   * { label, trip: {from?, to?, place?} }: marks a label as a trip, with its days when set by hand and where it went;
   * a null trip unmarks it.
   */
  async trips({label, trip}) {
    const isDay = (value: unknown) =>
      value === undefined || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
    const isPlace = (value: unknown) => {
      if (value === undefined) return true;
      const place = value as {name?: unknown; lat?: unknown; lon?: unknown} | null;
      return (
        typeof place === 'object' &&
        place !== null &&
        typeof place.name === 'string' &&
        place.name.trim().length > 0 &&
        place.name.length <= 80 &&
        typeof place.lat === 'number' &&
        Math.abs(place.lat) <= 90 &&
        typeof place.lon === 'number' &&
        Math.abs(place.lon) <= 180
      );
    };
    const days = trip as {from?: unknown; to?: unknown; place?: unknown} | null;
    const valid =
      typeof label === 'string' &&
      label.trim().length > 0 &&
      label.length <= 40 &&
      (days === null || (typeof days === 'object' && isDay(days.from) && isDay(days.to) && isPlace(days.place)));
    if (!valid) throw new HttpError(400, 'Expected a label, its trip days and its place');
    if (days === null) return redis().hdel(TRIPS, label);
    const {from, to, place} = days as {from?: string; to?: string; place?: {name: string; lat: number; lon: number}};
    return redis().hset(TRIPS, {
      [label]: {
        ...(from ? {from} : {}),
        ...(to ? {to} : {}),
        ...(place ? {place: {name: place.name.trim(), lat: place.lat, lon: place.lon}} : {}),
      },
    });
  },

  /** { days }: the Colisée orders a payment matched, each with its first payment's day, for Colisée to link back. */
  async 'order-payments'({days}) {
    const entries = days && typeof days === 'object' && !Array.isArray(days) ? Object.entries(days) : null;
    const valid =
      entries !== null &&
      entries.length <= 20_000 &&
      entries.every(
        ([key, day]) =>
          key.length > 0 && key.length <= 200 && typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day),
      );
    if (!valid) throw new HttpError(400, 'Expected the matched orders and their days');
    return redis().set(ORDER_PAYMENTS, days);
  },
};
