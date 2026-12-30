import type {Category} from '../categories';
import type {Pair} from '../duplicates';
import type {StoreToSort} from '../toSort';
import type {CategoryKey} from '../types';
import type {AppData} from '../useData';
import type {Figures} from '../useFigures';
import {BankDialog} from './BankDialog';
import type {Focus} from './Breakdown';
import {CategoryDialog} from './CategoryDialog';
import {CategoryEditor} from './CategoryEditor';
import {CheckDeck} from './CheckDeck';
import {DuplicatesDeck} from './DuplicatesDeck';
import {FilesDialog} from './FilesDialog';
import {MergesDialog} from './MergesDialog';
import {Sorter} from './Sorter';
import {StoreDialog} from './StoreDialog';
import {StoreEditor} from './StoreEditor';

/** The open dialog, with the store it was opened for. */
export type Dialog =
  | {type: 'categories'; store: {key: string; name: string} | null}
  | {type: 'stores'; store: string | null}
  /** Every merged and renamed store. */
  | {type: 'merges'}
  /** One store, opened with a double-click; `back` is the dialog it was opened from, that comes back when it closes. */
  | {type: 'store'; store: {key: string; name: string}; back?: Dialog}
  /** One category's month by month, opened from its trend. */
  | {type: 'category'; category: CategoryKey}
  /** The bank picker, to connect another bank. */
  | {type: 'banks'}
  /** The files Tillroll reads: what is in, what is missing, and the file picker. */
  | {type: 'files'}
  /** The duplicates deck keeps the pairs it opened with, and starts at `position` when it comes back to one. */
  | {type: 'duplicates'; pairs: Pair[]; position?: number}
  /** The sorting deck keeps the list of stores it opened with. */
  | {type: 'sort'; queues: {unsure: StoreToSort[]; automatic: StoreToSort[]}}
  /** The period's payments to check, one at a time, by id. */
  | {type: 'check'; ids: string[]};

interface Props {
  dialog: Dialog | null;
  setDialog: (dialog: Dialog | null) => void;
  source: AppData;
  figures: Figures;
  /** Opens the payment list on a filter. */
  onFocus: (focus: Focus) => void;
}

/** The dialog open, one at a time, with what it changes. */
export function Dialogs({dialog, setDialog, source, figures, onFocus: focusOn}: Props) {
  const {
    data,
    busy,
    categories,
    rows,
    duplicates,
    changeCategory,
    saveCategoryList: saveCategories,
    mergeStores,
    markDistinct,
    categorize,
    separateStore,
    renameStore,
    addCategoryFor,
    importFiles,
    skipFile,
    connect,
    disconnect,
  } = source;
  const {currency, currencyRows, periodRows, files, showBanks} = figures;
  const connections = data?.connections ?? [];

  /** The category editor's Save: a category added from a payment's list is picked for that store too. */
  async function saveCategoryList(list: Category[], added: CategoryKey | null) {
    await saveCategories(list);
    if (added && dialog?.type === 'categories' && dialog.store) await changeCategory(dialog.store.key, added);
  }

  return (
    <>
      {dialog?.type === 'categories' && (
        <CategoryEditor
          categories={categories}
          forStore={dialog.store?.name ?? null}
          onSave={(list, added) => void saveCategoryList(list, added)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'stores' && (
        <StoreEditor
          rows={rows}
          rules={data?.rules ?? {}}
          categories={categories}
          merges={data?.merges ?? {}}
          preselected={dialog.store}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          onCategory={(storeKey, category) => void changeCategory(storeKey, category)}
          onMerge={(storeKeys, into) => void mergeStores(storeKeys, into)}
          onShowMerges={() => setDialog({type: 'merges'})}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'merges' && (
        <MergesDialog
          rows={rows}
          merges={data?.merges ?? {}}
          onSeparate={storeKey => void separateStore(storeKey)}
          onOpenStore={store => setDialog({type: 'store', store})}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'store' && (
        <StoreDialog
          // A look-alike opened from the dialog starts afresh, with its own name and category.
          key={dialog.store.key}
          store={dialog.store}
          rows={rows}
          rules={data?.rules ?? {}}
          categories={categories}
          onCategory={category => void changeCategory(dialog.store.key, category)}
          onRename={newName => void renameStore(dialog.store.key, dialog.store.name, newName)}
          onMerge={() => setDialog({type: 'stores', store: dialog.store.key})}
          merges={data?.merges ?? {}}
          similar={duplicates
            .filter(pair => pair.first.key === dialog.store.key || pair.second.key === dialog.store.key)
            .map(pair => (pair.first.key === dialog.store.key ? pair.second : pair.first))}
          onSeparate={storeKey => void separateStore(storeKey)}
          onMergeInto={(storeKey, into) => void mergeStores([storeKey], into)}
          onOpenStore={store => setDialog({type: 'store', store, back: dialog.back})}
          onClose={() => setDialog(dialog.back ?? null)}
        />
      )}
      {dialog?.type === 'category' && (
        <CategoryDialog
          category={dialog.category}
          rows={currencyRows}
          categories={categories}
          currency={currency}
          onOpenPayments={() => focusOn({type: 'category', keys: [dialog.category]})}
          // The store dialog takes this one's place.
          onOpenStore={store => setDialog({type: 'store', store})}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'banks' && (
        <BankDialog
          connections={connections}
          busy={busy !== null}
          onConnect={bank => void connect(bank)}
          onDisconnect={connection => void disconnect(connection)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'files' && (
        <FilesDialog
          files={files}
          isSample={data?.source === 'sample'}
          busy={busy === 'import'}
          onFiles={picked => void importFiles(picked)}
          onSkip={(key, skipped) => void skipFile(key, skipped)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'duplicates' && (
        <DuplicatesDeck
          pairs={dialog.pairs}
          categories={categories}
          onMerge={(storeKeys, into) => void mergeStores(storeKeys, into)}
          onDistinct={pair => void markDistinct(pair)}
          onCategory={(storeKey, category) => void changeCategory(storeKey, category)}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          start={dialog.position}
          onOpenStore={(store, position) =>
            setDialog({type: 'store', store, back: {type: 'duplicates', pairs: dialog.pairs, position}})
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'sort' && (
        <Sorter
          queues={dialog.queues}
          categories={categories}
          rules={data?.rules ?? {}}
          onPick={(storeKey, category) => void changeCategory(storeKey, category)}
          onNewCategory={(storeKey, label, icon) => void addCategoryFor(storeKey, label, icon)}
          onRename={(storeKey, name, newName) => void renameStore(storeKey, name, newName)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'check' && (
        <CheckDeck
          ids={dialog.ids}
          rows={periodRows}
          categories={categories}
          showBanks={showBanks}
          onPick={(row, category, scope) => void categorize([row], category, scope, false)}
          onShowList={() => {
            setDialog(null);
            focusOn({type: 'check'});
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
