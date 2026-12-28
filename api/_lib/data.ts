import type {
  Balance,
  Budgets,
  SavingsGoals,
  CategoryEdit,
  EarlierRules,
  Grants,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Payslips,
  Prices,
  Rules,
  TaxNotices,
  TaxRate,
  SavingsStatements,
  SavingsValues,
  ShopOrder,
  Trades,
  Transaction,
  Trips,
  Uses,
} from '../../src/types';
import {
  BALANCES,
  BUDGETS,
  CATEGORIES,
  COLISEE_CHANGES,
  COLISEE_ORDERS,
  COLISEE_PACKED,
  COLISEE_VERSIONS,
  DISTINCT,
  EARLIER_RULES,
  fromStored,
  GRANTS,
  LABELS,
  MERGES,
  ORDER_PAYMENTS,
  PAYBACKS,
  PAYMENT_CATEGORIES,
  PAYSLIPS,
  PRICES,
  redis,
  RULES,
  SAVINGS_GOALS,
  SAVINGS_ORDER,
  SAVINGS_STATEMENTS,
  SAVINGS_VALUES,
  SKIPPED_FILES,
  type StoredTransaction,
  TAX_NOTICES,
  TAX_RATE,
  TRADES,
  TRANSACTIONS,
  TRANSACTIONS_CHANGES,
  TRANSACTIONS_VERSION,
  TRIPS,
  USES,
} from './store.js';
import {createHash, randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {preferredAmount} from './bank.js';
import {toShopOrders, type ColiseeOrder} from './orders.js';
import {connections, pendingByBank} from './sync.js';

/**
 * What the page has of the owner's data, so that is neither read nor sent again: the shared Redis has 10 GB a month for
 * every app. The payments booked and Colisée's orders each go by an id, and a page a little behind gets only the ones
 * that changed. `lists` holds a digest of each of the small lists (see LISTS). Only a page that says `changes` reads an
 * answer with lists left out or only what changed: one from before gives back the digests it got without knowing them.
 */
export interface Parts {
  payments?: string;
  orders?: string;
  lists?: Record<string, string>;
  changes?: boolean;
}

/**
 * Goes into the parts' ids: raise one when what the page gets of a payment or an order changes, so it reads them all
 * again (only them: the payments are 2 MB).
 */
export const SHAPE = {payments: 3, orders: 3};

/** More payments or orders than this changed: reading them all costs about the same. */
const MANY = 300;

const byText = (first: string, second: string) => (first < second ? -1 : first > second ? 1 : 0);

/** A hash's fields in key order. */
function inKeyOrder<Hash extends object>(hash: Hash | null) {
  return Object.fromEntries(Object.entries(hash ?? {}).sort(([first], [second]) => byText(first, second))) as Hash;
}

const toBooked = (stored: Record<string, StoredTransaction | null> | null) =>
  Object.entries(stored ?? {})
    .sort(([first], [second]) => byText(first, second))
    .flatMap(([id, transaction]) => (transaction ? [fromStored(id, transaction)] : []));

/** What the page gets of a part: its id, then all of it, or only what changed since the id it has, or nothing. */
interface Part<Item> {
  id: string | undefined;
  all: Item[] | null;
  changed?: Item[];
  /** Keys that are no longer there. */
  gone?: string[];
}

const paymentsId = (version: string | null) => (version === null ? undefined : `${SHAPE.payments}.${version}`);

/** The ids of the payments written since a version; null when the log does not say (too old, or written without it). */
async function paymentsSince(has: string) {
  const [latest, log] = await redis()
    .multi()
    .get<string>(TRANSACTIONS_VERSION)
    .lrange<string[]>(TRANSACTIONS_CHANGES, 0, -1)
    .exec();
  const at = log.findIndex(([version]) => paymentsId(version) === has);
  if (at < 0 || log[log.length - 1][0] !== latest) return null;
  const ids = [...new Set(log.slice(at + 1).flatMap(([, ...written]) => written))];
  return ids.length > MANY ? null : {id: paymentsId(latest), ids};
}

/** The payments booked. Their id is read at the same moment, or before: a write in between only sends them again. */
async function paymentsUnless(has: string | undefined, knowsChanges: boolean): Promise<Part<Transaction>> {
  const store = redis();
  const version = await store.get<string>(TRANSACTIONS_VERSION);
  if (version !== null && paymentsId(version) === has) return {id: has, all: null};
  if (version === null) await store.set(TRANSACTIONS_VERSION, randomUUID(), {nx: true});
  const since = has && knowsChanges ? await paymentsSince(has) : null;
  if (since) {
    const stored = since.ids.length
      ? await store.hmget<Record<string, StoredTransaction | null>>(TRANSACTIONS, ...since.ids)
      : null;
    return {id: since.id, all: null, changed: toBooked(stored)};
  }
  const [latest, stored] = await store
    .multi()
    .get<string>(TRANSACTIONS_VERSION)
    .hgetall<Record<string, StoredTransaction>>(TRANSACTIONS)
    .exec();
  return {id: paymentsId(latest), all: toBooked(stored)};
}

/** Colisée's counts (see COLISEE_VERSIONS). */
type OrderVersions = {orders?: number; logged?: number; packed?: number};

const ordersId = ({orders, logged = 0}: OrderVersions) =>
  orders === undefined ? undefined : `${SHAPE.orders}.${orders}.${logged}`;

/**
 * The keys of the orders Colisée wrote or removed since a version, with the counts they lead to; null when its log does
 * not say: too long ago, too many, or a change it does not name (as in Colisée's own withChanges).
 */
async function ordersSince(before: {orders: number; logged: number}, seen: OrderVersions) {
  // A few more than needed, for changes made since the counts were read.
  const asked = (seen.orders ?? 0) - before.orders + 5;
  if (asked < 5) return null;
  const [counts, log] = await redis()
    .multi()
    .hgetall<OrderVersions>(COLISEE_VERSIONS)
    .lrange<string[] | 'many'>(COLISEE_CHANGES, -asked, -1)
    .exec();
  const versions = counts ?? {};
  const missed = (versions.orders ?? 0) - before.orders;
  if (missed < 0 || missed !== (versions.logged ?? 0) - before.logged || log.length < missed) return null;
  const changes = missed === 0 ? [] : log.slice(-missed);
  const keys = [...new Set(changes.flatMap(change => (change === 'many' ? [] : change)))];
  return changes.includes('many') || keys.length > MANY ? null : {versions, keys};
}

const ordersOf = async (keys: string[]) =>
  (keys.length ? await redis().hmget<Record<string, ColiseeOrder | null>>(COLISEE_ORDERS, ...keys) : null) ?? {};

/** All of Colisée's orders from its compressed copy and the changes since; null when that copy does not serve. */
async function unpackedOrders(seen: OrderVersions): Promise<Part<ShopOrder> | null> {
  if (seen.packed === undefined) return null;
  const packed = await redis().get<{version: number; logged: number; orders: string}>(COLISEE_PACKED);
  const since = packed && (await ordersSince({orders: packed.version, logged: packed.logged}, seen));
  if (!since) return null;
  const orders = JSON.parse(gunzipSync(Buffer.from(packed.orders, 'base64')).toString()) as Record<
    string,
    ColiseeOrder | null
  >;
  const latest = await ordersOf(since.keys);
  for (const key of since.keys) orders[key] = latest[key] ?? null;
  return {id: ordersId(since.versions), all: toShopOrders(Object.values(orders).filter(order => order !== null))};
}

/** Colisée's orders. */
async function ordersUnless(has: string | undefined, knowsChanges: boolean): Promise<Part<ShopOrder>> {
  const store = redis();
  const seen = (await store.hgetall<OrderVersions>(COLISEE_VERSIONS)) ?? {};
  const id = ordersId(seen);
  if (id && id === has) return {id, all: null};
  const [shape, orders, logged] = (has ?? '').split('.').map(Number);
  if (id && knowsChanges && shape === SHAPE.orders && logged !== undefined) {
    const since = await ordersSince({orders, logged}, seen);
    if (since) {
      const latest = await ordersOf(since.keys);
      const changed = toShopOrders(Object.values(latest).filter(order => order !== null));
      const kept = new Set(changed.map(order => order.key));
      // One Colisée keeps still but a payment has no use for (no price any more) goes too.
      return {id: ordersId(since.versions), all: null, changed, gone: since.keys.filter(key => !kept.has(key))};
    }
  }
  const unpacked = id ? await unpackedOrders(seen) : null;
  if (unpacked) return unpacked;
  const [latest, stored] = await store.multi().hgetall<OrderVersions>(COLISEE_VERSIONS).hvals(COLISEE_ORDERS).exec();
  return {id: ordersId(latest ?? {}), all: toShopOrders((stored ?? []) as ColiseeOrder[])};
}

const hash =
  <Hash extends object>(key: string) =>
  async () =>
    inKeyOrder(await redis().hgetall<Hash & Record<string, unknown>>(key)) as Hash;
const members = (key: string) => async () => ((await redis().smembers(key)) ?? []).sort(byText);
const value =
  <Value>(key: string, none: Value) =>
  async () =>
    (await redis().get<Value>(key)) ?? none;

/** The small lists, 0.3 MB together, by their name in the page's data: the key each is kept in, and how it is read. */
const LISTS = {
  rules: [RULES, hash<Rules>(RULES)],
  earlierRules: [EARLIER_RULES, hash<EarlierRules>(EARLIER_RULES)],
  categories: [CATEGORIES, value<CategoryEdit[]>(CATEGORIES, [])],
  merges: [MERGES, hash<Merges>(MERGES)],
  labels: [LABELS, hash<Labels>(LABELS)],
  trips: [TRIPS, hash<Trips>(TRIPS)],
  paymentCategories: [PAYMENT_CATEGORIES, hash<PaymentCategories>(PAYMENT_CATEGORIES)],
  paybacks: [PAYBACKS, hash<Paybacks>(PAYBACKS)],
  distinct: [DISTINCT, members(DISTINCT)],
  savingsValues: [SAVINGS_VALUES, hash<SavingsValues>(SAVINGS_VALUES)],
  savingsStatements: [SAVINGS_STATEMENTS, hash<SavingsStatements>(SAVINGS_STATEMENTS)],
  trades: [TRADES, hash<Trades>(TRADES)],
  prices: [PRICES, hash<Prices>(PRICES)],
  uses: [USES, value<Uses | null>(USES, null)],
  payslips: [PAYSLIPS, hash<Payslips>(PAYSLIPS)],
  taxRate: [TAX_RATE, value<TaxRate | null>(TAX_RATE, null)],
  taxNotices: [TAX_NOTICES, hash<TaxNotices>(TAX_NOTICES)],
  skippedFiles: [SKIPPED_FILES, members(SKIPPED_FILES)],
  grants: [GRANTS, hash<Grants>(GRANTS)],
  budgets: [BUDGETS, hash<Budgets>(BUDGETS)],
  savingsGoals: [SAVINGS_GOALS, hash<SavingsGoals>(SAVINGS_GOALS)],
  savingsOrder: [SAVINGS_ORDER, value<string[]>(SAVINGS_ORDER, [])],
  orderPayments: [ORDER_PAYMENTS, value<Record<string, string>>(ORDER_PAYMENTS, {})],
} satisfies Record<string, [string, () => Promise<unknown>]>;

/**
 * Digests of the keys given, made by Redis so their content stays there. The fields and members are sorted first: Redis
 * hands them in any order. The "d" keeps a digest of digits alone from being read as a number.
 */
export const DIGESTS = `local digests = {}
for index, key in ipairs(KEYS) do
  local kind = redis.call('TYPE', key)
  kind = kind.ok or kind
  local parts = {}
  if kind == 'hash' then
    local flat = redis.call('HGETALL', key)
    for at = 1, #flat, 2 do parts[#parts + 1] = flat[at] .. '\\n' .. flat[at + 1] end
  elseif kind == 'set' then
    parts = redis.call('SMEMBERS', key)
  elseif kind == 'string' then
    parts = {redis.call('GET', key)}
  end
  table.sort(parts)
  digests[index] = 'd' .. string.sub(redis.sha1hex(table.concat(parts, '\\n')), 1, 16)
end
return digests`;

/** The small lists the page does not have as they are, and the digest of each of them. */
async function listsUnless(has: Record<string, string>) {
  const entries = Object.entries(LISTS);
  // Before the lists: a change in between only sends that list again next time.
  const made = await redis().evalRo<[], string[]>(
    DIGESTS,
    entries.map(([, [key]]) => key),
    [],
  );
  const digests = Object.fromEntries(entries.map(([name], index) => [name, made[index]]));
  const changed = entries.filter(([name]) => has[name] !== digests[name]);
  const lists = await Promise.all(changed.map(async ([name, [, read]]) => [name, await read()] as const));
  return {digests, lists: Object.fromEntries(lists)};
}

/**
 * The owner's data, for GET /api/data and the answer to a sync: the transactions (bank sync and imported
 * statements), how they are sorted (categories per store, categories changed, stores merged, money in linked to what
 * it pays back, labels and the trips among them), the savings values typed by hand and the statements read from PDFs,
 * the PEA's trades and its shares' prices, how much the hobbies are used, the payslips' figures, the budgets and the savings goals, and the bank connections with their accounts' balances. It leaves out what the page
 * `has` (see Parts), which the page puts back (see ownerAnswer.ts). Its `version` is a fingerprint of all that: the page
 * sends the one it has, and a sync answers "unchanged" when it is the same.
 */
export async function ownerData(has: Parts = {}) {
  const knowsChanges = has.changes === true;
  const [payments, orders, {digests, lists}, pending, balances, current] = await Promise.all([
    paymentsUnless(has.payments, knowsChanges),
    ordersUnless(has.orders, knowsChanges),
    listsUnless((knowsChanges && has.lists) || {}),
    pendingByBank(),
    redis().hgetall<Record<string, Balance>>(BALANCES),
    connections(),
  ]);
  const waiting = Object.values(pending).flat();
  const parts = {payments: payments.id, orders: orders.id, lists: digests};
  // In a fixed order: Redis hands a hash's fields in any order, and the same data must read the same, for its version.
  const always = {
    pending: waiting,
    // The balances of the banks still connected, each the one Tillroll prefers among those its bank sent (a balance
    // saved before that preference changed takes it now, not at the next sync).
    balances: Object.values(inKeyOrder(balances))
      .filter(balance => current.some(item => item.bank === balance.bank))
      .map(balance => ({...balance, amount: (balance.byType && preferredAmount(balance.byType)) ?? balance.amount})),
    connections: current.sort((first, second) => byText(first.id, second.id)),
  };
  // The parts count by their ids, so the version is the same whether they were read or not. Orders Colisée does not
  // count have no id: they count themselves.
  const counted = {...always, parts, orders: orders.id ? null : orders.all};
  return {
    ...lists,
    ...always,
    // Without the payments booked when the page has them: it puts the pending ones after its own.
    transactions: payments.all && [...payments.all, ...waiting],
    booked: payments.all && payments.all.length,
    ...(payments.changed && {changedPayments: payments.changed}),
    orders: orders.all,
    ...(orders.changed && {changedOrders: orders.changed, goneOrders: orders.gone}),
    parts,
    version: createHash('sha1').update(JSON.stringify(counted)).digest('base64url'),
  };
}
