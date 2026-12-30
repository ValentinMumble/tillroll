import type {OwnerData} from '../api';
import type {Categories} from '../categories';
import type {Focus} from '../components/Breakdown';
import type {Row} from '../rows';
import {sampleTransactions} from '../sample';
import {loadLocalData, loadLocalSorting} from '../storage';
import type {
  Balance,
  Budgets,
  CategoryEdit,
  Connection,
  EarlierRules,
  Grants,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Payslips,
  Prices,
  Rules,
  SavingsGoals,
  SavingsStatements,
  SavingsValues,
  ShopOrder,
  TaxNotices,
  TaxRate,
  Trades,
  Transaction,
  Trips,
  Uses,
} from '../types';

export interface Data {
  source: 'sample' | 'statement' | 'owner';
  transactions: Transaction[];
  rules: Rules;
  /** The categories stores had before a day, when changed from one payment on. */
  earlierRules: EarlierRules;
  categories: CategoryEdit[];
  merges: Merges;
  labels: Labels;
  /** The labels marked as trips. */
  trips: Trips;
  paymentCategories: PaymentCategories;
  paybacks: Paybacks;
  /** Pairs of stores marked "not the same" in the duplicates deck. */
  distinct: string[];
  /** Savings accounts' values typed by hand. */
  savingsValues: SavingsValues;
  /** An assurance vie's statements read from their PDFs: the owner's only. */
  savingsStatements?: SavingsStatements;
  /** The shares bought and sold in the PEA, read from its trade notices. */
  trades?: Trades;
  /** Those shares' prices, looked up by the server: the owner's only. */
  prices?: Prices;
  /** The km ridden and the flights by month, from the owner's other apps. */
  uses?: Uses | null;
  /** The payslips' figures read from their PDFs. */
  payslips?: Payslips;
  /** The income tax rate typed from impots.gouv.fr. */
  taxRate?: TaxRate | null;
  /** The tax notices' figures, by the year of the income. */
  taxNotices?: TaxNotices;
  /** The files one does not have, never asked for again (see files.ts). */
  skippedFiles?: string[];
  /** Shares an employer granted (BSPCE, stock options): the owner's only. */
  grants?: Grants;
  budgets: Budgets;
  /** How much to put in savings each month, by the month it starts. */
  savingsGoals?: SavingsGoals;
  /** The savings accounts' keys in the order Money lists them. */
  savingsOrder?: string[];
  /** The bank accounts' balances: the owner's bank sync only. */
  balances?: Balance[];
  connections: Connection[];
  /** Colisée's orders, to show on the payments that paid them: the owner's only (see orders.ts). */
  orders?: ShopOrder[];
  /** The Colisée orders a payment matched, by order key, with its first payment's day (Colisée links them here). */
  orderPayments?: Record<string, string>;
}

export interface Notice {
  tone: 'info' | 'error';
  text: string;
  /** The stores, banks and accounts named in the text, shown as written. */
  names?: string[];
  /** A button beside the text, as Undo after something taken off. */
  action?: {label: string; run: () => void};
}

/** What the changes to the data work with (see useData, which makes them at each render from the files beside this one). */
export interface DataContext {
  data: Data | null;
  /** The data as it is now, for an undo that comes after other changes. */
  dataNow: () => Data | null;
  /** Shows other values at once, saved elsewhere or not to save. */
  show: (update: Partial<Data>) => void;
  setData: (update: Data | null | ((previous: Data | null) => Data | null)) => void;
  categories: Categories;
  rows: Row[];
  setNotice: (notice: Notice | null) => void;
  /** What is under way, for the button that started it. */
  setBusy: (busy: string | null) => void;
  /**
   * Shows a change at once, then saves it: in the store for the owner, in the browser for a visitor. False when it
   * could not be saved (a notice says why).
   */
  change: (update: Partial<Data>, saveOnServer: () => Promise<unknown>) => Promise<boolean>;
  /** The payment list's filter, which follows a store or a label that changes its name. */
  focus: Focus | null;
  setFocus: (focus: Focus | null) => void;
  /** The latest period and no filter, once other data comes in. */
  resetView: () => void;
  isOwner: boolean;
  loadOwner: () => Promise<OwnerData | null>;
}

/** The owner's data as the page holds it: fields an older server (or an older kept copy) may not have start empty. */
export function fromOwner(owner: OwnerData): Data {
  return {
    source: 'owner',
    ...owner,
    rules: owner.rules ?? {},
    earlierRules: owner.earlierRules ?? {},
    categories: owner.categories ?? [],
    merges: owner.merges ?? {},
    labels: owner.labels ?? {},
    trips: owner.trips ?? {},
    paymentCategories: owner.paymentCategories ?? {},
    paybacks: owner.paybacks ?? {},
    distinct: owner.distinct ?? [],
    savingsValues: owner.savingsValues ?? {},
    savingsStatements: owner.savingsStatements ?? {},
    trades: owner.trades ?? {},
    prices: owner.prices ?? {},
    uses: owner.uses ?? null,
    payslips: owner.payslips ?? {},
    taxRate: owner.taxRate ?? null,
    taxNotices: owner.taxNotices ?? {},
    skippedFiles: owner.skippedFiles ?? [],
    grants: owner.grants ?? {},
    budgets: owner.budgets ?? {},
    savingsGoals: owner.savingsGoals ?? {},
    savingsOrder: owner.savingsOrder ?? [],
    balances: owner.balances ?? [],
    connections: owner.connections ?? [],
  };
}

export function localData(): Data | null {
  const saved = loadLocalData();
  if (!saved) return null;
  const transactions = saved.source === 'sample' ? sampleTransactions() : saved.transactions;
  return {source: saved.source, transactions, ...loadLocalSorting(), connections: []};
}

/** The message /api/callback leaves in the address when the bank sends the owner back. */
export function noticeFromAddress(): Notice | null {
  const query = new URLSearchParams(window.location.search);
  const error = query.get('bank-error');
  const connected = query.get('bank') === 'connected';
  if (!error && !connected) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  if (error) return {tone: 'error', text: error};
  return {
    tone: 'info',
    text: `${query.get('name') ?? 'The bank'} is connected: ${query.get('count') ?? 'its'} transactions synced.`,
    names: [query.get('name') ?? ''],
  };
}
