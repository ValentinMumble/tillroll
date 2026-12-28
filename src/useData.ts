import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  disconnectBank,
  fetchOwnerData,
  importStatement,
  type OwnerData,
  RequestError,
  type Outage,
  outageOf,
  saveBudget,
  saveCategories,
  saveDistinct,
  saveLabels,
  saveTrip,
  saveMerge,
  savePaybacks,
  savePaymentCategories,
  saveRule,
  saveRuleFrom,
  savePayslips,
  saveTaxNotices,
  saveSkippedFile,
  saveSavingsGoal,
  saveOrderPayments,
  saveSavingsOrder,
  saveTaxRate,
  saveTrades,
  saveSavingsStatement,
  saveSavingsValues,
  signIn,
  signOut,
  startBankConnection,
  syncBank,
} from './api';
import {type Category, categoriesFrom, editsFrom, newCategoryKey} from './categories';
import type {Focus} from './components/Breakdown';
import {findDuplicates} from './duplicates';
import {freshPayments} from './freshPayments';
import {importNames, importWords, readFiles, type ReadFiles} from './importFiles';
import {labelsByLastUse, withLabel, withoutLabel} from './labels';
import {dayLabel, periodLabel, today} from './periods';
import {forgetOwnerKey, isOwnerBrowser, keepOwnerKey, pendingOwnerKey} from './owner';
import {forgetCachedOwnerData, loadCachedOwnerData, saveCachedOwnerData} from './ownerCache';
import {type Row, storesToSort, toRows} from './rows';
import {sampleTransactions} from './sample';
import {loadLocalData, loadLocalSorting, saveLocalData, saveLocalSorting} from './storage';
import {withSavingsCategory} from './savings';
import {mergedInto, storeKey as keyOfStore} from './stores';
import {withoutCardChecks, withoutCoveredTotals, withoutOverlap, withoutTwins} from './transactions';
import {messageOf, paymentCount} from './text';
import {tripKeyOf} from './trips';
import type {
  Balance,
  Budgets,
  SavingsGoals,
  CategoryEdit,
  CategoryKey,
  Connection,
  EarlierRules,
  Grants,
  Labels,
  Merges,
  Paybacks,
  PaymentCategories,
  Payslip,
  Payslips,
  Prices,
  Rules,
  SavingsRecord,
  SavingsStatement,
  SavingsStatements,
  SavingsValues,
  ShopOrder,
  TaxNotice,
  TaxNotices,
  TaxRate,
  Trades,
  Transaction,
  Trip,
  Trips,
  Uses,
} from './types';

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

/** How long the payments a fetch brings in stay new: long enough for their rows to slide in. */
const FRESH_MS = 6000;

/** How long a notice that says what was done stays, long enough to read it and tap its Undo. */
const NOTICE_MS = 10_000;

/**
 * A sync older than this runs again when the owner opens the page (the server has the same rule, see api/sync.ts): so
 * each visit brings the new payments, while opening the app twice in a row syncs once. The banks do not count syncs the
 * owner starts against their few a day.
 */
const SYNC_AFTER = 5 * 60_000;

/** Whether a bank with access was last synced more than 5 minutes ago. */
const syncDue = (connections: Connection[]) =>
  connections.some(item => !item.expired && (!item.syncedAt || Date.now() - Date.parse(item.syncedAt) > SYNC_AFTER));

/** Back at the front after this long away, the page fetches again (iOS keeps a home-screen app as it was). */
const BACK_AFTER = 60_000;

/** The owner's data as the page holds it: fields an older server (or an older kept copy) may not have start empty. */
function fromOwner(owner: OwnerData): Data {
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

function localData(): Data | null {
  const saved = loadLocalData();
  if (!saved) return null;
  const transactions = saved.source === 'sample' ? sampleTransactions() : saved.transactions;
  return {source: saved.source, transactions, ...loadLocalSorting(), connections: []};
}

/** The message /api/callback leaves in the address when the bank sends the owner back. */
function noticeFromAddress(): Notice | null {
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

/** What the data changes in the view: the payment list's filter, and going back to the latest period. */
interface View {
  focus: Focus | null;
  setFocus: (focus: Focus | null) => void;
  /** The latest period and no filter, once other data comes in. */
  resetView: () => void;
}

/**
 * The data Tillroll shows and every way to change it: the owner's (loaded, kept on the device, synced from the banks,
 * saved to the store) or a visitor's (the sample or their statements, in their browser), with the rows read from it
 * and what the views need from them. A change shows at once, then saves.
 */
export function useData({focus, setFocus, resetView}: View) {
  const [isOwner, setIsOwner] = useState(isOwnerBrowser);
  const [data, setData] = useState<Data | null>(() => (isOwnerBrowser() ? null : localData()));
  const [loading, setLoading] = useState(isOwner);
  // The owner's first load, from the saved copy to the fresh data and the sync it may need.
  const [starting, setStarting] = useState(isOwner);
  const [notice, setNotice] = useState<Notice | null>(noticeFromAddress);
  const [busy, setBusy] = useState<string | null>(null);
  // Why the last load or sync did not get through: the Sync key says so (its light red) until one does.
  const [outage, setOutage] = useState<Outage | null>(null);

  /** Back to the public version, for instance after the owner key changed. */
  const leaveOwnerMode = useCallback((message: string) => {
    forgetOwnerKey();
    void forgetCachedOwnerData();
    void signOut().catch(() => undefined);
    setIsOwner(false);
    setData(localData());
    setLoading(false);
    setNotice({tone: 'error', text: message});
  }, []);

  // Changes being saved: a load that overlaps one starts again, since its answer may not have it (see change).
  const edits = useRef(0);

  // The payments the page shows, to tell the ones a fetch brings in (none on the first load: all would be new).
  const shown = useRef<Transaction[] | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const noteFetched = useCallback((transactions: Transaction[]) => {
    // A fetch that brings nothing (the sync right after the first load) leaves the rows still sliding in alone.
    const found = shown.current ? freshPayments(shown.current, transactions) : new Set<string>();
    if (found.size > 0) setFresh(found);
    shown.current = transactions;
  }, []);
  // A fresh row slides in once: after a few seconds it is an ordinary one, so a view opened later shows it still.
  useEffect(() => {
    if (fresh.size === 0) return;
    const timer = window.setTimeout(() => setFresh(new Set()), FRESH_MS);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  // The bank connections the page shows, to tell whether opening it will sync (see sync).
  const shownConnections = useRef<Connection[]>([]);
  // The version of the data on screen, as the server sent it: a sync then answers "unchanged" rather than all of it
  // again. None once the page changes it (see change).
  const shownVersion = useRef<string | undefined>(undefined);
  // The data as the server last sent it, whatever the page changed since: what an answer leaves out comes from it.
  const held = useRef<OwnerData | null>(null);
  /** Shows the owner's data, from the server or the copy kept on this device. */
  const showOwner = useCallback(
    (owner: OwnerData) => {
      noteFetched(owner.transactions);
      shownConnections.current = owner.connections ?? [];
      shownVersion.current = owner.version;
      held.current = owner;
      setData(fromOwner(owner));
    },
    [noteFetched],
  );

  const ownerFailed = useCallback(
    (error: unknown) => {
      if (error instanceof RequestError && error.status === 403)
        leaveOwnerMode('This owner key is not valid: you see the public version.');
      else if (outageOf(error) && shownConnections.current.length > 0) setOutage(outageOf(error));
      else setNotice({tone: 'error', text: messageOf(error)});
    },
    [leaveOwnerMode],
  );

  const loadOwner = useCallback(async () => {
    try {
      let owner: OwnerData;
      let before: number;
      do {
        before = edits.current;
        owner = await fetchOwnerData(held.current);
      } while (edits.current !== before);
      showOwner(owner);
      setOutage(null);
      void saveCachedOwnerData(owner);
      return owner;
    } catch (error) {
      ownerFailed(error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [ownerFailed, showOwner]);

  // A sync answers with the data after it, so a slow connection downloads it once, and not at all when it is still
  // the version on screen. A change saved meanwhile may be missing from it: the data comes again then (see loadOwner).
  // With `due`, the server syncs only when a bank was last synced more than 5 minutes ago, and "Syncing…" shows only
  // when the data on screen says so.
  const sync = useCallback(
    async (due = false) => {
      const marked = !due || syncDue(shownConnections.current);
      if (marked) setBusy('sync');
      try {
        const before = edits.current;
        const result = await syncBank(due, shownVersion.current, held.current);
        setOutage(null);
        if (edits.current !== before) await loadOwner();
        else if (result.data) {
          showOwner(result.data);
          void saveCachedOwnerData(result.data);
        }
        if (result.error) setNotice({tone: 'error', text: result.error});
        return result;
      } catch (error) {
        if (due || outageOf(error)) ownerFailed(error);
        else setNotice({tone: 'error', text: messageOf(error)});
        return null;
      } finally {
        if (marked) setBusy(null);
      }
    },
    [loadOwner, ownerFailed, showOwner],
  );

  // The fresh data, after a sync when a bank with access was last synced more than 5 minutes ago: one call when data is
  // on screen already. With nothing to show yet, the data comes first and the sync after, so a sync never holds up the
  // first screen. One at a time. `npm run dev` only loads the data: it shares the site's store and often has no key to
  // the banks, so there only Sync asks them.
  const refreshing = useRef(false);
  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      if (import.meta.env.DEV) await loadOwner();
      else if (shown.current) await sync(true);
      else {
        const owner = await loadOwner();
        if (owner && syncDue(owner.connections ?? [])) await sync(true);
      }
    } finally {
      refreshing.current = false;
    }
  }, [loadOwner, sync]);

  // Once, when the page opens (StrictMode runs effects twice in development: one sync is enough).
  const started = useRef(false);
  useEffect(() => {
    if (!isOwner || started.current) return;
    started.current = true;
    const start = async () => {
      try {
        // The data kept on this device from the last visit shows at once; the fresh data replaces it when it comes.
        const cached = await loadCachedOwnerData();
        if (cached) {
          showOwner(cached);
          setLoading(false);
        }
        // A key from a #owner= address or the footer becomes the year-long cookie, then leaves the page's storage.
        const key = pendingOwnerKey();
        if (key) {
          try {
            await signIn(key);
            forgetOwnerKey();
          } catch (error) {
            if (error instanceof RequestError && error.status === 403) {
              leaveOwnerMode('This owner key is not valid: you see the public version.');
              return;
            }
          }
        }
        await refresh();
      } finally {
        setStarting(false);
      }
    };
    void start();
  }, [isOwner, leaveOwnerMode, refresh, showOwner]);

  // Back at the front after a minute or more away, the same as on opening: iOS often keeps a home-screen app in
  // memory, and shows it again as it was.
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    if (!isOwner) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current === null ? 0 : Date.now() - hiddenAt.current;
      hiddenAt.current = null;
      if (away >= BACK_AFTER && !starting) void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isOwner, refresh, starting]);

  // The data as it is now, for an undo that comes after other changes (its closure would hold the data of its day).
  const dataNow = useRef<Data | null>(data);
  useEffect(() => {
    dataNow.current = data;
  }, [data]);

  // A notice that says what was done goes by itself after a while; an error stays until closed.
  useEffect(() => {
    if (!notice || notice.tone === 'error') return;
    const timer = window.setTimeout(() => setNotice(shown => (shown === notice ? null : shown)), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const categories = useMemo(() => categoriesFrom(data?.categories ?? []), [data?.categories]);
  const builtRows = useMemo(() => {
    if (!data) return [];
    const transactions = withoutCardChecks(
      withoutCoveredTotals(
        data.source === 'owner' ? withoutOverlap(withoutTwins(data.transactions)) : data.transactions,
      ),
    );
    return toRows(transactions, {
      rules: data.rules,
      earlierRules: data.earlierRules,
      categories,
      merges: data.merges,
      labels: data.labels,
      paymentCategories: data.paymentCategories,
      paybacks: data.paybacks,
      // A bank account is named after its holder: transfers naming them are between their own accounts.
      me: data.connections.flatMap(connection => connection.accounts.map(account => account.name)),
      orders: data.orders,
    });
  }, [data, categories]);

  // The account holders each bank names, as it writes them: a livret's moves name them at its own bank.
  const holders = useMemo(() => {
    const byBank: Record<string, string[]> = {};
    for (const connection of data?.connections ?? []) {
      byBank[connection.bank] = [
        ...(byBank[connection.bank] ?? []),
        ...connection.accounts.map(account => account.name),
      ];
    }
    return byBank;
  }, [data?.connections]);

  // The moves to and from the savings accounts Money lists get the Savings category, out of the totals like the rest.
  const rows = useMemo(
    () => withSavingsCategory(builtRows, data?.savingsValues ?? {}, holders),
    [builtRows, data?.savingsValues, holders],
  );

  // Every label in use, the one on the latest payment first, offered while typing one.
  const labelNames = useMemo(() => {
    const days = new Map((data?.transactions ?? []).map(transaction => [transaction.id, transaction.date]));
    return labelsByLastUse(data?.labels ?? {}, id => days.get(id));
  }, [data?.labels, data?.transactions]);

  // Look-alike stores, for the duplicates deck (pairs marked "not the same" stay out).
  const duplicates = useMemo(() => findDuplicates(rows, new Set(data?.distinct ?? [])), [rows, data?.distinct]);

  // Stores with an unsure category, in every currency: categories are per store.
  const toSort = useMemo(() => storesToSort(rows), [rows]);

  /**
   * Shows a change at once, then saves it: in the store for the owner, in the browser for a visitor. False when it
   * could not be saved (a notice says why).
   */
  async function change(update: Partial<Data>, saveOnServer: () => Promise<unknown>) {
    if (!data) return false;
    setData(previous => previous && {...previous, ...update});
    if (dataNow.current) dataNow.current = {...dataNow.current, ...update};
    if (data.source !== 'owner') {
      saveLocalSorting(update);
      return true;
    }
    // The data on screen is no longer a version the server sent: the next sync brings all of it, so a change that
    // failed to save does not stay on screen.
    shownVersion.current = undefined;
    edits.current += 1;
    try {
      await saveOnServer();
      return true;
    } catch (error) {
      setNotice({tone: 'error', text: messageOf(error)});
      return false;
    } finally {
      edits.current += 1;
    }
  }

  /** The stores' earlier categories dropped: a category for a whole store covers its past payments too. */
  function withoutEarlier(earlierRules: EarlierRules, storeKeys: string[]) {
    if (!storeKeys.some(key => earlierRules[key])) return earlierRules;
    const kept = {...earlierRules};
    for (const key of storeKeys) delete kept[key];
    return kept;
  }

  async function changeCategory(storeKey: string, category: CategoryKey | null) {
    if (!data) return;
    const rules = {...data.rules};
    if (category) rules[storeKey] = category;
    else delete rules[storeKey];
    const earlierRules = withoutEarlier(data.earlierRules, [storeKey]);
    await change({rules, earlierRules}, () => saveRule(storeKey, category));
  }

  /** The category list as the editor leaves it. */
  async function saveCategoryList(list: Category[]) {
    const edits = editsFrom(list);
    await change({categories: edits}, () => saveCategories(edits));
  }

  /**
   * Merges stores into one (by its name). The merged store keeps its category, or takes the first one picked by hand
   * among the stores merged into it, so no choice is lost.
   */
  async function mergeStores(storeKeys: string[], into: string) {
    if (!data) return;
    const {merges, freed} = mergedInto(data.merges, storeKeys, into);
    const targetKey = keyOfStore(into);
    const inherited = data.rules[targetKey] ? undefined : storeKeys.map(key => data.rules[key]).find(Boolean);
    const rules = inherited ? {...data.rules, [targetKey]: inherited} : data.rules;
    if (focus?.type === 'store' && storeKeys.includes(focus.key)) setFocus(null);
    await change({merges, rules}, async () => {
      await Promise.all([...freed.map(key => saveMerge(key, null)), ...storeKeys.map(key => saveMerge(key, into))]);
      if (inherited) await saveRule(targetKey, inherited);
    });
  }

  /** A savings account's values typed by hand, all of them, or an account added by hand (null takes it off). */
  async function setSavings(account: string, record: SavingsRecord | null) {
    if (!data) return;
    const savingsValues = {...data.savingsValues};
    if (record) savingsValues[account] = record;
    else delete savingsValues[account];
    await change({savingsValues}, () => saveSavingsValues(account, record));
  }

  /** An account added by hand taken off with its values, or a value typed taken off; its Undo puts it back. */
  async function removeSavings(account: string, date: string | null) {
    const record = data?.savingsValues[account];
    if (!record) return;
    const removed = date === null ? null : record.values.find(item => item.date === date);
    if (date !== null && !removed) return;
    const values = record.values.filter(item => item.date !== date);
    await setSavings(account, date === null ? null : record.name || values.length ? {...record, values} : null);
    setNotice({
      tone: 'info',
      text: removed
        ? `The value of ${dayLabel(removed.date, true)} is taken off.`
        : `${record.name ?? 'The account'} is taken off, with its values.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const now = dataNow.current?.savingsValues[account];
          const back = removed
            ? {...record, ...now, values: [...(now?.values ?? []).filter(item => item.date !== removed.date), removed]}
            : record;
          const savingsValues = {...dataNow.current?.savingsValues, [account]: back};
          void change({savingsValues}, () => saveSavingsValues(account, back));
        },
      },
    });
  }

  /** A category's monthly budget (null takes it off, with an Undo). */
  async function setBudget(category: CategoryKey, amount: number | null) {
    if (!data) return;
    const before = data.budgets[category];
    const budgets = {...data.budgets};
    if (amount === null) delete budgets[category];
    else budgets[category] = amount;
    await change({budgets}, () => saveBudget(category, amount));
    if (amount !== null || before === undefined) return;
    setNotice({
      tone: 'info',
      text: `The budget of ${categories.byKey[category]?.label ?? category} is taken off.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const restored = {...dataNow.current?.budgets, [category]: before};
          void change({budgets: restored}, () => saveBudget(category, before));
        },
      },
    });
  }

  /** A pair of stores marked "not the same" in the duplicates deck. */
  async function markDistinct(pair: string) {
    if (!data) return;
    await change({distinct: [...data.distinct, pair]}, () => saveDistinct([pair]));
  }

  /**
   * The category of some payments: for their stores (every payment there, past and future, and the payments given
   * back to their store), for their stores from these payments on (the earlier ones keep the category they had), or
   * for these payments only. null goes back to the automatic category. A notice says what changed, with an Undo
   * (not in the deck, which has its own Back).
   */
  async function categorize(targets: Row[], category: CategoryKey | null, scope: string, undo = true) {
    if (!data) return;
    if (undo) noteCategorized(targets, category, scope);
    const paymentCategories = {...data.paymentCategories};
    const paymentChanges: Record<string, CategoryKey | null> = {};
    if (scope === 'from') {
      const rules = {...data.rules};
      const earlierRules = {...data.earlierRules};
      // Each store from its first payment among these on.
      const firsts = new Map<string, string>();
      for (const row of targets) {
        const first = firsts.get(row.storeKey);
        if (!first || row.date < first) firsts.set(row.storeKey, row.date);
      }
      for (const [key, day] of firsts) {
        const history = earlierRules[key] ?? [];
        // What the store had just before that day, kept for the payments before it.
        const before = history.find(item => day < item.until)?.category ?? rules[key] ?? null;
        const kept = history.filter(item => item.until <= day);
        const earlier = before === category ? kept : [...kept, {until: day, category: before}];
        if (earlier.length) earlierRules[key] = earlier;
        else delete earlierRules[key];
        if (category) rules[key] = category;
        else delete rules[key];
      }
      for (const row of targets) {
        if (!paymentCategories[row.id]) continue;
        delete paymentCategories[row.id];
        paymentChanges[row.id] = null;
      }
      await change({rules, earlierRules, paymentCategories}, async () => {
        await Promise.all([...firsts.keys()].map(key => saveRuleFrom(key, category, earlierRules[key] ?? [])));
        if (Object.keys(paymentChanges).length) await savePaymentCategories(paymentChanges);
      });
      return;
    }
    if (scope === 'payment') {
      for (const row of targets) {
        if (category) paymentCategories[row.id] = category;
        else delete paymentCategories[row.id];
        paymentChanges[row.id] = category;
      }
      await change({paymentCategories}, () => savePaymentCategories(paymentChanges));
      return;
    }
    const rules = {...data.rules};
    const stores = [...new Set(targets.map(row => row.storeKey))];
    for (const key of stores) {
      if (category) rules[key] = category;
      else delete rules[key];
    }
    for (const row of targets) {
      if (!paymentCategories[row.id]) continue;
      delete paymentCategories[row.id];
      paymentChanges[row.id] = null;
    }
    const earlierRules = withoutEarlier(data.earlierRules, stores);
    await change({rules, earlierRules, paymentCategories}, async () => {
      await Promise.all(stores.map(key => saveRule(key, category)));
      if (Object.keys(paymentChanges).length) await savePaymentCategories(paymentChanges);
    });
  }

  /**
   * Says what a change of category did ("3 payments ignored", "Lidl is in Groceries now"), with an Undo that puts the
   * stores' categories and the payments' own back as they were.
   */
  function noteCategorized(targets: Row[], category: CategoryKey | null, scope: string) {
    if (!data || targets.length === 0) return;
    const before = {rules: data.rules, earlierRules: data.earlierRules, paymentCategories: data.paymentCategories};
    const stores = scope === 'payment' ? [] : [...new Set(targets.map(row => row.storeKey))];
    const payments = targets.map(row => row.id);
    const label = category ? (categories.byKey[category]?.label ?? category) : null;
    const names = [...new Set(targets.map(row => row.store))];
    const who =
      scope === 'payment' ? paymentCount(targets.length) : names.length === 1 ? names[0] : `${names.length} stores`;
    const plural = scope === 'payment' ? targets.length > 1 : names.length > 1;
    const from = scope === 'from' ? ` from ${dayLabel([...targets].map(row => row.date).sort()[0], true)} on` : '';
    const text =
      category === 'ignored'
        ? `${who} ${plural ? 'are' : 'is'} ignored${from}.`
        : label
          ? `${who} ${plural ? 'are' : 'is'} in ${label} now${from}.`
          : `${who} ${plural ? 'go' : 'goes'} back to the automatic category${from}.`;
    setNotice({
      tone: 'info',
      text,
      names,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const now = dataNow.current;
          if (!now) return;
          const rules = {...now.rules};
          const earlierRules = {...now.earlierRules};
          const paymentCategories = {...now.paymentCategories};
          const paymentChanges: Record<string, CategoryKey | null> = {};
          for (const key of stores) {
            if (before.rules[key]) rules[key] = before.rules[key];
            else delete rules[key];
            if (before.earlierRules[key]) earlierRules[key] = before.earlierRules[key];
            else delete earlierRules[key];
          }
          for (const id of payments) {
            const own = before.paymentCategories[id] ?? null;
            if (own) paymentCategories[id] = own;
            else delete paymentCategories[id];
            paymentChanges[id] = own;
          }
          void change({rules, earlierRules, paymentCategories}, async () => {
            await Promise.all(
              stores.map(key => saveRuleFrom(key, before.rules[key] ?? null, before.earlierRules[key] ?? [])),
            );
            await savePaymentCategories(paymentChanges);
          });
        },
      },
    });
  }

  /** Money in linked to the payment it pays back, which then costs that much less; null takes the link off. */
  async function setPayback(row: Row, paymentId: string | null) {
    if (!data) return;
    const paybacks = {...data.paybacks};
    if (paymentId) paybacks[row.id] = paymentId;
    else delete paybacks[row.id];
    await change({paybacks}, () => savePaybacks({[row.id]: paymentId}));
  }

  /** A category made from the category sheet, used at once for the payments it was opened for. */
  async function createCategoryFor(targets: Row[], label: string, icon: string, scope: string) {
    if (!data) return;
    const key = newCategoryKey(label);
    const edits = [...data.categories, {key, label, icon, spending: true}];
    await change({categories: edits}, () => saveCategories(edits));
    await categorize(targets, key, scope);
  }

  /** Renames a label on every payment that has it (every currency); an existing label of that name absorbs it. */
  async function renameLabel(label: string, newLabel: string) {
    if (!data) return;
    const changes: Labels = {};
    for (const [id, list] of Object.entries(data.labels)) {
      if (!list.some(item => item.toLowerCase() === label.toLowerCase())) continue;
      changes[id] = withLabel(withoutLabel(list, label), newLabel);
    }
    if (focus?.type === 'label' && focus.key.toLowerCase() === label.toLowerCase()) {
      setFocus({type: 'label', key: newLabel});
    }
    // A trip keeps being one under its new name.
    const key = tripKeyOf(data.trips, label);
    if (key !== undefined) {
      const trip = data.trips[key];
      const trips = {...data.trips};
      delete trips[key];
      trips[newLabel] = trip;
      await change({trips}, async () => {
        await saveTrip(key, null);
        await saveTrip(newLabel, trip);
      });
    }
    await setLabels(changes);
  }

  /** Takes a label off every payment that has it; its Undo puts it back on them, and its trip with it. */
  async function deleteLabel(label: string) {
    if (!data) return;
    const changes: Labels = {};
    for (const [id, list] of Object.entries(data.labels)) {
      if (list.some(item => item.toLowerCase() === label.toLowerCase())) changes[id] = withoutLabel(list, label);
    }
    if (focus?.type === 'label' && focus.key.toLowerCase() === label.toLowerCase()) setFocus(null);
    const tripKey = tripKeyOf(data.trips, label);
    const trip = tripKey === undefined ? null : data.trips[tripKey];
    if (tripKey !== undefined) await setTrip(label, null);
    await setLabels(changes);
    const count = Object.keys(changes).length;
    setNotice({
      tone: 'info',
      text: `The label "${label}" is taken off ${paymentCount(count)}.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          const now = dataNow.current;
          if (!now) return;
          const back: Labels = Object.fromEntries(
            Object.keys(changes).map(id => [id, withLabel(now.labels[id] ?? [], label)]),
          );
          void change({labels: {...now.labels, ...back}}, () => saveLabels(back));
          if (tripKey !== undefined && trip) {
            void change({trips: {...now.trips, [tripKey]: trip}}, () => saveTrip(tripKey, trip));
          }
        },
      },
    });
  }

  /** Marks a label as a trip, with its days when set by hand (null unmarks it). */
  async function setTrip(label: string, trip: Trip | null) {
    if (!data) return;
    const key = tripKeyOf(data.trips, label) ?? label;
    const trips = {...data.trips};
    if (trip) trips[key] = trip;
    else delete trips[key];
    await change({trips}, () => saveTrip(key, trip));
  }

  /** Each payment's new list of labels (an empty one takes them all off). */
  async function setLabels(changes: Labels) {
    if (!data) return;
    const labels = {...data.labels};
    for (const [id, list] of Object.entries(changes)) {
      if (list.length) labels[id] = list;
      else delete labels[id];
    }
    await change({labels}, () => saveLabels(changes));
  }

  async function separateStore(storeKey: string) {
    if (!data) return;
    const merges = {...data.merges};
    delete merges[storeKey];
    await change({merges}, () => saveMerge(storeKey, null));
  }

  /**
   * A new name is a merge into that name. The category picked for the store moves to the new name, unless that name
   * is another store's that has its own (then it is a merge into that store).
   */
  async function renameStore(storeKey: string, name: string, newName: string) {
    if (!data || !newName.trim() || newName === name) return;
    const newKey = keyOfStore(newName);
    // Another store already has that name: the rename would merge them.
    const taken = newKey !== storeKey && rows.some(row => row.storeKey === newKey);
    if (taken && !window.confirm(`${newName} is already a store. Merge ${name} into it?`)) return;
    const {merges, freed} = mergedInto(data.merges, [storeKey], newName);
    const category = data.rules[storeKey];
    const moveCategory = Boolean(category) && newKey !== storeKey && !data.rules[newKey];
    const rules = moveCategory ? {...data.rules, [newKey]: category} : data.rules;
    // The categories it had before a day move with it.
    const carried = moveCategory ? data.earlierRules[storeKey] : undefined;
    const earlierRules = carried ? {...data.earlierRules, [newKey]: carried} : data.earlierRules;
    if (focus?.type === 'store' && focus.key === storeKey) setFocus({type: 'store', key: newKey, name: newName});
    await change({merges, rules, earlierRules}, async () => {
      await Promise.all([...freed.map(key => saveMerge(key, null)), saveMerge(storeKey, newName)]);
      if (moveCategory) await (carried ? saveRuleFrom(newKey, category, carried) : saveRule(newKey, category));
    });
  }

  /** The store dialog's Save: a new name (a merge into it, see renameStore) and the category, in one change. */
  async function editStore(storeKey: string, name: string, newName: string, category: CategoryKey | null) {
    if (!data) return;
    const renamed = newName !== name;
    const newKey = renamed ? keyOfStore(newName) : storeKey;
    const {merges, freed} = renamed ? mergedInto(data.merges, [storeKey], newName) : {merges: data.merges, freed: []};
    const rules = {...data.rules};
    if (category) rules[newKey] = category;
    else delete rules[newKey];
    // A rename alone keeps the categories the store had before a day; a new category covers every payment.
    const carried = renamed && category === (data.rules[storeKey] ?? null) ? data.earlierRules[storeKey] : undefined;
    const earlierRules = carried
      ? {...data.earlierRules, [newKey]: carried}
      : withoutEarlier(data.earlierRules, [newKey]);
    if (focus?.type === 'store' && focus.key === storeKey) setFocus({type: 'store', key: newKey, name: newName});
    await change({merges, rules, earlierRules}, async () => {
      await Promise.all(freed.map(key => saveMerge(key, null)));
      if (renamed) await saveMerge(storeKey, newName);
      await (carried ? saveRuleFrom(newKey, category, carried) : saveRule(newKey, category));
    });
  }

  /** A category made from the sorting deck, picked at once for the store. */
  async function addCategoryFor(storeKey: string, label: string, icon: string) {
    if (!data) return;
    const key = newCategoryKey(label);
    const edits = [...data.categories, {key, label, icon, spending: true}];
    await change({categories: edits}, () => saveCategories(edits));
    await changeCategory(storeKey, key);
  }

  /** A payslip taken off (see payslipKey), with an Undo in the notice: a slip of the finger costs nothing. */
  async function removePayslip(key: string) {
    const removed = data?.payslips?.[key];
    if (!data || !removed) return;
    const payslips = {...data.payslips};
    delete payslips[key];
    await change({payslips}, () => savePayslips({[key]: null}));
    setNotice({
      tone: 'info',
      text: `The payslip of ${periodLabel(removed.month, 'month')} (${removed.employer}) is taken off.`,
      action: {label: 'Undo', run: () => void restorePayslip(key, removed)},
    });
  }

  /** How much to put in savings each month from a month on (0: none); null takes that change off. */
  async function setSavingsGoal(month: string, amount: number | null) {
    if (!data) return;
    const savingsGoals = {...data.savingsGoals};
    if (amount === null) delete savingsGoals[month];
    else savingsGoals[month] = amount;
    await change({savingsGoals}, () => saveSavingsGoal(month, amount));
  }

  /** The savings accounts' keys in the order Money lists them. */
  async function setSavingsOrder(order: string[]) {
    await change({savingsOrder: order}, () => saveSavingsOrder(order));
  }

  /** Which Colisée orders a payment matched, and its first payment's day, for Colisée to link those orders here. */
  async function setOrderPayments(days: Record<string, string>) {
    await change({orderPayments: days}, () => saveOrderPayments(days));
  }

  /** A file one does not have, never asked for again, or asked for after all. */
  async function skipFile(file: string, skipped: boolean) {
    const others = (dataNow.current?.skippedFiles ?? []).filter(key => key !== file);
    await change({skippedFiles: skipped ? [...others, file] : others}, () => saveSkippedFile(file, skipped));
  }

  /** The income tax rate typed from impots.gouv.fr, as of today; null takes it off. */
  async function setTaxRate(rate: number | null) {
    const taxRate = rate === null ? null : {rate, set: today()};
    await change({taxRate}, () => saveTaxRate(taxRate));
  }

  /** A payslip put back, among the payslips as they are by then. */
  async function restorePayslip(key: string, payslip: Payslip) {
    setNotice(null);
    await change({payslips: {...dataNow.current?.payslips, [key]: payslip}}, () => savePayslips({[key]: payslip}));
  }

  /**
   * Payslips and tax notices read from their PDFs: their figures join the ones kept, a payslip of the same month and
   * employer or a notice of the same year replaces the one kept.
   */
  async function addCareer(payslips: Payslip[], notices: TaxNotice[]) {
    let saved = true;
    if (payslips.length > 0) {
      const {payslipKey} = await import('./payslip');
      const added = Object.fromEntries(payslips.map(payslip => [payslipKey(payslip), payslip]));
      saved = await change({payslips: {...dataNow.current?.payslips, ...added}}, () => savePayslips(added));
    }
    if (notices.length > 0) {
      const added = Object.fromEntries(notices.map(notice => [notice.year, notice]));
      const taxNotices = {...dataNow.current?.taxNotices, ...added};
      saved = (await change({taxNotices}, () => saveTaxNotices(added))) && saved;
    }
    return saved;
  }

  /** BPCE Vie statements added to the assurance vie's: their lines and values join the ones kept, each once. */
  async function addAssuranceVie(read: SavingsStatement[]) {
    if (read.length === 0) return true;
    const {BPCE_ACCOUNT, mergeStatements} = await import('./bpce');
    const before = dataNow.current?.savingsStatements;
    const statement = read.slice(1).reduce(mergeStatements, mergeStatements(before?.[BPCE_ACCOUNT], read[0]));
    const savingsStatements = {...before, [BPCE_ACCOUNT]: statement};
    return change({savingsStatements}, () => saveSavingsStatement(BPCE_ACCOUNT, statement));
  }

  /** PEA trades added to the ones kept, each notice once; the server answers with their shares' prices. */
  async function addTrades(added: Trades) {
    if (Object.keys(added).length === 0) return true;
    return change({trades: {...dataNow.current?.trades, ...added}}, async () => {
      const {prices} = await saveTrades(added);
      if (!prices) return;
      setData(previous => previous && {...previous, prices});
      if (dataNow.current) dataNow.current = {...dataNow.current, prices};
    });
  }

  /** A trade taken off, by its notice, with an Undo. */
  async function removeTrade(key: string) {
    const removed = data?.trades?.[key];
    if (!data || !removed) return;
    const trades = {...data.trades};
    delete trades[key];
    const saved = await change({trades}, () => saveTrades({[key]: null}));
    if (!saved) return;
    setNotice({
      tone: 'info',
      text: `The ${removed.side === 'buy' ? 'buy' : 'sale'} of ${dayLabel(removed.date, true)} is taken off.`,
      action: {
        label: 'Undo',
        run: () => {
          setNotice(null);
          void addTrades({[key]: removed});
        },
      },
    });
  }

  /**
   * Payments read from statements added to the ones there. False when a visitor's browser does not keep them: they
   * last until the page closes.
   */
  async function addTransactions(statements: ReadFiles['statements']) {
    if (statements.length === 0) return true;
    let kept = true;
    if (isOwner) {
      try {
        for (const {transactions} of statements) await importStatement(transactions);
      } finally {
        await loadOwner();
      }
    } else {
      // A new statement adds to the earlier ones: overlapping months keep one copy of each payment.
      const now = dataNow.current;
      const earlier = now?.source === 'statement' ? now.transactions : [];
      const added = statements.flatMap(item => item.transactions);
      const merged = [...new Map([...earlier, ...added].map(item => [item.id, item])).values()];
      kept = saveLocalData({source: 'statement', transactions: merged});
      const sorting = now
        ? {
            rules: now.rules,
            earlierRules: now.earlierRules,
            categories: now.categories,
            merges: now.merges,
            labels: now.labels,
            trips: now.trips,
            paymentCategories: now.paymentCategories,
            paybacks: now.paybacks,
            distinct: now.distinct,
            savingsValues: now.savingsValues,
            savingsStatements: now.savingsStatements,
            trades: now.trades,
            payslips: now.payslips,
            taxRate: now.taxRate,
            taxNotices: now.taxNotices,
            skippedFiles: now.skippedFiles,
            budgets: now.budgets,
            savingsGoals: now.savingsGoals,
            savingsOrder: now.savingsOrder,
          }
        : loadLocalSorting();
      setData({source: 'statement', transactions: merged, ...sorting, connections: []});
    }
    resetView();
    return kept;
  }

  /**
   * Files of any kind Tillroll reads, several at once (see readFiles), each put where it belongs: payments, Career, the
   * assurance vie or the PEA. One notice says what was read and what was not. A scan has no text to read:
   * scripts/read-payslips.ts reads those.
   */
  async function importFiles(files: File[]) {
    setBusy('import');
    try {
      const read = await readFiles(files);
      const documents = read.payslips.length + read.taxNotices.length + read.assuranceVie.length + read.trades.length;
      if (!data && documents > 0) {
        setNotice({tone: 'error', text: 'Import a bank statement first, on its own: the PDFs add to your payments.'});
        return;
      }
      // The PDFs first: the payments may load everything again.
      const careerSaved = await addCareer(read.payslips, read.taxNotices);
      const assuranceVieSaved = await addAssuranceVie(read.assuranceVie.map(item => item.statement));
      const tradesSaved = await addTrades(Object.assign({}, ...read.trades.map(item => item.trades)));
      const kept = await addTransactions(read.statements);
      const saved = careerSaved && assuranceVieSaved && tradesSaved;
      setNotice({
        tone: read.problems.length > 0 || !saved ? 'error' : 'info',
        text: [
          importWords(read),
          saved ? '' : 'Not everything could be saved: import the PDFs again.',
          kept ? '' : 'Your browser does not let Tillroll keep them, so they last until you close the page.',
        ]
          .filter(Boolean)
          .join(' '),
        names: importNames(read),
      });
    } catch (error) {
      // Every file was read: saving them is what failed, and doing it twice keeps one copy of each.
      setNotice({tone: 'error', text: `Not everything could be saved, import the files again: ${messageOf(error)}`});
    } finally {
      setBusy(null);
    }
  }

  function showSample() {
    saveLocalData({source: 'sample'});
    setData({source: 'sample', transactions: sampleTransactions(), ...loadLocalSorting(), connections: []});
    resetView();
    setNotice(null);
  }

  function clearLocal() {
    const question =
      data?.source === 'statement'
        ? 'Remove the imported statements, your categories and merged stores from this browser?'
        : 'Leave the sample data?';
    if (!window.confirm(question)) return;
    saveLocalData(null);
    if (data?.source === 'statement') saveLocalSorting(null);
    setData(null);
    resetView();
  }

  async function connect(bank?: {name: string; country: string}) {
    setBusy('connect');
    try {
      window.location.assign(await startBankConnection(bank));
    } catch (error) {
      setNotice({tone: 'error', text: messageOf(error)});
      setBusy(null);
    }
  }

  async function enterOwnerKey() {
    const key = window.prompt('Owner key')?.trim();
    if (!key) return;
    try {
      await signIn(key);
      window.location.reload();
    } catch (error) {
      // Cookies blocked: the key can still wait in the page's storage, the start signs in again with it.
      if (!(error instanceof RequestError) && keepOwnerKey(key)) window.location.reload();
      else setNotice({tone: 'error', text: messageOf(error)});
    }
  }

  async function leaveOwnerView() {
    await signOut().catch(() => undefined);
    forgetOwnerKey();
    await forgetCachedOwnerData();
    window.location.reload();
  }

  async function disconnect(connection: Connection) {
    if (!window.confirm(`End the access to ${connection.bank}? The payments synced so far stay.`)) return;
    try {
      await disconnectBank(connection.id);
      await loadOwner();
    } catch (error) {
      setNotice({tone: 'error', text: messageOf(error)});
    }
  }

  return {
    isOwner,
    data,
    loading,
    /** New payments are on their way: the first load or a sync. */
    fetching: starting || busy === 'sync',
    /** The payments the last fetch brought in, for a few seconds (see FreshPayments). */
    fresh,
    notice,
    setNotice,
    busy,
    outage,
    categories,
    rows,
    holders,
    labelNames,
    duplicates,
    toSort,
    sync,
    changeCategory,
    saveCategoryList,
    mergeStores,
    setSavings,
    setBudget,
    markDistinct,
    categorize,
    setPayback,
    createCategoryFor,
    renameLabel,
    deleteLabel,
    setLabels,
    setTrip,
    separateStore,
    renameStore,
    editStore,
    addCategoryFor,
    importFiles,
    removePayslip,
    removeTrade,
    skipFile,
    removeSavings,
    setTaxRate,
    setSavingsGoal,
    setSavingsOrder,
    setOrderPayments,
    showSample,
    clearLocal,
    connect,
    enterOwnerKey,
    leaveOwnerView,
    disconnect,
  };
}
