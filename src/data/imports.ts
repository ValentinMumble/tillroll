import {importStatement, saveSkippedFile} from '../api';
import {importNames, importWords, readFiles, type ReadFiles} from '../importFiles';
import {sampleTransactions} from '../sample';
import {loadLocalSorting, saveLocalData, saveLocalSorting} from '../storage';
import {messageOf} from '../text';
import type {useCareerActions} from './career';
import type {DataContext} from './model';
import type {useSavingsActions} from './savings';

/** Where the PDFs' figures go (see career.ts and savings.ts). */
type Adding = Pick<ReturnType<typeof useCareerActions>, 'addCareer'> &
  Pick<ReturnType<typeof useSavingsActions>, 'addAssuranceVie' | 'addTrades'>;

/** What comes in from files, and a visitor's sample data, in and out. */
export function useImportActions(
  {data, dataNow, setData, change, setNotice, setBusy, resetView, isOwner, loadOwner}: DataContext,
  {addCareer, addAssuranceVie, addTrades}: Adding,
) {
  /** A file one does not have, never asked for again, or asked for after all. */
  async function skipFile(file: string, skipped: boolean) {
    const others = (dataNow()?.skippedFiles ?? []).filter(key => key !== file);
    await change({skippedFiles: skipped ? [...others, file] : others}, () => saveSkippedFile(file, skipped));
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
      const now = dataNow();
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

  return {skipFile, importFiles, showSample, clearLocal};
}
