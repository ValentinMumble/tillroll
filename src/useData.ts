import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {fetchOwnerData, type Outage, outageOf, type OwnerData, RequestError, signIn, signOut, syncBank} from './api';
import {categoriesFrom} from './categories';
import {useAccessActions} from './data/access';
import {useCareerActions} from './data/career';
import {useCategoryActions} from './data/categories';
import {useImportActions} from './data/imports';
import {useLabelActions} from './data/labels';
import {type Data, type DataContext, fromOwner, localData, type Notice, noticeFromAddress} from './data/model';
import {usePaymentActions} from './data/payments';
import {useSavingsActions} from './data/savings';
import {useStoreActions} from './data/stores';
import {findDuplicates} from './duplicates';
import {freshPayments} from './freshPayments';
import {labelsByLastUse} from './labels';
import {forgetOwnerKey, isOwnerBrowser, pendingOwnerKey} from './owner';
import {forgetCachedOwnerData, loadCachedOwnerData, saveCachedOwnerData} from './ownerCache';
import {storesToSort} from './toSort';
import {toRows} from './rows';
import {withSavingsCategory} from './savings';
import {saveLocalSorting} from './storage';
import {messageOf} from './text';
import {withoutCardChecks, withoutCoveredTotals, withoutOverlap, withoutTwins} from './transactions';
import type {Connection, Transaction} from './types';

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

/** What the data changes in the view: the payment list's filter, and going back to the latest period. */
type View = Pick<DataContext, 'focus' | 'setFocus' | 'resetView'>;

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
  const latest = useRef<Data | null>(data);
  useEffect(() => {
    latest.current = data;
  }, [data]);
  const dataNow = useCallback(() => latest.current, []);
  const show = useCallback((update: Partial<Data>) => {
    setData(previous => previous && {...previous, ...update});
    if (latest.current) latest.current = {...latest.current, ...update};
  }, []);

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
    show(update);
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

  // Every other change, by subject (src/data), made from what the page holds now.
  const context: DataContext = {
    data,
    dataNow,
    setData,
    show,
    categories,
    rows,
    setNotice,
    setBusy,
    change,
    focus,
    setFocus,
    resetView,
    isOwner,
    loadOwner,
  };
  const {addCareer, ...career} = useCareerActions(context);
  const {addAssuranceVie, addTrades, ...savings} = useSavingsActions(context);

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
    ...useCategoryActions(context),
    ...usePaymentActions(context),
    ...useStoreActions(context),
    ...useLabelActions(context),
    ...savings,
    ...career,
    ...useImportActions(context, {addCareer, addAssuranceVie, addTrades}),
    ...useAccessActions(context),
  };
}

/** All the page holds and can change, as useData gives it. */
export type AppData = ReturnType<typeof useData>;
