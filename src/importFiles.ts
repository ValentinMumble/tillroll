import type {PdfLine} from './bpce';
import {money} from './format';
import {dayLabel, periodLabel} from './periods';
import {readStatement} from './statement';
import {messageOf} from './text';
import type {Payslip, SavingsStatement, TaxNotice, Trades, Transaction} from './types';

/** What a batch of files held, by kind, and the ones left out with why (a sentence without its period). */
export interface ReadFiles {
  statements: {file: string; transactions: Transaction[]}[];
  payslips: Payslip[];
  taxNotices: TaxNotice[];
  /** BPCE Vie's yearly statements, in the order picked. */
  assuranceVie: {file: string; statement: SavingsStatement}[];
  /** The PEA's trade notices, in the order picked. */
  trades: {file: string; trades: Trades}[];
  problems: {file: string; reason: string}[];
}

const UNKNOWN_PDF =
  'Tillroll reads payslips, income tax notices, BPCE Vie statements and BoursoBank trade notices, as PDFs with text ' +
  'in them (a scan has none)';

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/** Puts a PDF where it belongs, by what it says. The readers load only now, like pdf.js. */
async function sortPdf(file: string, lines: PdfLine[], read: ReadFiles) {
  const [
    {isPayslip, readPayslip},
    {isTaxNotice, readTaxNotice},
    {isBpceStatement, readBpceStatement},
    {isTradeNotice, readTradeNotice},
  ] = await Promise.all([import('./payslip'), import('./taxNotice'), import('./bpce'), import('./trades')]);
  if (isPayslip(lines)) {
    const payslip = readPayslip(lines);
    if (!payslip) throw new Error('A payslip in a layout Tillroll does not know');
    read.payslips.push(payslip);
  } else if (isTaxNotice(lines)) {
    const notice = readTaxNotice(lines);
    if (!notice) throw new Error('A tax notice whose year or tax could not be found');
    read.taxNotices.push(notice);
  } else if (isBpceStatement(lines)) {
    const statement = readBpceStatement(lines);
    if (!statement || statement.movements.length + statement.values.length === 0) {
      throw new Error('A BPCE Vie statement with no lines that could be read');
    }
    read.assuranceVie.push({file, statement});
  } else if (isTradeNotice(lines)) {
    read.trades.push({file, trades: readTradeNotice(lines)});
  } else {
    throw new Error(UNKNOWN_PDF);
  }
}

/**
 * Reads files of any kind Tillroll knows, told apart by what is in them: bank and PayPal statements (CSV, Excel),
 * payslips, tax notices, BPCE Vie statements and the PEA's trade notices (PDF). A file that cannot be read leaves the others alone.
 */
export async function readFiles(
  files: File[],
  readPdf = async (file: File) => (await import('./pdfLines')).readPdfLines(file),
): Promise<ReadFiles> {
  const read: ReadFiles = {statements: [], payslips: [], taxNotices: [], assuranceVie: [], trades: [], problems: []};
  for (const file of files) {
    try {
      if (isPdf(file)) await sortPdf(file.name, await readPdf(file), read);
      else read.statements.push({file: file.name, transactions: await readStatement(file)});
    } catch (error) {
      read.problems.push({file: file.name, reason: messageOf(error)});
    }
  }
  return read;
}

/** "Oct 2026", or "Oct 2026 to Dec 2026" for several. */
const span = (names: string[]) => (names[0] === names.at(-1) ? names[0] : `${names[0]} to ${names.at(-1)}`);

/** What was read and where it went, then the files left out: those with the same reason together. */
export function importWords({statements, payslips, taxNotices, assuranceVie, trades, problems}: ReadFiles) {
  const words: string[] = [];
  if (statements.length > 0) {
    // Statements of overlapping months hold the same payments: each counts once.
    const count = new Set(statements.flatMap(item => item.transactions.map(transaction => transaction.id))).size;
    const source = statements.length === 1 ? statements[0].file : `${statements.length} files`;
    words.push(`${count === 1 ? '1 transaction' : `${count} transactions`} read from ${source}.`);
  }
  if (payslips.length > 0) {
    const months = payslips.map(payslip => payslip.month).sort();
    const count = payslips.length === 1 ? '1 payslip' : `${payslips.length} payslips`;
    words.push(`${count} read (${span(months.map(month => periodLabel(month, 'month')))}).`);
  }
  if (taxNotices.length > 0) {
    const years = taxNotices.map(notice => notice.year).sort();
    const which = taxNotices.length === 1 ? 'The tax notice' : `${taxNotices.length} tax notices`;
    words.push(`${which} for ${span(years)} income read.`);
  }
  if (payslips.length + taxNotices.length > 0) {
    words.push(`${payslips.length + taxNotices.length === 1 ? 'It is' : 'They are'} in Career.`);
  }
  if (assuranceVie.length > 0) {
    const name = assuranceVie[0].statement.contract || 'Assurance vie';
    const lines = assuranceVie.reduce((total, item) => total + item.statement.movements.length, 0);
    const source = assuranceVie.length === 1 ? assuranceVie[0].file : `${assuranceVie.length} statements`;
    const end = assuranceVie
      .flatMap(item => item.statement.values)
      .sort((first, second) => (first.date < second.date ? -1 : 1))
      .at(-1);
    words.push(
      `${name}: ${lines === 1 ? '1 line' : `${lines} lines`} read from ${source}` +
        (end ? `, its value ${money(end.value, 'EUR', true)} on ${dayLabel(end.date, true)}.` : '.') +
        ' They are in Money, on its card.',
    );
  }
  // A notice picked twice counts once.
  const traded = Object.values(Object.assign({}, ...trades.map(item => item.trades)) as Trades);
  if (traded.length === 1) {
    const [{side, quantity, name, date}] = traded;
    const what = `${quantity.toLocaleString('en-GB')} ${name} ${side === 'buy' ? 'bought' : 'sold'}`;
    words.push(`PEA trade notice read: ${what} on ${dayLabel(date, true)}. It is in Money, on the PEA.`);
  } else if (traded.length > 1) {
    const days = traded.map(trade => trade.date).sort();
    const when = span([...new Set(days)].map(day => dayLabel(day, true)));
    words.push(`${traded.length} PEA trade notices read (${when}). They are in Money, on the PEA.`);
  }
  const reasons = new Map<string, string[]>();
  for (const {file, reason} of problems) reasons.set(reason, [...(reasons.get(reason) ?? []), file]);
  for (const [reason, names] of reasons) words.push(`Not read: ${names.join(', ')}. ${reason.replace(/\.$/, '')}.`);
  return words.join(' ');
}

/** The names in those words, shown as written: the accounts, their funds, who sent the files and the files themselves. */
export function importNames({assuranceVie, trades, problems}: ReadFiles) {
  return [
    ...assuranceVie.flatMap(({file, statement}) => [file, statement.contract || 'Assurance vie']),
    ...trades.flatMap(item => Object.values(item.trades).map(trade => trade.name)),
    ...problems.map(item => item.file),
    ...['PEA', 'BPCE Vie', 'BoursoBank'],
  ];
}
