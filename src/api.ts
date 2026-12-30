import type {
  Balance,
  Budgets,
  SavingsGoals,
  CategoryEdit,
  CategoryKey,
  Connection,
  EarlierRules,
  Grant,
  Grants,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Payslip,
  Payslips,
  Prices,
  Rules,
  TaxNotice,
  TaxNotices,
  TaxRate,
  SavingsRecord,
  SavingsStatement,
  SavingsStatements,
  SavingsValues,
  Trade,
  Trades,
  Transaction,
  Trip,
  Trips,
  Uses,
  ShopOrder,
} from './types';
import {wholeOwnerData, type OwnerAnswer} from './ownerAnswer';

/**
 * Why a request failed when there is nothing to do but try again: Tillroll could not be reached at all (no network, or a
 * Wi-Fi login page answered instead), or it broke down there without saying what is wrong (its store down or full).
 */
export type Outage = 'connection' | 'server';

export class RequestError extends Error {
  readonly status: number;
  readonly outage: Outage | null;

  constructor(status: number, message: string, outage: Outage | null = null) {
    super(message);
    this.status = status;
    this.outage = outage;
  }
}

/** The outage an error tells of; null when it says what went wrong, for the owner to read. */
export const outageOf = (error: unknown) => (error instanceof RequestError ? error.outage : null);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  // Owner mode rides on the session cookie the server set (see signIn).
  // Offline (the app opens with no network, see public/sw.js): a plain message rather than the browser's own.
  const response = await fetch(path, {...init, headers, credentials: 'same-origin'}).catch(() => {
    throw new RequestError(0, 'No connection to Tillroll', 'connection');
  });
  const data: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const message = (data as {error?: string} | undefined)?.error;
    // 500 is what api/_lib/http.ts answers to an error it does not know; with no message, Vercel answered instead.
    const isBroken = response.status === 500 || (response.status > 500 && message === undefined);
    throw new RequestError(
      response.status,
      message ?? `The server answered ${response.status}`,
      isBroken ? 'server' : null,
    );
  }
  // A page instead of data (a café's or a hotel's Wi-Fi login): an error, never empty data shown or kept on this device.
  if (data === undefined)
    throw new RequestError(response.status, 'No answer from Tillroll: check the connection', 'connection');
  return data as T;
}

/** Checks the owner key; the server answers with a cookie that keeps this browser in owner mode for a year. */
export function signIn(key: string) {
  return request<{ok: true}>('/api/login', {method: 'POST', body: JSON.stringify({key})});
}

export function signOut() {
  return request<{ok: true}>('/api/logout', {method: 'POST', body: '{}'});
}

/** The ids of the booked payments and of the orders, and a digest of each of the small lists. */
export interface OwnerParts {
  payments?: string;
  orders?: string;
  lists?: Record<string, string>;
}

/** What to tell the server the page has; `changes`: this page reads an answer with only what changed. */
const partsOf = (held: OwnerData | null) => ({...held?.parts, changes: true});

export interface OwnerData {
  transactions: Transaction[];
  rules: Rules;
  earlierRules: EarlierRules;
  categories: CategoryEdit[];
  merges: Merges;
  labels: Labels;
  trips: Trips;
  paymentCategories: PaymentCategories;
  paybacks: Paybacks;
  /** Pairs of stores marked "not the same". */
  distinct: string[];
  savingsValues: SavingsValues;
  savingsStatements?: SavingsStatements;
  trades?: Trades;
  prices?: Prices;
  /** The km ridden and the flights, by month. */
  uses?: Uses | null;
  payslips?: Payslips;
  taxRate?: TaxRate | null;
  taxNotices?: TaxNotices;
  /** The files the owner does not have (see src/files.ts). */
  skippedFiles?: string[];
  grants?: Grants;
  budgets: Budgets;
  /** How much to put in savings each month, by the month it starts. */
  savingsGoals?: SavingsGoals;
  /** The savings accounts' keys in the order Money lists them. */
  savingsOrder?: string[];
  balances: Balance[];
  connections: Connection[];
  /** Colisée's orders, to show on the payments that paid them (see orders.ts). */
  orders?: ShopOrder[];
  /** The Colisée orders a payment matched, by order key, with its first payment's day (Colisée links them here). */
  orderPayments?: Record<string, string>;
  /** A fingerprint of the data (see api/_lib/data.ts): a sync answers "unchanged" when the page has this one. */
  version?: string;
  /** How many of the transactions are booked: they come first, the pending ones after. */
  booked?: number;
  /** What the page has of all that, to not be sent it again (see Parts in api/_lib/data.ts). */
  parts?: OwnerParts;
}

/** Owner only, like every call below. `held`, the data the page has, completes the answer: what it has is not sent. */
export async function fetchOwnerData(held: OwnerData | null) {
  const query = new URLSearchParams({has: JSON.stringify(partsOf(held))});
  return wholeOwnerData(await request<OwnerAnswer>(`/api/data?${query}`), held);
}

/** The address of the bank's login page, for a bank by its Enable Banking name and country. */
export async function startBankConnection(bank?: {name: string; country: string}) {
  return (await request<{url: string}>('/api/connect', {method: 'POST', body: JSON.stringify(bank ?? {})})).url;
}

/** The banks Enable Banking reads personal accounts of in a country. */
export async function fetchBanks(country: string) {
  return (await request<{banks: string[]}>(`/api/banks?country=${encodeURIComponent(country)}`)).banks;
}

/** What a sync answers: its counts when it ran, and the owner's data after it either way. */
export interface SyncResult {
  synced: boolean;
  syncedAt?: string;
  booked?: number;
  pending?: number;
  errors?: string[];
  /** Why the sync failed, when the page asked for one only if due (the data still comes). */
  error?: string;
  /** The data, unless it is still the version the page sent: then `unchanged`. */
  data?: OwnerData;
  unchanged?: boolean;
}

/**
 * Syncs the banks, or with `due` only those last synced more than 5 minutes ago, and answers with the data, or only
 * that it is unchanged when it is still `version`. `held`, the data the page has, completes the answer.
 */
export async function syncBank(due: boolean, version: string | undefined, held: OwnerData | null): Promise<SyncResult> {
  const {data, ...result} = await request<Omit<SyncResult, 'data'> & {data?: OwnerAnswer}>('/api/sync', {
    method: 'POST',
    body: JSON.stringify({due, version, has: partsOf(held)}),
  });
  return data ? {...result, data: wholeOwnerData(data, held)} : result;
}

/** Ends the access to one bank, by its connection id. */
export function disconnectBank(bank: string) {
  return request<{ok: true}>('/api/disconnect', {method: 'POST', body: JSON.stringify({bank})});
}

export function saveRule(store: string, category: CategoryKey | null) {
  return request<{ok: true}>('/api/sorting?part=rules', {method: 'PUT', body: JSON.stringify({store, category})});
}

/** A store's category from one payment on, and the categories it keeps before (see EarlierRules). */
export function saveRuleFrom(store: string, category: CategoryKey | null, earlier: EarlierRules[string]) {
  return request<{ok: true}>('/api/sorting?part=earlier-rules', {
    method: 'PUT',
    body: JSON.stringify({store, category, earlier}),
  });
}

export function saveCategories(categories: CategoryEdit[]) {
  return request<{ok: true}>('/api/sorting?part=categories', {method: 'PUT', body: JSON.stringify({categories})});
}

/** Merges a store into another (by its name), or separates it again with null. */
export function saveMerge(store: string, into: string | null) {
  return request<{ok: true}>('/api/sorting?part=merges', {method: 'PUT', body: JSON.stringify({store, into})});
}

/** Categories picked for single payments (null gives a payment back to its store's category). */
export function savePaymentCategories(categories: Record<string, CategoryKey | null>) {
  return request<{ok: true}>('/api/sorting?part=payment-categories', {
    method: 'PUT',
    body: JSON.stringify({categories}),
  });
}

/** Money in linked to the payment it pays back (null takes the link off). */
export function savePaybacks(paybacks: Record<string, string | null>) {
  return request<{ok: true}>('/api/sorting?part=paybacks', {method: 'PUT', body: JSON.stringify({paybacks})});
}

/** Pairs of stores marked "not the same" in the duplicates deck. */
/** A savings account's values typed by hand, all of them, and the name of one added by hand (null takes it off). */
export function saveSavingsValues(account: string, record: SavingsRecord | null) {
  return request<{ok: true}>('/api/sorting?part=savings-values', {
    method: 'PUT',
    body: JSON.stringify({account, ...(record ?? {values: []})}),
  });
}

/** An assurance vie's statements read from their PDFs, all of them (null takes them off). */
export function saveSavingsStatement(account: string, statement: SavingsStatement | null) {
  return request<{ok: true}>('/api/sorting?part=savings-statements', {
    method: 'PUT',
    body: JSON.stringify({account, statement}),
  });
}

/** Shares bought and sold in the PEA, by notice (null takes one off); it answers the shares' prices when some are added. */
export function saveTrades(trades: Record<string, Trade | null>) {
  return request<{ok: true; prices?: Prices}>('/api/sorting?part=trades', {
    method: 'PUT',
    body: JSON.stringify({trades}),
  });
}

/** Looks up the prices of the PEA's shares again, and answers them. */
export function checkPrices() {
  return request<{ok: true; prices: Prices}>('/api/sorting?part=prices', {method: 'PUT', body: '{}'});
}

/** Payslips' figures by month and employer (see payslipKey); null takes one off. */
export function savePayslips(payslips: Record<string, Payslip | null>) {
  return request<{ok: true}>('/api/sorting?part=payslips', {method: 'PUT', body: JSON.stringify({payslips})});
}

/** Tax notices' figures by the year of the income (null takes one off). */
export function saveTaxNotices(notices: Record<string, TaxNotice | null>) {
  return request<{ok: true}>('/api/sorting?part=tax-notices', {method: 'PUT', body: JSON.stringify({notices})});
}

/** A file the owner does not have ("payslip:2026-12"), or asks for again. */
export function saveSkippedFile(file: string, skipped: boolean) {
  return request<{ok: true}>('/api/sorting?part=skipped-files', {method: 'PUT', body: JSON.stringify({file, skipped})});
}

/** The income tax rate typed from impots.gouv.fr (null takes it off). */
export function saveTaxRate(taxRate: TaxRate | null) {
  return request<{ok: true}>('/api/sorting?part=tax-rate', {method: 'PUT', body: JSON.stringify({taxRate})});
}

/** How much to put in savings each month from a month on, 0 for none (null takes that change off). */
/** The savings accounts' keys in the order Money lists them. */
export function saveSavingsOrder(order: string[]) {
  return request<{ok: true}>('/api/sorting?part=savings-order', {method: 'PUT', body: JSON.stringify({order})});
}

export function saveOrderPayments(days: Record<string, string>) {
  return request<{ok: true}>('/api/sorting?part=order-payments', {method: 'PUT', body: JSON.stringify({days})});
}

export function saveSavingsGoal(month: string, amount: number | null) {
  return request<{ok: true}>('/api/sorting?part=savings-goal', {method: 'PUT', body: JSON.stringify({month, amount})});
}

/** Shares an employer granted, by key (null takes one off). */
export function saveGrants(grants: Record<string, Grant | null>) {
  return request<{ok: true}>('/api/sorting?part=grants', {method: 'PUT', body: JSON.stringify({grants})});
}

/** A category's monthly budget (null takes it off). */
export function saveBudget(category: CategoryKey, amount: number | null) {
  return request<{ok: true}>('/api/sorting?part=budgets', {method: 'PUT', body: JSON.stringify({category, amount})});
}

export function saveDistinct(pairs: string[]) {
  return request<{ok: true}>('/api/sorting?part=distinct', {method: 'PUT', body: JSON.stringify({pairs})});
}

/** Marks a label as a trip, with its days when set by hand (null unmarks it). */
export function saveTrip(label: string, trip: Trip | null) {
  return request<{ok: true}>('/api/sorting?part=trips', {method: 'PUT', body: JSON.stringify({label, trip})});
}

/** The labels of some payments, each one's full list (empty takes them off). */
export function saveLabels(labels: Labels) {
  return request<{ok: true}>('/api/sorting?part=labels', {method: 'PUT', body: JSON.stringify({labels})});
}

export function importStatement(transactions: Transaction[]) {
  return request<{saved: number}>('/api/import', {method: 'POST', body: JSON.stringify({transactions})});
}
