import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {Redis} from '@upstash/redis';
import type {Transaction} from '../../src/types';
import {HttpError} from './http.js';
import {countTraffic} from './traffic.js';

/** The bank sessions (see Session in bank.ts), by "<bank>|<country>". */
export const SESSIONS = 'tillroll:sessions';
/** Booked transactions, by id, each stored lean (see toStored). */
export const TRANSACTIONS = 'tillroll:transactions';
/** A random id, new each time a booked transaction changes: the page reads them again only then (see data.ts). */
export const TRANSACTIONS_VERSION = 'tillroll:transactions-version';
/**
 * The last changes to the booked transactions, the latest last, each the version it made and the ids it wrote: a page
 * a few versions behind is sent those payments, not all of them.
 */
export const TRANSACTIONS_CHANGES = 'tillroll:transactions-changes';
/** Colisée's orders: the owner's other app keeps them on the same store (read only, see orders.ts). */
export const COLISEE_ORDERS = 'colisee:orders';
/**
 * How many times Colisée changed its orders (the field `orders`), how many of those changes COLISEE_CHANGES names
 * (`logged`), and the version COLISEE_PACKED holds (`packed`).
 */
export const COLISEE_VERSIONS = 'colisee:versions';
/** The order keys each of Colisée's last changes wrote or removed, the latest last, or "many". */
export const COLISEE_CHANGES = 'colisee:orders-changes';
/** All of Colisée's orders compressed, as they were at some version: a third of the size. */
export const COLISEE_PACKED = 'colisee:orders-packed';
/**
 * Pending transactions from the last sync of each bank ({ "<bank>|<country>": [...] }): they have no lasting id, so
 * each sync replaces its bank's.
 */
export const PENDING = 'tillroll:pending-by-bank';
/** Categories picked by hand, by store key. */
export const RULES = 'tillroll:rules';
/** The categories a store had before a day, by store key (see EarlierRules in src/types.ts). */
export const EARLIER_RULES = 'tillroll:earlier-rules';
/** Categories changed or added by hand (a list of CategoryEdit). */
export const CATEGORIES = 'tillroll:categories';
/** Pairs of stores marked "not the same" in the duplicates deck ("<key>|<key>", keys sorted). */
export const DISTINCT = 'tillroll:distinct';
/** The values typed for each savings account, by account key: a list of {date, value}. */
export const SAVINGS_VALUES = 'tillroll:savings-values';
/** An assurance vie's statements read from their PDFs, by account key (a SavingsStatement). */
export const SAVINGS_STATEMENTS = 'tillroll:savings-statements';
/** Hash: the shares bought and sold in the PEA, read from its trade notices (src/trades.ts), by notice. */
export const TRADES = 'tillroll:trades';
/** Hash: each share's price day by day, by ISIN, looked up once a day (see prices.ts). */
export const PRICES = 'tillroll:prices';
/** Flightdown's sorties: the owner's other app keeps them on the same store (read only, see uses.ts). */
export const FLIGHTDOWN_SORTIES = 'flightdown:sorties';
/** The km ridden and the flights by month, added up once a day (see uses.ts). */
export const USES = 'tillroll:uses';
/** The payslips' figures read from their PDFs (src/payslip.ts), by month and employer ("2026-11:akeneo"). */
export const PAYSLIPS = 'tillroll:payslips';
/** The income tax rate typed from impots.gouv.fr (see TaxRate), or none. */
export const TAX_RATE = 'tillroll:tax-rate';
/** The tax notices' figures (src/taxNotice.ts), by the year of the income they tax. */
export const TAX_NOTICES = 'tillroll:tax-notices';
/** The files the owner said they do not have ("payslip:2026-12"), a set: never asked for again (see src/files.ts). */
export const SKIPPED_FILES = 'tillroll:skipped-files';
/** A monthly budget per category, by category key. */
export const BUDGETS = 'tillroll:budgets';
/** Hash: how much to put in savings each month, by the first month it holds for ("2026-11"); 0 for none. */
export const SAVINGS_GOALS = 'tillroll:savings-goals';
/** The savings accounts' keys in the order Money lists them (a list); accounts not in it come after. */
export const SAVINGS_ORDER = 'tillroll:savings-order';
/**
 * The Colisée orders a payment here matched (see orders.ts), each with the day of its first payment: Colisée reads it
 * to link those orders to their payment in Tillroll, and only those.
 */
export const ORDER_PAYMENTS = 'tillroll:order-payments';
/** Hash: shares an employer granted (BSPCE, stock options), by a key of their own (see Grant). */
export const GRANTS = 'tillroll:grants';
/** Each bank account's balance at its last sync, by "<bank>|<country>|<account hash>". */
export const BALANCES = 'tillroll:balances';
/** Categories picked for one payment only, by transaction id. */
export const PAYMENT_CATEGORIES = 'tillroll:payment-categories';
/** Labels put on payments by hand, by transaction id. */
export const LABELS = 'tillroll:labels';
/** The labels marked as trips, by label: {from?, to?}, the days set by hand. */
export const TRIPS = 'tillroll:trips';
/** Money in linked by hand to the payment it pays back, by transaction id: the payment's id. */
export const PAYBACKS = 'tillroll:paybacks';
/** Stores merged into another, by store key: the name of the store they are part of. */
export const MERGES = 'tillroll:merges';
/** A bank authorization in progress, by its random state: proves the callback answers a request of the owner. */
export const authState = (state: string) => `tillroll:auth:${state}`;

let client: Redis | null = null;

/** The Upstash Redis client, from the variables Vercel adds when the store is connected. */
export function redis() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new HttpError(503, 'The data store is not connected yet');
  countTraffic('tillroll', url, token);
  // Plain answers: base64, this client's default, is up to a third bigger, and the month's bandwidth is capped.
  client ??= new Redis({url, token, responseEncoding: false});
  return client;
}

/** The values most payments have (from a statement, in euros, booked, with no merchant code): left out when stored. */
const USUAL = {mcc: null, pending: false, currency: 'EUR', source: 'statement'} as const;
type Usual = keyof typeof USUAL;

/** A transaction as stored: without its id, the hash field, and without a value it shares with USUAL. */
export type StoredTransaction = Omit<Transaction, 'id' | Usual> & Partial<Pick<Transaction, 'id' | Usual>>;

/** A transaction as stored (see StoredTransaction). */
export function toStored(transaction: Transaction): StoredTransaction {
  const stored: StoredTransaction = {...transaction};
  delete stored.id;
  for (const name of Object.keys(USUAL) as Usual[]) if (stored[name] === USUAL[name]) delete stored[name];
  return stored;
}

/**
 * A stored transaction in full. One stored whole, with its id and every value, reads the same, with its fields in
 * the same order.
 */
export function fromStored(id: string, stored: StoredTransaction): Transaction {
  return {id, ...USUAL, ...stored};
}

/** How many changes TRANSACTIONS_CHANGES keeps: a page further behind is sent all the payments. */
const CHANGES_KEPT = 100;

/** Whether two transactions are stored the same (a value left undefined is not stored). */
const storedSame = (first: StoredTransaction, second: StoredTransaction) =>
  isDeepStrictEqual(JSON.parse(JSON.stringify(first)), JSON.parse(JSON.stringify(second)));

/**
 * Writes the transactions that changed, by id, in chunks: Upstash caps the size of one request. A sync brings the last
 * ten days each time, mostly as they are already: writing those would make every page read all the payments again.
 */
export async function saveTransactions(transactions: Transaction[]) {
  const store = redis();
  for (let start = 0; start < transactions.length; start += 500) {
    const chunk = transactions.slice(start, start + 500);
    const ids = chunk.map(transaction => transaction.id);
    const kept = (await store.hmget<Record<string, StoredTransaction | null>>(TRANSACTIONS, ...ids)) ?? {};
    const changed = chunk.filter(transaction => {
      const before = kept[transaction.id];
      return !before || !storedSame(toStored(fromStored(transaction.id, before)), toStored(transaction));
    });
    if (changed.length === 0) continue;
    const version = randomUUID();
    await store
      .multi()
      .hset(TRANSACTIONS, Object.fromEntries(changed.map(transaction => [transaction.id, toStored(transaction)])))
      .set(TRANSACTIONS_VERSION, version)
      .rpush(TRANSACTIONS_CHANGES, [version, ...changed.map(transaction => transaction.id)])
      .ltrim(TRANSACTIONS_CHANGES, -CHANGES_KEPT, -1)
      .exec();
  }
}
