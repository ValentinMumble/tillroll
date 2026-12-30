import {
  checkPrices,
  saveSavingsGoal,
  saveSavingsOrder,
  saveSavingsStatement,
  saveSavingsValues,
  saveTrades,
} from '../api';
import {dayLabel} from '../periods';
import {samePrices} from '../shares';
import type {SavingsRecord, SavingsStatement, Trades} from '../types';
import type {DataContext} from './model';

/** The changes to savings: the accounts' values and order, the goal, an assurance vie's statements and the PEA's trades. */
export function useSavingsActions({data, dataNow, show, change, setNotice}: DataContext) {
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
          const now = dataNow()?.savingsValues[account];
          const back = removed
            ? {...record, ...now, values: [...(now?.values ?? []).filter(item => item.date !== removed.date), removed]}
            : record;
          const savingsValues = {...dataNow()?.savingsValues, [account]: back};
          void change({savingsValues}, () => saveSavingsValues(account, back));
        },
      },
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

  /** BPCE Vie statements added to the assurance vie's: their lines and values join the ones kept, each once. */
  async function addAssuranceVie(read: SavingsStatement[]) {
    if (read.length === 0) return true;
    const {BPCE_ACCOUNT, mergeStatements} = await import('../bpce');
    const before = dataNow()?.savingsStatements;
    const statement = read.slice(1).reduce(mergeStatements, mergeStatements(before?.[BPCE_ACCOUNT], read[0]));
    const savingsStatements = {...before, [BPCE_ACCOUNT]: statement};
    return change({savingsStatements}, () => saveSavingsStatement(BPCE_ACCOUNT, statement));
  }

  /** PEA trades added to the ones kept, each notice once; the server answers with their shares' prices. */
  async function addTrades(added: Trades) {
    if (Object.keys(added).length === 0) return true;
    return change({trades: {...dataNow()?.trades, ...added}}, async () => {
      const {prices} = await saveTrades(added);
      if (!prices) return;
      show({prices});
    });
  }

  /** The PEA's shares priced again, before the next daily look; a notice says when nothing newer came. */
  async function checkSharePrices() {
    await change({}, async () => {
      const {prices} = await checkPrices();
      const isSame = samePrices(dataNow()?.prices ?? {}, prices);
      show({prices});
      setNotice(isSame ? {tone: 'info', text: 'No newer price for now.'} : null);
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

  return {
    setSavings,
    removeSavings,
    setSavingsGoal,
    setSavingsOrder,
    addAssuranceVie,
    addTrades,
    removeTrade,
    checkSharePrices,
  };
}
