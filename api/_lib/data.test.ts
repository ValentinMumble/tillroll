import {gzipSync} from 'node:zlib';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {OwnerData} from '../../src/api';
import {wholeOwnerData} from '../../src/ownerAnswer';
import type {Transaction} from '../../src/types';

/** A stand-in for the shared Redis that notes the whole reads of the two heavy keys. */
const hashes: Record<string, Record<string, unknown>> = {};
const values: Record<string, unknown> = {};
const heavy: string[] = [];
/** The small lists read. */
const lists: string[] = [];
const logs: Record<string, unknown[]> = {};
const copy = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value));
const note = (key: string) => {
  if (['tillroll:transactions', 'colisee:orders'].includes(key)) heavy.push(key);
  else if (!['tillroll:sessions', 'tillroll:balances', 'colisee:versions'].includes(key)) lists.push(key);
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
    hmget = async (key: string, ...fields: string[]) =>
      copy(Object.fromEntries(fields.map(field => [field, hashes[key]?.[field] ?? null])));
    hset = async (key: string, entries: Record<string, unknown>) => {
      hashes[key] = {...hashes[key], ...copy(entries)};
    };
    smembers = async (key: string) => {
      note(key);
      return [];
    };
    lrange = async (key: string, start: number, end: number) =>
      copy((logs[key] ?? []).slice(start, end === -1 ? undefined : end + 1));
    rpush = async (key: string, entry: unknown) => {
      (logs[key] ??= []).push(copy(entry));
    };
    ltrim = async (key: string, start: number) => {
      logs[key] = (logs[key] ?? []).slice(start);
    };
    /** The digests script (see DIGESTS): what matters is that they change with the content, not in which order. */
    evalRo = async (_script: string, keys: string[]) =>
      keys.map(key => `d${JSON.stringify(Object.entries(hashes[key] ?? {}).sort())}${JSON.stringify(values[key])}`);
    get = async (key: string) => values[key] ?? null;
    set = async (key: string, value: unknown, options?: {nx?: boolean}) => {
      if (!options?.nx || !(key in values)) values[key] = value;
    };
    multi = () => {
      const steps: (() => Promise<unknown>)[] = [];
      const add =
        (name: 'get' | 'set' | 'hgetall' | 'hvals' | 'hset' | 'lrange' | 'rpush' | 'ltrim') =>
        (...given: unknown[]) => {
          steps.push(() => (this[name] as (...all: unknown[]) => Promise<unknown>)(...given));
          return transaction;
        };
      const transaction = {
        get: add('get'),
        set: add('set'),
        hgetall: add('hgetall'),
        hvals: add('hvals'),
        hset: add('hset'),
        lrange: add('lrange'),
        rpush: add('rpush'),
        ltrim: add('ltrim'),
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
  lists.length = 0;
  return wholeOwnerData(copy(await ownerData({...held?.parts, changes: true})) as never, held);
};

/** Changes an order as Colisée does, naming it in its log (or not, as an older deployment); null removes it. */
const writeOrder = (key: string, order: object | null, named = true) => {
  if (order) hashes['colisee:orders'][key] = copy(order);
  else delete hashes['colisee:orders'][key];
  const versions = hashes['colisee:versions'] as Record<string, number>;
  versions.orders += 1;
  if (!named) return;
  versions.logged += 1;
  (logs['colisee:orders-changes'] ??= []).push([key]);
};

beforeEach(async () => {
  for (const key of Object.keys(hashes)) delete hashes[key];
  for (const key of Object.keys(values)) delete values[key];
  for (const key of Object.keys(logs)) delete logs[key];
  hashes['colisee:orders'] = {'shop:1': lamp};
  hashes['colisee:versions'] = {orders: 7, logged: 4};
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

  it('bring only the payments and the orders that changed', async () => {
    const first = await load(null);
    await saveTransactions([
      {...bakery, id: 'bank:0'},
      {...bakery, amount: -5},
    ]);
    const second = await load(first);
    expect(heavy).toEqual([]);
    expect(second.transactions.map(item => [item.id, item.amount])).toEqual([
      ['bank:0', -4.2],
      ['bank:1', -5],
      ['bank:9', -4.2],
    ]);
    expect(second.version).not.toBe(first.version);

    writeOrder('shop:0', {...lamp, key: 'shop:0'});
    writeOrder('shop:2', {...lamp, key: 'shop:2'});
    const third = await load(second);
    expect(heavy).toEqual([]);
    expect(third.orders?.map(order => order.key)).toEqual(['shop:0', 'shop:1', 'shop:2']);
    expect(third).toEqual(await load(null));

    // Taken off, or left with no price: a payment has no use for either.
    writeOrder('shop:0', null);
    writeOrder('shop:2', {...lamp, key: 'shop:2', price: 0});
    const fourth = await load(third);
    expect(heavy).toEqual([]);
    expect(fourth.orders?.map(order => order.key)).toEqual(['shop:1']);
    expect(fourth).toEqual(await load(null));
  });

  it('come whole when the logs do not say what changed', async () => {
    const first = await load(null);
    hashes['tillroll:transactions']['bank:2'] = {date: '2026-03-14', amount: -1, description: 'Kiosk', kind: 'card'};
    values[TRANSACTIONS_VERSION] = 'written without the log';
    writeOrder('shop:2', {...lamp, key: 'shop:2'}, false);
    const second = await load(first);
    expect(heavy.sort()).toEqual(['colisee:orders', 'tillroll:transactions']);
    expect(second).toEqual(await load(null));
    expect(second.booked).toBe(2);
    expect(second.orders).toHaveLength(2);
  });

  it("start from Colisée's compressed copy, with the orders changed since", async () => {
    const packed = gzipSync(JSON.stringify(hashes['colisee:orders'])).toString('base64');
    values['colisee:orders-packed'] = {version: 7, logged: 4, orders: packed};
    hashes['colisee:versions'].packed = 7;
    writeOrder('shop:2', {...lamp, key: 'shop:2'});
    const first = await load(null);
    expect(heavy).toEqual(['tillroll:transactions']);
    expect(first.orders?.map(order => order.key)).toEqual(['shop:1', 'shop:2']);
    expect(first.parts?.orders).toBe('3.8.5');
  });

  it('bring only the small lists that changed', async () => {
    hashes['tillroll:labels'] = {'bank:1': ['Bread']};
    const first = await load(null);
    expect(lists.length).toBeGreaterThan(15);
    hashes['tillroll:budgets'] = {groceries: 300};
    const second = await load(first);
    expect(lists).toEqual(['tillroll:budgets']);
    expect(second.labels).toEqual({'bank:1': ['Bread']});
    expect(second).toEqual(await load(null));
  });

  it('are never left out for a page from before, though it gives the digests back', async () => {
    hashes['tillroll:labels'] = {'bank:1': ['Bread']};
    const first = await load(null);
    await saveTransactions([{...bakery, id: 'bank:2'}]);
    writeOrder('shop:2', {...lamp, key: 'shop:2'});
    const answer = await ownerData(first.parts);
    expect(answer).toMatchObject({labels: {'bank:1': ['Bread']}, budgets: {}, booked: 2});
    expect(answer.orders).toHaveLength(2);
    expect(answer).not.toHaveProperty('changedPayments');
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

// This fails when the page gets a payment or an order another way than before: raise its SHAPE in data.ts with it, or the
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
    shape: {payments: 3, orders: 3},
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
