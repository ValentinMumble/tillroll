import {beforeEach, describe, expect, it, vi} from 'vitest';

/** A stand-in for the shared Redis: hashes and sets by key, plain values apart. */
const kept: Record<string, unknown> = {};
const hashOf = (key: string) => (kept[key] ??= {}) as Record<string, unknown>;

vi.mock('@upstash/redis', () => ({
  Redis: class {
    hset = async (key: string, entries: Record<string, unknown>) => Object.assign(hashOf(key), entries);
    hdel = async (key: string, ...fields: string[]) => fields.forEach(field => delete hashOf(key)[field]);
    hgetall = async (key: string) => kept[key] ?? null;
    set = async (key: string, value: unknown) => {
      kept[key] = value;
    };
    del = async (key: string) => {
      delete kept[key];
    };
    sadd = async (key: string, ...members: string[]) => {
      kept[key] = [...new Set([...((kept[key] as string[]) ?? []), ...members])];
    };
    srem = async (key: string, member: string) => {
      kept[key] = ((kept[key] as string[]) ?? []).filter(item => item !== member);
    };
  },
}));

process.env.KV_REST_API_URL = 'https://example.com';
process.env.KV_REST_API_TOKEN = 'made-up';
process.env.OWNER_KEY = 'made-up-key';

const {PUT} = await import('../sorting.js');

/** Saves a part as the page does; answers the status and what the server says. */
async function save(
  part: string,
  body: unknown,
  key = 'made-up-key',
): Promise<Record<string, unknown> & {status: number}> {
  const answer = await PUT(
    new Request(`https://example.com/api/sorting?part=${part}`, {
      method: 'PUT',
      headers: {authorization: `Bearer ${key}`},
      body: JSON.stringify(body),
    }),
  );
  return {...((await answer.json()) as Record<string, unknown>), status: answer.status};
}

beforeEach(() => {
  for (const key of Object.keys(kept)) delete kept[key];
  // No share price is looked up for real.
  vi.stubGlobal('fetch', async () => new Response('', {status: 404}));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const payslip = {
  month: '2026-01',
  employer: 'Example Ltd',
  job: null,
  paidOn: '2026-01-28',
  gross: 3000,
  contributions: 600,
  employerContributions: 1200,
  taxable: 2450,
  netBeforeTax: 2400,
  tax: 200,
  net: 2200,
  taxRate: 8.2,
  base: 3000,
  extras: [{label: 'Meal vouchers', amount: -80}],
};
const notice = {year: '2025', shares: 1, joint: false, salaries: 30_000, taxable: 27_000, tax: 2000, withheld: 1900, balance: 100}; // prettier-ignore
const grant = {
  employer: 'Example Ltd',
  plan: '2025 plan',
  kind: 'BSPCE',
  granted: '2025-01-01',
  cliff: '2026-01-01',
  expires: '2035-01-01',
  count: 100,
  price: 2.5,
  atCliff: 0.25,
  quarterly: 0.0625,
};
const trade = {side: 'buy', date: '2026-03-05', isin: 'FR0000000001', name: 'EXAMPLE ETF', quantity: 20, price: 10, fees: 0, net: 200}; // prettier-ignore
const statement = {
  contract: 'Example life',
  movements: [
    {
      kind: 'payment',
      label: 'Payment',
      date: '2026-01-05',
      amount: 100,
      details: [{side: 'in', amount: 100, isin: null, fund: 'Euro fund', unitValue: 1}],
    },
  ],
  values: [{date: '2026-01-31', value: 101, funds: [{name: 'Euro fund', isin: null, quantity: null, amount: 101}]}],
};
const category = {key: 'music', label: ' Music ', icon: '🎵', spending: true, group: 'hobbies'};
const place = {name: ' Nantes ', lat: 47.2, lon: -1.6};

/** What each part saves: its body, the key it goes under and what is kept there. */
const SAVED: [part: string, body: unknown, key: string, value: unknown][] = [
  ['rules', {store: 'lidl', category: 'food'}, 'rules', {lidl: 'food'}],
  [
    'earlier-rules',
    {store: 'lidl', category: 'food', earlier: [{until: '2026-02-01', category: null, extra: 1}]},
    'earlier-rules',
    {lidl: [{until: '2026-02-01', category: null}]},
  ],
  ['categories', {categories: [{...category, extra: 1}]}, 'categories', [{...category, label: 'Music'}]],
  ['merges', {store: 'lidl paris', into: ' Lidl '}, 'merges', {'lidl paris': 'Lidl'}],
  ['payment-categories', {categories: {one: 'food'}}, 'payment-categories', {one: 'food'}],
  ['paybacks', {paybacks: {one: 'two'}}, 'paybacks', {one: 'two'}],
  ['labels', {labels: {one: ['gift']}}, 'labels', {one: ['gift']}],
  [
    'savings-values',
    {account: 'livret', name: ' Livret ', values: [{date: '2026-01-01', value: 10, extra: 1}]},
    'savings-values',
    {livret: {name: 'Livret', values: [{date: '2026-01-01', value: 10}]}},
  ],
  ['savings-statements', {account: 'life', statement}, 'savings-statements', {life: statement}],
  ['trades', {trades: {'2026-03-05-1': trade}}, 'trades', {'2026-03-05-1': trade}],
  ['payslips', {payslips: {'2026-01:example': payslip}}, 'payslips', {'2026-01:example': payslip}],
  ['tax-notices', {notices: {2025: notice}}, 'tax-notices', {2025: notice}],
  ['skipped-files', {file: 'payslip:2026-01', skipped: true}, 'skipped-files', ['payslip:2026-01']],
  ['grants', {grants: {'example-2025': grant}}, 'grants', {'example-2025': grant}],
  ['tax-rate', {taxRate: {rate: 8.2, set: '2026-01-01', extra: 1}}, 'tax-rate', {rate: 8.2, set: '2026-01-01'}],
  [
    'trips',
    {label: 'spring', trip: {from: '2026-04-01', place: {...place, extra: 1}}},
    'trips',
    {spring: {from: '2026-04-01', place: {...place, name: 'Nantes'}}},
  ],
  ['budgets', {category: 'food', amount: 200}, 'budgets', {food: 200}],
  ['savings-goal', {month: '2026-01', amount: 100}, 'savings-goals', {'2026-01': 100}],
  ['savings-order', {order: ['livret', 'pea']}, 'savings-order', ['livret', 'pea']],
  ['order-payments', {days: {'shop:1': '2026-01-01'}}, 'order-payments', {'shop:1': '2026-01-01'}],
  ['distinct', {pairs: ['one|two']}, 'distinct', ['one|two']],
];

/** What takes each saved value off again. */
const TAKEN_OFF: [part: string, body: unknown][] = [
  ['rules', {store: 'lidl', category: null}],
  ['earlier-rules', {store: 'lidl', category: null, earlier: []}],
  ['merges', {store: 'lidl paris', into: null}],
  ['payment-categories', {categories: {one: null}}],
  ['paybacks', {paybacks: {one: null}}],
  ['labels', {labels: {one: []}}],
  ['savings-values', {account: 'livret', values: []}],
  ['savings-statements', {account: 'life', statement: null}],
  ['trades', {trades: {'2026-03-05-1': null}}],
  ['payslips', {payslips: {'2026-01:example': null}}],
  ['tax-notices', {notices: {2025: null}}],
  ['skipped-files', {file: 'payslip:2026-01', skipped: false}],
  ['grants', {grants: {'example-2025': null}}],
  ['tax-rate', {taxRate: null}],
  ['trips', {label: 'spring', trip: null}],
  ['budgets', {category: 'food', amount: null}],
  ['savings-goal', {month: '2026-01', amount: null}],
];

/** What no part takes: each is refused, and nothing is saved. */
const REFUSED: [part: string, body: unknown][] = [
  ['rules', {store: '', category: 'food'}],
  ['rules', {store: 'lidl', category: 'Not A Key'}],
  ['rules', {store: 'lidl'}],
  ['earlier-rules', {store: 'lidl', category: 'food', earlier: [{until: 'yesterday', category: null}]}],
  ['categories', {categories: [{...category, label: ' '}]}],
  ['categories', {categories: [{...category, group: 'No Such Group'}]}],
  ['merges', {store: 'lidl', into: ' '}],
  ['payment-categories', {categories: {one: 7}}],
  ['payment-categories', {categories: ['food']}],
  ['paybacks', {paybacks: {one: ''}}],
  ['labels', {labels: {one: ['']}}],
  ['labels', {labels: {one: Array(11).fill('gift')}}],
  ['savings-values', {account: 'livret', values: [{date: '2026-01-01', value: '10'}]}],
  ['savings-values', {account: 'Livret A', values: []}],
  ['savings-statements', {account: 'life', statement: {...statement, values: [{date: 'today', value: 1, funds: []}]}}],
  [
    'savings-statements',
    {account: 'life', statement: {...statement, movements: [{...statement.movements[0], kind: 'gift'}]}},
  ],
  ['trades', {trades: {}}],
  ['trades', {trades: {'2026-03-06-1': trade}}],
  ['trades', {trades: {'2026-03-05-1': {...trade, isin: 'nope'}}}],
  ['trades', {trades: {'2026-03-05-1': {...trade, account: '123'}}}],
  ['payslips', {payslips: {january: payslip}}],
  ['payslips', {payslips: {january: null}}],
  ['payslips', {payslips: {'2026-01:example': {...payslip, address: '1 example street'}}}],
  ['payslips', {payslips: {'2026-01:example': {...payslip, net: null}}}],
  ['tax-notices', {notices: {2024: notice}}],
  ['tax-notices', {notices: {2025: {...notice, shares: 0}}}],
  ['skipped-files', {file: 'photo:1', skipped: true}],
  ['skipped-files', {file: 'payslip:2026-01'}],
  ['grants', {grants: {'example-2025': {...grant, atCliff: 25}}}],
  ['tax-rate', {taxRate: {rate: 101, set: '2026-01-01'}}],
  ['trips', {label: 'spring', trip: {from: 'April'}}],
  ['trips', {label: 'spring', trip: {place: {...place, lat: 91}}}],
  ['budgets', {category: 'food', amount: 0}],
  ['savings-goal', {month: 'January', amount: 100}],
  ['savings-order', {order: 'livret'}],
  ['order-payments', {days: {'shop:1': 'soon'}}],
  ['distinct', {pairs: ['one']}],
];

const without = (value: unknown) => (Array.isArray(value) ? value.length : Object.keys(value ?? {}).length) === 0;

describe('PUT /api/sorting', () => {
  it.each(SAVED)('saves %s, its own fields only', async (part, body, key, value) => {
    expect((await save(part, body)).status).toBe(200);
    expect(kept[`tillroll:${key}`]).toEqual(value);
  });

  it.each(TAKEN_OFF)('takes %s off', async (part, body) => {
    const [, before, key] = SAVED.find(([name]) => name === part)!;
    await save(part, before);
    expect(without(kept[`tillroll:${key}`])).toBe(false);
    expect((await save(part, body)).status).toBe(200);
    expect(without(kept[`tillroll:${key}`])).toBe(true);
  });

  it.each(REFUSED)('refuses a wrong %s: %j', async (part, body) => {
    expect((await save(part, body)).status).toBe(400);
    expect(kept).toEqual({});
  });

  it('drops the categories a store had before when one is picked for all its payments', async () => {
    await save('earlier-rules', {store: 'lidl', category: 'food', earlier: [{until: '2026-02-01', category: 'gifts'}]});
    await save('rules', {store: 'lidl', category: 'home'});
    expect(kept).toEqual({'tillroll:rules': {lidl: 'home'}, 'tillroll:earlier-rules': {}});
  });

  it('answers the prices of the shares when a trade is added, and when asked again', async () => {
    const added = await save('trades', {trades: {'2026-03-05-1': trade}});
    expect(Object.keys(added.prices as object)).toEqual(['FR0000000001']);
    expect(Object.keys((await save('prices', {})).prices as object)).toEqual(['FR0000000001']);
  });

  it('is for the owner only, and knows its parts', async () => {
    expect((await save('rules', {store: 'lidl', category: 'food'}, 'another-key')).status).toBe(403);
    expect((await save('secrets', {})).status).toBe(404);
    expect((await save('toString', {})).status).toBe(404);
    expect((await save('rules', ['lidl'])).status).toBe(400);
    expect(kept).toEqual({});
  });
});
