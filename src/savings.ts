import {addDays, shiftPeriod, today} from './periods';
import type {Row} from './rows';
import type {Balance, SavingsGoals, SavingsStatements, SavingsValue, SavingsValues, Trade, Transaction} from './types';
import {PEA_PAYMENT} from './banks';
import {LEFT_OUT, namesMe} from './categories';
import {money} from './format';
import {SHARES_ACCOUNT, unseenPayments} from './shares';
import {plain} from './text';

/** A bank text that names the PEA, or the first payment to it. */
const PEA_TEXT = /\bpea\b|virement creation compte/i;

/**
 * The savings accounts found from the bank text of the money moved to and from them, as the current accounts see
 * it: an assurance vie paid by direct debit, a livret (LDDS, LEP) paid by transfer and paid back into the current
 * account ("VIREMENT VERS COMPTE DE DEPOT" at Crédit Coopératif), Revolut's savings (Vault, Flexible Cash Funds,
 * Instant Access Savings), a PEA (a stock savings plan; Boursorama words the first payment to one it opens "VIR
 * VIREMENT CREATION COMPTE"; see isUnnamedPeaPayment for the next ones). A pocket's round-ups are left out: they come
 * and go.
 */
const FOUND_ACCOUNTS: {key: string; name: string; pattern: RegExp}[] = [
  {key: 'assurance-vie', name: 'Assurance vie', pattern: /bpce vie|assurance.?vie/i},
  {key: 'livret', name: 'Livret', pattern: /\bldds?\b|\blivret\b|\blep\b|compte de depot/i},
  {key: 'pea', name: 'PEA', pattern: PEA_TEXT},
  {
    key: 'revolut-savings',
    name: 'Revolut savings',
    pattern: /savings vault|flexible (cash funds|account)|instant access savings/i,
  },
];

/** An account added by hand (a livret at another bank) has a key of its own. */
const isAddedAccount = (key: string) => key.startsWith('added-');

/** A new key for an account added by hand, from its name. */
export function addedAccountKey(name: string, taken: string[]) {
  const slug =
    plain(name)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'account';
  let key = `added-${slug}`;
  for (let number = 2; taken.includes(key); number += 1) key = `added-${slug}-${number}`;
  return key;
}

export interface SavingsAccount {
  key: string;
  name: string;
  /** The money moved to and from it, newest first. */
  moves: Row[];
  /**
   * What was paid in and taken out, newest first, as the current accounts see it (negative: paid in): the moves, and
   * before the first of them what its statements list (see STATEMENT_MARGIN_DAYS).
   */
  flows: Flow[];
  added: boolean;
  /** The bank the money moved from (the most moves); none for an account no payment shows. */
  bank: string | null;
  /**
   * Paid in and taken out each month, from the first move to this month; none for an account no payment shows.
   * `ignored`: what the moves ignored by hand put in that month, less what they took back (see countsAsSaved).
   */
  months: {month: string; paidIn: number; takenOut: number; ignored: number}[];
  paidIn: number;
  takenOut: number;
  first: string | null;
}

/** Money moved to (negative) or from (positive) a savings account on a day. */
export interface Flow {
  date: string;
  amount: number;
  /** A move ignored by hand (see countsAsSaved). */
  ignored?: boolean;
}

/**
 * Its statements count only for the payments before the bank data, and the insurer dates a payment a few days off the
 * bank's own day: the payments up to this many days before the first move are the statements' own.
 */
const STATEMENT_MARGIN_DAYS = 10;

function mostCommon(items: string[]) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((first, second) => second[1] - first[1])[0]?.[0] ?? null;
}

/** A livret is called what the bank's text calls it: LDDS, LEP, or Livret when it says neither. */
function livretName(moves: Row[]) {
  if (moves.some(row => /\bldds?\b/i.test(row.description))) return 'LDDS';
  if (moves.some(row => /\blep\b/i.test(row.description))) return 'LEP';
  return 'Livret';
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Interest paid to a savings account ("Net interest paid to …") is growth, not money moved to it. */
const INTEREST = /\binterest\b|\bint[ée]r[êe]ts?\b/i;

/**
 * A transfer BoursoBank words without saying where it went, taken as one to the PEA: not when it went to one's other
 * bank (it is named after that one then), or when a category of spending was picked for it.
 */
const isUnnamedPeaPayment = (row: Row) =>
  PEA_PAYMENT.test(row.description) && row.ownStoreKey === SHARES_ACCOUNT && LEFT_OUT.includes(row.category);

/** Money moved to or from the PEA, booked or not. */
const isPeaMove = (row: Row) => PEA_TEXT.test(row.description) || isUnnamedPeaPayment(row);

/** An instant transfer, as Crédit Coopératif writes it ("VIR INST"). */
const INSTANT = /\bvir(ement)? inst/;

/**
 * A bank names a transfer between two accounts of one holder after the holder, as it writes their name ("VIR SEPA M
 * DUPONT JEAN"), not after the livret: Crédit Coopératif's bank sync does for every move, its statements for the
 * standing orders set up lately. At the livret's own bank, such a transfer is a move to or from the livret. A name
 * of one word (an account named after its currency) says nothing. An instant transfer ("VIR INST M DUPONT JEAN") came
 * from the holder's account at another bank, a joint one: a move within one bank is never instant.
 */
function namesHolder(row: Row, holders: string[]) {
  const text = row.description.toLowerCase();
  if (INSTANT.test(text)) return false;
  return holders.some(holder => holder.trim().includes(' ') && text.includes(holder.trim().toLowerCase()));
}

/** The two sides of a move between one's accounts at two banks are this many days apart at most. */
const OTHER_BANK_DAYS = 3;

/**
 * The payments at the livret's bank that name the holder but went to (or came from) one's account at another bank: a
 * transfer to a new bank's account names the holder too. That bank shows the same amount the other way, a few days
 * apart, naming the holder (a move to a savings pocket there names none). Each one explains one payment, and only when
 * every payment at the livret's bank that fits it names the holder: one that does not ("VIR SEPA Jean Dupont", the
 * name typed for the other account) is that transfer.
 */
function toOtherBanks(rows: Row[], bank: string, holders: string[], names: string[]) {
  const atBank = new Map<string, Row[]>();
  for (const row of rows) {
    if (row.pending || (row.bank ?? 'Revolut') !== bank) continue;
    const key = `${row.currency}|${Math.round(row.amount * 100)}`;
    atBank.set(key, [...(atBank.get(key) ?? []), row]);
  }
  const daysApart = (first: Row, second: Row) =>
    Math.abs(Date.parse(first.date) - Date.parse(second.date)) / 86_400_000;
  const found = new Set<string>();
  for (const row of rows) {
    if (row.pending || (row.bank ?? 'Revolut') === bank || !namesMe(row.description, names)) continue;
    const sides = (atBank.get(`${row.currency}|${Math.round(-row.amount * 100)}`) ?? []).filter(
      side => daysApart(side, row) <= OTHER_BANK_DAYS && !found.has(side.id),
    );
    if (sides.length === 0 || sides.some(side => !namesHolder(side, holders))) continue;
    found.add(sides.reduce((closest, side) => (daysApart(side, row) < daysApart(closest, row) ? side : closest)).id);
  }
  return found;
}

/**
 * A move to or from a savings account ignored by hand (the sale of a flat put in a livret) still counts in what the
 * account was paid in, but not in a period's "to savings" or the kept chart's savings: it would dwarf the months around
 * it.
 */
export const countsAsSaved = (row: Row) => row.category !== 'ignored';

/** Whether what went toward a savings goal reached it, to 50 cents. */
export const goalMet = (toward: number, goal: number) => toward >= goal - 0.5;

/** What went to each savings account between two days, less what came back, without the moves ignored by hand. */
export function savedParts(accounts: SavingsAccount[], from: string, to: string) {
  return accounts
    .map(account => ({
      name: account.name,
      net: account.moves
        .filter(row => countsAsSaved(row) && row.date >= from && row.date <= to)
        .reduce((sum, row) => sum - row.amount, 0),
    }))
    .filter(part => Math.abs(part.net) >= 0.5);
}

/** How a month did against its savings goal, in short: "✓ €800 goal" when reached, else how far it got, "€540 of
 * €800 goal" (money taken back from savings shows as less than nothing: "−€500 of €800 goal"). */
export function goalWords(saved: number, goal: number, currency: string) {
  if (goalMet(saved, goal)) return `✓ ${money(goal, currency)} goal`;
  return `${saved < -0.5 ? '−' : ''}${money(Math.abs(saved), currency)} of ${money(goal, currency)} goal`;
}

/**
 * How a month puts aside its income tax and its savings goal: the tax first from what stayed in the bank of what it
 * kept, then from what went to savings; the goal comes on top and gets the rest of the savings (money taken back from
 * savings counts against it). `fromSavings` is the tax's part of the savings.
 */
export function putAsideSplit(kept: number, saved: number, tax: number) {
  const fromBank = Math.min(tax, Math.max(kept - saved, 0));
  const fromSavings = Math.min(tax - fromBank, Math.max(saved, 0));
  return {taxCovered: fromBank + fromSavings, fromSavings, towardGoal: saved - fromSavings};
}

/** The accounts in the order chosen (their keys, see Savings' Reorder); the ones not in it after, as they came. */
export function inOrder<Account extends {key: string}>(accounts: Account[], order: string[]) {
  const place = (account: Account) => {
    const index = order.indexOf(account.key);
    return index === -1 ? order.length : index;
  };
  return [...accounts].sort((first, second) => place(first) - place(second));
}

/** A month's savings goal: the latest one set from that month or before; none before the first, or after a 0. */
export function goalFor(goals: SavingsGoals, month: string) {
  const start = Object.keys(goals)
    .filter(from => from <= month)
    .sort()
    .at(-1);
  const amount = start ? goals[start] : 0;
  return amount > 0 ? amount : null;
}

/**
 * Every savings account: the ones found from the payments (of one currency) and the ones added by hand. A found
 * account with no money moved is left out, an added one always shows. `holders` are the account holders each bank
 * names, as the bank connections give them. An account with statements (an assurance vie's) also counts the payments
 * they list before the bank data, and the PEA the money its trades needed that no payment shows (see unseenPayments).
 */
export function savingsAccounts(
  rows: Row[],
  thisMonth: string,
  stored: SavingsValues,
  holders: Record<string, string[]> = {},
  statements: SavingsStatements = {},
  trades: Trade[] = [],
): SavingsAccount[] {
  const added = Object.entries(stored)
    .filter(([key, record]) => isAddedAccount(key) && record.name)
    .map(([key, record]) => ({
      key,
      name: record.name ?? key,
      pattern: new RegExp(`\\b${escaped(record.name ?? key)}\\b`, 'i'),
    }));
  // A payment is an added account's when its text names it ("VIREMENT VERS LIVRET A"), or a label does: Crédit
  // Coopératif words the transfers to all of one's livrets the same, and sends neither the label written nor the
  // account. A label only counts on a move between one's own accounts, not on a purchase.
  const isNamed = ({key, name, pattern}: {key: string; name: string; pattern: RegExp}, row: Row) =>
    pattern.test(row.description) ||
    (isAddedAccount(key) && LEFT_OUT.includes(row.category) && row.labels.some(label => plain(label) === plain(name)));
  // It is then not the found livret's too.
  const isAnothers = (key: string, row: Row) => key === 'livret' && added.some(account => isNamed(account, row));
  return [...FOUND_ACCOUNTS, ...added]
    .map(({key, name, pattern}): SavingsAccount | null => {
      const named = rows.filter(
        row =>
          !isAnothers(key, row) &&
          (isNamed({key, name, pattern}, row) || (key === SHARES_ACCOUNT && isPeaMove(row))) &&
          !row.pending &&
          !INTEREST.test(row.description),
      );
      const bank = mostCommon(named.map(row => row.bank ?? 'Revolut'));
      const bankHolders = key === 'livret' && bank ? (holders[bank] ?? []) : [];
      const otherBanks =
        bank && bankHolders.length ? toOtherBanks(rows, bank, bankHolders, Object.values(holders).flat()) : null;
      const moves = bankHolders.length
        ? rows.filter(
            row =>
              !row.pending &&
              !isAnothers(key, row) &&
              !INTEREST.test(row.description) &&
              (pattern.test(row.description) ||
                ((row.bank ?? 'Revolut') === bank && namesHolder(row, bankHolders) && !otherBanks?.has(row.id))),
          )
        : named;
      const isAdded = isAddedAccount(key);
      const firstMove = moves.at(-1)?.date;
      const before = firstMove ? addDays(firstMove, -STATEMENT_MARGIN_DAYS) : null;
      const earlier: Flow[] = (statements[key]?.movements ?? [])
        .filter(item => (item.kind === 'payment' || item.kind === 'withdrawal') && (!before || item.date < before))
        .map(item => ({date: item.date, amount: item.kind === 'payment' ? -item.amount : item.amount}));
      const seen: Flow[] = moves.map(row => ({date: row.date, amount: row.amount, ignored: !countsAsSaved(row)}));
      const unseen = key === SHARES_ACCOUNT ? unseenPayments(seen, trades) : [];
      const flows = [...seen, ...earlier, ...unseen].sort((first, second) =>
        first.date < second.date ? 1 : first.date > second.date ? -1 : 0,
      );
      if (flows.length === 0 && !isAdded) return null;
      const byMonth = new Map<string, {paidIn: number; takenOut: number; ignored: number}>();
      for (const flow of flows) {
        const month = byMonth.get(flow.date.slice(0, 7)) ?? {paidIn: 0, takenOut: 0, ignored: 0};
        // Money leaving the current account goes in; money coming back was taken out.
        if (flow.amount < 0) month.paidIn -= flow.amount;
        else month.takenOut += flow.amount;
        if (flow.ignored) month.ignored -= flow.amount;
        byMonth.set(flow.date.slice(0, 7), month);
      }
      const first: string | null = flows.at(-1)?.date ?? null;
      const months: SavingsAccount['months'] = [];
      if (first) {
        for (let month = first.slice(0, 7); month <= thisMonth; month = shiftPeriod(month, 'month', 1)) {
          months.push({month, ...(byMonth.get(month) ?? {paidIn: 0, takenOut: 0, ignored: 0})});
        }
      }
      return {
        key,
        name: key === 'livret' ? livretName(moves) : name,
        moves,
        flows,
        added: isAdded,
        bank,
        months,
        paidIn: months.reduce((sum, month) => sum + month.paidIn, 0),
        takenOut: months.reduce((sum, month) => sum + month.takenOut, 0),
        first,
      };
    })
    .filter((account): account is SavingsAccount => account !== null);
}

/**
 * The payments with the Savings category: the moves between one's own accounts (My accounts) that Money counts as put
 * in a savings account or taken back from one, in any currency. Only the category's name changes: Savings is left out
 * of every total like My accounts, so no amount moves. A payment picked into another category keeps it. One to the
 * PEA has it while still pending too, before Money counts it.
 */
export function withSavingsCategory(rows: Row[], stored: SavingsValues, holders: Record<string, string[]>) {
  const moves = new Set(rows.filter(row => row.pending && isPeaMove(row)).map(row => row.id));
  for (const currency of new Set(rows.map(row => row.currency))) {
    const inCurrency = rows.filter(row => row.currency === currency);
    for (const account of savingsAccounts(inCurrency, today().slice(0, 7), stored, holders)) {
      for (const row of account.moves) moves.add(row.id);
    }
  }
  if (moves.size === 0) return rows;
  return rows.map(row => (row.category === 'own' && moves.has(row.id) ? {...row, category: 'savings' as const} : row));
}

/**
 * Its value now, estimated: the latest value typed, plus what was paid in since and less what was taken out. A move
 * on the day of the value is in the value already. Growth since then is not: the next value typed brings it in.
 */
export function estimateNow(account: SavingsAccount, latest: SavingsValue) {
  const moved = account.flows.filter(flow => flow.date > latest.date).reduce((sum, flow) => sum - flow.amount, 0);
  return {value: latest.value + moved, moved, isEstimate: Math.abs(moved) >= 0.005};
}

/**
 * Its value on a day, estimated: the value typed nearest before it plus the money moved since or, before the first
 * value typed, that one less the money moved in between. Null with no value typed.
 */
export function valueOn(account: SavingsAccount, values: SavingsValue[], date: string) {
  const sorted = [...values].sort((first, second) => (first.date < second.date ? -1 : 1));
  if (sorted.length === 0) return null;
  const moved = (from: string, to: string) =>
    account.flows.filter(flow => flow.date > from && flow.date <= to).reduce((sum, flow) => sum - flow.amount, 0);
  const before = sorted.filter(item => item.date <= date).at(-1);
  return before ? before.value + moved(before.date, date) : sorted[0].value - moved(date, sorted[0].date);
}

/** A card listed beside its account (Boursorama's "Carte bancaire - ..."). */
const isCard = (balance: Balance) => /^carte\b/i.test(balance.name);

/**
 * Each bank's balance in one currency, its accounts together, at the oldest of their days. PayPal is left out: it pays
 * from the bank accounts and holds nothing itself, and its payments repeat theirs. So is a card listed beside its
 * account, whose payments the account lists too.
 */
export function bankBalances(balances: Balance[], currency: string) {
  const banks = new Map<string, Balance>();
  for (const balance of balances) {
    if (balance.currency !== currency || balance.bank === 'PayPal' || isCard(balance)) continue;
    const other = banks.get(balance.bank);
    banks.set(
      balance.bank,
      other
        ? {
            ...other,
            amount: other.amount + balance.amount,
            toDebit: (other.toDebit ?? 0) + (balance.toDebit ?? 0),
            date: other.date < balance.date ? other.date : balance.date,
          }
        : balance,
    );
  }
  return banks;
}

/** The banks in the order the page lists them: Revolut first (the everyday account), then by balance, largest first. */
export const byBank = (first: Balance, second: Balance) =>
  Number(second.bank === 'Revolut') - Number(first.bank === 'Revolut') || second.amount - first.amount;

/** The balances that count booked payments only, by type: the others (expected, available) take off the pending ones. */
const BOOKED_BALANCES = ['ITBD', 'CLBD', 'OPBD'];

/** Whether the balance Tillroll took (see preferredAmount, on the server) has the pending payments taken off already. */
function countsPending({byType}: Balance) {
  if (!byType) return false;
  return 'XPCD' in byType || !BOOKED_BALANCES.some(type => type in byType);
}

/**
 * A payment by a deferred debit card its bank has not debited yet. Crédit Coopératif lists it the day it is made with
 * the store and the card ("CAFE POP   123456******7"), then, once debited at the start of the next month, as
 * "CB CAFE POP FACT 270826   123456******7". What it books at once starts with its kind too ("CB" for a refund,
 * "RETRAIT DAB" for cash).
 */
const isToDebit = ({source, pending, description}: Transaction) =>
  source === 'bank' &&
  !pending &&
  /\s\d{6}\*{4,}\d*\s*$/.test(description) &&
  !/^(cb|retrait|avoir)\s/i.test(description);

/**
 * The balances less the card payments not debited yet, where the bank counts booked ones only: what is left once they
 * are, as the banks with an expected balance give it.
 */
export function withCardToDebit(balances: Balance[], transactions: Transaction[]) {
  const keyOf = ({bank, currency}: {bank?: string; currency: string}) => `${bank}|${currency}`;
  const toDebit = new Map<string, number>();
  for (const item of transactions.filter(isToDebit)) {
    toDebit.set(keyOf(item), (toDebit.get(keyOf(item)) ?? 0) - Math.round(item.amount * 100));
  }
  return balances.map(balance => {
    const cents = toDebit.get(keyOf(balance));
    if (!cents || isCard(balance) || countsPending(balance)) return balance;
    // A payment does not say which of the bank's accounts it is from: the first one takes them all.
    toDebit.delete(keyOf(balance));
    return {...balance, amount: Math.round(balance.amount * 100 - cents) / 100, toDebit: cents / 100};
  });
}

/**
 * A bank's balance on a day (its accounts in one currency together: a payment does not say which account it is
 * from): the balance at the last sync, less what was paid after that day. The pending payments count when the balance
 * has them taken off.
 */
export function balanceOn(balance: Balance, rows: Row[], date: string) {
  if (date >= balance.date) return balance.amount;
  const withPending = countsPending(balance);
  return rows
    .filter(
      row =>
        (row.bank ?? 'Revolut') === balance.bank &&
        row.currency === balance.currency &&
        (withPending || !row.pending) &&
        row.date > date &&
        row.date <= balance.date,
    )
    .reduce((sum, row) => sum - row.amount, balance.amount);
}

/**
 * How much an account grew between two values typed by hand: the change in value, less what was paid in (and plus
 * what was taken out) in between. It needs no history before the first value.
 */
export function growthBetween(account: SavingsAccount, from: SavingsValue, to: SavingsValue) {
  const moved = account.flows
    .filter(flow => flow.date > from.date && flow.date <= to.date)
    .reduce((sum, flow) => sum - flow.amount, 0);
  return to.value - from.value - moved;
}
