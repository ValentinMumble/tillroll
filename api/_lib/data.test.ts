import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {OwnerData} from '../../src/api';
import {wholeOwnerData} from '../../src/ownerAnswer';
import type {Transaction} from '../../src/types';

/** A stand-in for the shared Redis that notes the whole reads of the two heavy keys. */
const hashes: Record<string, Record<string, unknown>> = {};
const values: Record<string, unknown> = {};
const heavy: string[] = [];
const copy = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value));
const note = (key: string) => {
  if (['tillroll:transactions', 'colisee:orders'].includes(key)) heavy.push(key);
};

vi.mock('@upstash/redis', () => {
  class Redis {
    hgetall = async (key: string) => {
      note(key);
      return hashes[key] ? copy(hashes[key]) : null;
    };
    hvals = async (key: string) => {
      note(key);
      return copy(Object.values(hashes[key] ?? {}));
    };
    hget = async (key: string, field: string) => hashes[key]?.[field] ?? null;
    hmget = async (key: string, ...fields: string[]) =>
      copy(Object.fromEntries(fields.map(field => [field, hashes[key]?.[field] ?? null])));
    hset = async (key: string, entries: Record<string, unknown>) => {
      hashes[key] = {...hashes[key], ...copy(entries)};
    };
    smembers = async () => [];
    get = async (key: string) => values[key] ?? null;
    set = async (key: string, value: unknown, options?: {nx?: boolean}) => {
      if (!options?.nx || !(key in values)) values[key] = value;
    };
    multi = () => {
      const steps: (() => Promise<unknown>)[] = [];
      const add =
        (name: 'get' | 'set' | 'hget' | 'hgetall' | 'hvals' | 'hset') =>
        (...given: unknown[]) => {
          steps.push(() => (this[name] as (...all: unknown[]) => Promise<unknown>)(...given));
          return transaction;
        };
      const transaction = {
        get: add('get'),
        set: add('set'),
        hget: add('hget'),
        hgetall: add('hgetall'),
        hvals: add('hvals'),
        hset: add('hset'),
        exec: async () => {
          const answers: unknown[] = [];
          for (const step of steps) answers.push(await step());
          return answers;
        },
      };
      return transaction;
    };
  }
  return {Redis};
});

process.env.KV_REST_API_URL = 'https://example.com';
process.env.KV_REST_API_TOKEN = 'made-up';

const {ownerData, SHAPE} = await import('./data.js');
const {toShopOrders} = await import('./orders.js');
const {fromStored, saveTransactions, TRANSACTIONS_VERSION} = await import('./store.js');

const bakery: Transaction = {
  id: 'bank:1',
  date: '2026-03-14',
  amount: -4.2,
  currency: 'EUR',
  description: 'Corner bakery',
  kind: 'card',
  mcc: null,
  pending: false,
  source: 'bank',
};
const waiting: Transaction = {...bakery, id: 'bank:9', description: 'Online shop', pending: true};
const lamp = {
  key: 'shop:1',
  site: 'amazon',
  side: 'purchase',
  title: 'Desk lamp',
  photo: 'https://example.com/lamp.jpg',
  price: 1999,
  createdAt: '2026-03-10T09:00:00Z',
  stage: 'done',
};

/** Loads the data as the page does: it says what it has, and completes the answer with it. */
const load = async (held: OwnerData | null) => {
  heavy.length = 0;
  return wholeOwnerData(copy(await ownerData(held?.parts)) as never, held);
};

beforeEach(async () => {
  for (const key of Object.keys(hashes)) delete hashes[key];
  for (const key of Object.keys(values)) delete values[key];
  hashes['colisee:orders'] = {'shop:1': lamp};
  hashes['colisee:versions'] = {orders: 7};
  values['tillroll:pending-by-bank'] = {'Bank|FR': [waiting]};
  await saveTransactions([bakery]);
});

describe('the parts the page has', () => {
  it('are read once, then left out while they are the same', async () => {
    const first = await load(null);
    expect(heavy.sort()).toEqual(['colisee:orders', 'tillroll:transactions']);
    expect(first.transactions.map(item => item.id)).toEqual(['bank:1', 'bank:9']);
    const second = await load(first);
    expect(heavy).toEqual([]);
    expect(second).toEqual(first);
  });

  it('come again when they change, each on its own', async () => {
    const first = await load(null);
    await saveTransactions([{...bakery, id: 'bank:2'}]);
    const second = await load(first);
    expect(heavy).toEqual(['tillroll:transactions']);
    expect(second.transactions.map(item => item.id)).toEqual(['bank:1', 'bank:2', 'bank:9']);
    expect(second.version).not.toBe(first.version);

    hashes['colisee:orders']['shop:2'] = {...lamp, key: 'shop:2'};
    hashes['colisee:versions'].orders = 8;
    const third = await load(second);
    expect(heavy).toEqual(['colisee:orders']);
    expect(third.orders?.map(order => order.key)).toEqual(['shop:1', 'shop:2']);
    expect(third).toEqual(await load(null));
  });

  it('keep up with the pending payments and the rest, which always come', async () => {
    const first = await load(null);
    values['tillroll:pending-by-bank'] = {'Bank|FR': []};
    hashes['tillroll:budgets'] = {groceries: 300};
    const second = await load(first);
    expect(heavy).toEqual([]);
    expect(second.transactions.map(item => item.id)).toEqual(['bank:1']);
    expect(second.budgets).toEqual({groceries: 300});
    expect(second.version).not.toBe(first.version);
  });

  it('are all sent to a page that says nothing of what it has, or when Colisée does not count its changes', async () => {
    const first = await load(null);
    delete hashes['colisee:versions'];
    const second = await load(first);
    expect(heavy).toEqual(['colisee:orders']);
    expect(second.parts?.orders).toBeUndefined();
    await load(second);
    expect(heavy).toEqual(['colisee:orders']);
  });
});

describe('saving payments', () => {
  it('leaves the version alone when a sync brings the same ones', async () => {
    const before = values[TRANSACTIONS_VERSION];
    await saveTransactions([{...bakery, time: undefined}]);
    expect(values[TRANSACTIONS_VERSION]).toBe(before);
    await saveTransactions([{...bakery, amount: -4.3}]);
    expect(values[TRANSACTIONS_VERSION]).not.toBe(before);
    expect((await load(null)).transactions[0].amount).toBe(-4.3);
  });

  it('knows a payment stored whole, the older way', async () => {
    hashes['tillroll:transactions'] = {'bank:1': copy(bakery)};
    const before = values[TRANSACTIONS_VERSION];
    await saveTransactions([bakery]);
    expect(values[TRANSACTIONS_VERSION]).toBe(before);
  });
});

// This fails when the page gets a payment or an order another way than before: raise SHAPE in data.ts with it, or the
// pages that have them already keep the old ones.
it('gives payments and orders the shape their ids stand for', () => {
  expect({
    shape: SHAPE,
    payment: fromStored('bank:1', {date: '2026-03-14', amount: -4.2, description: 'Corner bakery', kind: 'card'}),
    orders: toShopOrders([
      lamp,
      {
        ...lamp,
        key: 'shop:2',
        site: 'shop',
        shop: 'example.com',
        person: 'Example Seller',
        stage: 'cancelled',
        refunds: [{at: '2026-03-12T09:00:00.000Z', amount: 1999, what: 'Desk lamp'}],
      },
    ]),
  }).toEqual({
    shape: 3,
    payment: {...bakery, source: 'statement'},
    orders: [
      {
        key: 'shop:1',
        shop: 'amazon',
        side: 'purchase',
        title: 'Desk lamp',
        photo: 'https://example.com/lamp.jpg',
        cents: 1999,
        exact: true,
        date: '2026-03-10',
      },
      {
        key: 'shop:2',
        shop: 'example.com',
        seller: 'Example Seller',
        side: 'purchase',
        title: 'Desk lamp',
        photo: 'https://example.com/lamp.jpg',
        cents: 1999,
        exact: true,
        date: '2026-03-10',
        cancelled: true,
        refunds: [{date: '2026-03-12', cents: 1999}],
      },
    ],
  });
});
