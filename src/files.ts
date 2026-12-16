import {byMonth, usual} from './career';
import {addDays, compactPeriodLabel, dayLabel, daysBetween, periodLabel, shiftPeriod} from './periods';
import type {Row} from './rows';
import type {Connection, Payslips, SavingsStatements, TaxNotices, Trades, Transaction} from './types';

/** A file Tillroll would expect from what it holds, and does not have. */
export interface WantedFile {
  /** What "I don't have it" is saved under: "payslip:2026-12". */
  key: string;
  name: string;
  why: string;
  /** Late enough to be counted on the Import files button; else it is only listed. */
  late: boolean;
  /** The owner said they do not have it: listed in grey, never counted. */
  skipped: boolean;
}

/** One kind of document: what is in, what comes next, what is missing. */
export interface FileKind {
  name: string;
  /** "Dec 2014 to Nov 2026", or null with none yet. */
  have: string | null;
  next: string | null;
  wanted: WantedFile[];
}

/** One bank: since when its payments are in, and up to when they come from files. */
export interface BankFiles {
  bank: string;
  from: string;
  /** The last payment read from a file, for a bank that does not sync. */
  to: string | null;
  connection: Connection | null;
  wanted: WantedFile[];
}

export interface FilesOverview {
  kinds: FileKind[];
  banks: BankFiles[];
  /** How many are late. */
  late: number;
}

/** What the overview is worked out from. */
export interface HeldFiles {
  payslips: Payslips;
  taxNotices: TaxNotices;
  savingsStatements: SavingsStatements;
  trades: Trades;
  transactions: Transaction[];
  connections: Connection[];
  rows: Row[];
  /** The keys of the files the owner does not have. */
  skipped: string[];
}

/** A payslip is late this many days after the pay it goes with reached the bank. */
const PAYSLIP_LATE = 5;
/** Tax notices come out from late July to mid August: the year's is late from September on. */
const NOTICE_LATE = '09-01';
/** BPCE Vie's yearly statement comes in the first months of the year: it is late from April on. */
const ASSURANCE_VIE_LATE = '04-01';
/** A bank with no payment for this long between its last file and its first synced day has a hole. */
const BANK_HOLE = 30;
/** Pay reaches the bank up to a week after the day its payslip says. */
const PAY_DELAY = 7;

const monthName = (month: string) => periodLabel(month, 'month');
/** How many days after a date another one comes (0: the same day). */
const daysAfter = (from: string, to: string) => daysBetween(from, to) - 1;
const span = (from: string, to: string) => (from === to ? from : `${from} to ${to}`);
/** The years from one to another, both in. */
const yearsBetween = (from: number, to: number) =>
  Array.from({length: Math.max(0, to - from + 1)}, (_, index) => String(from + index));

/** "1st", "2nd", "23rd", "28th". */
function ordinal(day: number) {
  const ending =
    day % 10 === 1 && day !== 11
      ? 'st'
      : day % 10 === 2 && day !== 12
        ? 'nd'
        : day % 10 === 3 && day !== 13
          ? 'rd'
          : 'th';
  return `${day}${ending}`;
}

/**
 * The pay that reached the bank, by the month it is for, with its day. The payer is known by the latest payslips: money
 * in of their net, to the euro, within a week of the day they say. What the same payer sent of less than half a usual
 * pay (expenses paid back) is not pay. Null when no payslip is found in the bank: nothing to go by.
 */
export function paysInBank(payslips: Payslips, rows: Row[]): Map<string, string> | null {
  const latest = byMonth(Object.values(payslips)).slice(-6);
  const employer = latest.at(-1)?.employer;
  const known = latest.filter(payslip => payslip.employer === employer && payslip.paidOn);
  const payers = new Set<string>();
  for (const row of rows) {
    if (row.amount <= 0) continue;
    const isPay = known.some(
      ({paidOn, net}) =>
        paidOn && Math.abs(row.amount - net) <= 1 && Math.abs(daysAfter(paidOn, row.date)) <= PAY_DELAY,
    );
    if (isPay) payers.add(row.storeKey);
  }
  if (payers.size === 0) return null;
  const least = usual(known.map(payslip => payslip.net)) / 2;
  const pays = new Map<string, string>();
  for (const row of rows) {
    if (row.amount < least || !payers.has(row.storeKey)) continue;
    // Paid in the first days of a month: the pay of the month before.
    const month = row.date.slice(0, 7);
    const paid = Number(row.date.slice(8)) < 10 ? shiftPeriod(month, 'month', -1) : month;
    const before = pays.get(paid);
    if (!before || row.date < before) pays.set(paid, row.date);
  }
  return pays;
}

function payslipFiles({payslips, rows}: HeldFiles, day: string): Omit<FileKind, 'wanted'> & {wanted: Draft[]} {
  const sorted = byMonth(Object.values(payslips));
  const name = 'Payslips';
  const first = sorted[0];
  const latest = sorted.at(-1);
  if (!first || !latest) return {name, have: null, next: null, wanted: []};
  const wanted: Draft[] = [];
  const want = (month: string, why: string) =>
    wanted.push({key: `payslip:${month}`, name: monthName(month), why, late: true});
  // Months missing inside one job. Between two jobs there may have been no pay: Career says so.
  for (let index = 1; index < sorted.length; index += 1) {
    const before = sorted[index - 1];
    const after = sorted[index];
    if (before.employer !== after.employer) continue;
    for (
      let month = shiftPeriod(before.month, 'month', 1);
      month < after.month;
      month = shiftPeriod(month, 'month', 1)
    ) {
      want(month, 'You have the ones before and after it');
    }
  }
  const pays = paysInBank(payslips, rows);
  let soon: string | null = null;
  for (const [month, paid] of [...(pays ?? [])].sort(([one], [two]) => (one < two ? -1 : 1))) {
    if (month <= latest.month || paid > day) continue;
    if (daysAfter(paid, day) >= PAYSLIP_LATE) want(month, `Your pay came in on ${dayLabel(paid)}`);
    else soon = `${monthName(month)}: your pay came in on ${dayLabel(paid)}, so it should be there soon`;
  }
  const following = shiftPeriod(
    wanted.reduce((last, item) => (item.key.slice(8) > last ? item.key.slice(8) : last), latest.month),
    'month',
    1,
  );
  // The usual day this job pays, over its last year. With no pay seen for a whole month, the job may be over.
  const payDays = sorted
    .slice(-12)
    .filter(payslip => payslip.employer === latest.employer && payslip.paidOn)
    .map(payslip => Number(payslip.paidOn?.slice(8)));
  const around = payDays.length > 0 ? `, around the ${ordinal(Math.round(usual(payDays)))}` : '';
  const over = pays !== null && following < day.slice(0, 7);
  return {
    name,
    have: span(compactPeriodLabel(first.month, 'month'), compactPeriodLabel(latest.month, 'month')),
    next: soon ?? (over ? null : `${monthName(following)}${around}`),
    wanted,
  };
}

/** A wanted file before the owner's "I don't have it" is looked up. */
type Draft = Omit<WantedFile, 'skipped'>;

function taxFiles({payslips, taxNotices}: HeldFiles, day: string) {
  const years = Object.keys(taxNotices).sort();
  const name = 'Tax notices';
  const [first] = years;
  const last = years.at(-1);
  if (!first || !last) return {name, have: null, next: null, wanted: []};
  const thisYear = Number(day.slice(0, 4));
  const wanted: Draft[] = [];
  const want = (year: string, why: string, late: boolean) =>
    wanted.push({key: `tax-notice:${year}`, name: `${year} income`, why, late});
  // A year with pay before the first notice: worth having, never late.
  const paidYears = [...new Set(Object.values(payslips).map(payslip => payslip.month.slice(0, 4)))].sort();
  for (const year of paidYears.filter(paid => paid < first)) want(year, 'You have payslips from that year', false);
  for (const year of yearsBetween(Number(first), Number(last)).filter(item => !taxNotices[item])) {
    want(year, 'You have the ones before and after it', true);
  }
  let coming = Number(last) + 1;
  for (; day >= `${coming + 1}-${NOTICE_LATE}`; coming += 1) {
    want(String(coming), `It came out in summer ${coming + 1}`, true);
  }
  return {
    name,
    have: `${span(first, last)} income`,
    next: coming <= thisYear ? `${coming} income, in summer ${coming + 1}` : null,
    wanted,
  };
}

function assuranceVieFiles({savingsStatements}: HeldFiles, day: string) {
  const name = 'BPCE Vie statements';
  const dates = Object.values(savingsStatements)
    .flatMap(statement => statement.values.map(value => value.date))
    .sort();
  const [first] = dates;
  const last = dates.at(-1);
  if (!first || !last) return {name, have: null, next: null, wanted: []};
  const thisYear = Number(day.slice(0, 4));
  const whole = new Set(dates.filter(date => date.endsWith('-12-31')).map(date => date.slice(0, 4)));
  const wanted: Draft[] = [];
  for (const year of yearsBetween(Number(first.slice(0, 4)), thisYear - 1).filter(item => !whole.has(item))) {
    if (day < `${Number(year) + 1}-${ASSURANCE_VIE_LATE}`) continue;
    wanted.push({
      key: `assurance-vie:${year}`,
      name: `All of ${year}`,
      why: year < last.slice(0, 4) ? 'You have later ones' : `It came out early in ${Number(year) + 1}`,
      late: true,
    });
  }
  // The year whose statement has not come, or is not late yet.
  const coming =
    !whole.has(String(thisYear - 1)) && day < `${thisYear}-${ASSURANCE_VIE_LATE}` ? thisYear - 1 : thisYear;
  return {
    name,
    have: span(first.slice(0, 4), last.endsWith('-12-31') ? last.slice(0, 4) : dayLabel(last, true)),
    next: `All of ${coming}, early in ${coming + 1}`,
    wanted,
  };
}

/** The PEA's trade notices: one after each buy or sale, so none is ever missing as far as Tillroll can tell. */
function tradeFiles({trades}: HeldFiles) {
  const name = 'PEA trade notices';
  const days = Object.values(trades)
    .map(trade => trade.date)
    .sort();
  const [first] = days;
  const last = days.at(-1);
  if (!first || !last) return {name, have: null, next: null, wanted: []};
  return {
    name,
    have: span(dayLabel(first, true), dayLabel(last, true)),
    next: 'after your next buy or sale',
    wanted: [],
  };
}

function bankFiles({transactions, connections}: HeldFiles) {
  const banks = new Map<string, {count: number; from: string; read: string; synced: string}>();
  for (const {bank = 'Revolut', date, source} of transactions) {
    if (source === 'sample') continue;
    const seen = banks.get(bank) ?? {count: 0, from: date, read: '', synced: ''};
    seen.count += 1;
    if (date < seen.from) seen.from = date;
    if (source === 'statement' && date > seen.read) seen.read = date;
    if (source === 'bank' && (!seen.synced || date < seen.synced)) seen.synced = date;
    banks.set(bank, seen);
  }
  return [...banks]
    .sort(([, one], [, two]) => two.count - one.count)
    .map(([bank, {from, read, synced}]) => {
      const connection = connections.find(item => item.bank === bank) ?? null;
      const hole = read && synced && daysAfter(read, synced) > BANK_HOLE;
      const wanted: Draft[] = hole
        ? [
            {
              key: `bank:${bank}:${read}`,
              name: `${dayLabel(addDays(read, 1), true)} to ${dayLabel(addDays(synced, -1), true)}`,
              why: 'No payment between its last file and its first sync',
              late: true,
            },
          ]
        : [];
      return {bank, from, to: synced ? null : read, connection, wanted};
    });
}

/**
 * Every file Tillroll reads, kind by kind and bank by bank: what is in, what comes next, and what is missing as far as
 * the rest tells (pay in the bank with no payslip, a year with no notice between two that have one). It knows a file
 * should exist, not that it is out.
 */
export function filesOverview(held: HeldFiles, day: string): FilesOverview {
  const skipped = new Set(held.skipped);
  // What is late first, then what is only worth having, then what the owner does not have.
  const rank = (item: WantedFile) => (item.skipped ? 2 : item.late ? 0 : 1);
  const marked = (wanted: Draft[]) =>
    wanted.map(item => ({...item, skipped: skipped.has(item.key)})).sort((first, second) => rank(first) - rank(second));
  const kinds = [payslipFiles(held, day), taxFiles(held, day), assuranceVieFiles(held, day), tradeFiles(held)].map(
    kind => ({...kind, wanted: marked(kind.wanted)}),
  );
  const banks = bankFiles(held).map(bank => ({...bank, wanted: marked(bank.wanted)}));
  const late = [...kinds, ...banks].flatMap(item => item.wanted).filter(item => item.late && !item.skipped).length;
  return {kinds, banks, late};
}
