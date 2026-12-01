import type {PdfLine} from './bpce';
import type {Payslip} from './types';

/*
 * French payslips (bulletins de paie) read from their PDFs: the figures only, never the holder's details (social
 * security number, address). Three layouts: Akeneo's from 2025 ("BULLETIN DE PAIE", "Du 01-11-2026 au 30-11-2026"),
 * its earlier one ("BULLETIN DE SALAIRE", "Période de paie : 01/10/2019 au 31/10/2019"), and Sage's ("© Sage", AGT
 * Digital's, scanned: read with macOS's text recognition by scripts/import-payslips.ts, so its rows are looser).
 */

/** A row of the page: the runs at one height, left to right. */
export interface Row {
  page: number;
  top: number;
  cells: {left: number; text: string}[];
  text: string;
}

/** The runs at one height (within `slack` points) as rows, top to bottom. */
export function rowsOf(lines: PdfLine[], slack: number): Row[] {
  const sorted = [...lines].sort((first, second) => first.page - second.page || first.top - second.top);
  const rows: Row[] = [];
  for (const line of sorted) {
    const row = rows.find(item => item.page === line.page && Math.abs(item.top - line.top) <= slack);
    if (row) row.cells.push({left: line.left, text: line.text});
    else rows.push({page: line.page, top: line.top, cells: [{left: line.left, text: line.text}], text: ''});
  }
  for (const row of rows) {
    row.cells.sort((first, second) => first.left - second.left);
    row.text = row.cells.map(cell => cell.text).join(' ');
  }
  return rows;
}

/** An amount as a payslip writes it: "2.916,67", "6006,34", "4 675,77 €", "2.031,21 EUR". */
const AMOUNT = /^-?\d{1,3}(?:[.\s  ]?\d{3})*,\d{2}(?:\s*(?:€|EUR))?$/;

function amountOf(text: string) {
  return Number(
    text
      .replace(/\s*(?:€|EUR)$/, '')
      .replace(/[.\s  ]/g, '')
      .replace(',', '.'),
  );
}

/** The amounts in a row, left to right, with where each starts. */
function amountsOf(row: Row | undefined) {
  return (row?.cells ?? []).filter(cell => AMOUNT.test(cell.text)).map(cell => ({...cell, value: amountOf(cell.text)}));
}

/**
 * The first row whose text matches and that holds an amount: a payslip on two pages repeats its headings on the first,
 * with the amounts on the second.
 */
const rowWith = (rows: Row[], pattern: RegExp) =>
  rows.find(row => pattern.test(row.text) && amountsOf(row).length > 0) ?? rows.find(row => pattern.test(row.text));

/** The tax withheld: the amount right after its rate (a running total for the year may follow). */
function taxOf(row: Row | undefined) {
  const amounts = amountsOf(row);
  const rate = row?.cells.find(cell => /^\d{1,2}(?:,\d+)?\s*%$/.test(cell.text));
  return (rate ? amounts.find(cell => cell.left > rate.left) : amounts.at(-1))?.value ?? 0;
}

/** A rate as written: "7,00 %", "0%", "11,4 %". */
function rateOf(row: Row | undefined) {
  const cell = row?.cells.find(item => /^\d{1,2}(?:,\d+)?\s*%$/.test(item.text));
  return cell ? Number(cell.text.replace(/\s*%$/, '').replace(',', '.')) : null;
}

const round = (value: number) => Math.round(value * 100) / 100;

const FRENCH_MONTHS = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
];

const plainText = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * An employer's name as people write it: "AKENEO" is "Akeneo", "AGT DIGITAL" is "AGT Digital" (a word of three letters
 * or fewer stays in capitals), and the town after it goes ("AKENEO NANTES").
 */
export function employerName(text: string, town: string | null) {
  const words = text.trim().split(/\s+/);
  if (town && words.length > 1 && plainText(words.at(-1) ?? '') === plainText(town)) words.pop();
  return words
    .map(word =>
      word.length <= 3 && /^[A-Z]+$/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ');
}

/** The town of the first address on the page ("44100 NANTES"). */
function townOf(rows: Row[]) {
  for (const row of rows) {
    const match = /^\d{5}\s+([A-ZÀ-Ü' -]+)$/.exec(row.cells[0]?.text ?? '');
    if (match) return match[1].trim();
  }
  return null;
}

/** The text in the cell after a label in its row ("Emploi : Senior Software Engineer"). */
function afterLabel(row: Row | undefined, label: RegExp) {
  if (!row) return null;
  const inline = new RegExp(`${label.source}\\s*:?\\s*(.+)$`).exec(
    row.cells.find(cell => label.test(cell.text))?.text ?? '',
  );
  if (inline?.[1]?.trim() && inline[1].trim() !== ':') return inline[1].trim();
  const index = row.cells.findIndex(cell => label.test(cell.text));
  const next = row.cells.slice(index + 1).find(cell => cell.text.trim() !== ':');
  return next ? next.text.replace(/^:\s*/, '').trim() : null;
}

/** A line of pay on top of the base: a bonus, on-call, overtime, the holiday bonus, a tax-free bonus. */
const EXTRA = /\bprime\b|^\d*\s*pr\.|astreinte|partage de la valeur|int[ée]ressement|participation|heures suppl/i;

/**
 * The extras on a payslip, each with its amount (the last on its row, what it adds) and its label without the line's
 * number ("1005 Prime Objectif"). `amount` reads a row's amount right of its label, as its layout writes it.
 */
function extrasOf(rows: Row[], amount: (row: Row, after: number) => number | undefined) {
  const extras: {label: string; amount: number}[] = [];
  for (const row of rows) {
    const label = row.cells.find(cell => EXTRA.test(cell.text));
    if (!label || /cumul|total/i.test(row.text)) continue;
    const value = amount(row, label.left);
    const name = label.text.replace(/^\d+\s+/, '').trim();
    if (value === undefined || value < 0.5 || extras.some(item => item.label === name && item.amount === value))
      continue;
    extras.push({label: name, amount: round(value)});
  }
  return extras;
}

/** A row's last amount, on a PDF with text; none for no row. */
const lastAmount = (row: Row | undefined) => amountsOf(row).at(-1)?.value;

/** Akeneo's payslips from June 2025 on. */
function readNewLayout(rows: Row[]): Payslip | null {
  const period = rowWith(rows, /Du \d{2}-\d{2}-\d{4} au \d{2}-\d{2}-\d{4}/)?.text.match(/Du \d{2}-(\d{2})-(\d{4})/);
  const gross = amountsOf(rowWith(rows, /BRUT FISCAL/)).at(-1)?.value;
  const totals = amountsOf(rowWith(rows, /^TOTAL DES COTISATIONS ET CONTRIBUTIONS/));
  const taxable = amountsOf(rowWith(rows, /^Net fiscal/)).at(-1)?.value;
  const beforeTax = amountsOf(rowWith(rows, /^NET A PAYER AVANT IMPOT/)).at(-1)?.value;
  const taxRow = rowWith(rows, /^Impôt sur le revenu prélevé à la source/);
  const net = amountsOf(rowWith(rows, /^NET A PAYER AU SALARIE/)).at(-1)?.value;
  if (!period || gross === undefined || totals.length < 2 || beforeTax === undefined || net === undefined) return null;
  const paid = rowWith(rows, /Date de règlement/)?.text.match(/(\d{2})-(\d{2})-(\d{4})/);
  return {
    month: `${period[2]}-${period[1]}`,
    employer: employerName(rows[0]?.cells[0]?.text ?? '', townOf(rows)),
    job: afterLabel(rowWith(rows, /^Emploi\b/), /Emploi/),
    paidOn: paid ? `${paid[3]}-${paid[2]}-${paid[1]}` : null,
    gross,
    base: lastAmount(rowWith(rows, /^Salaire (?:forfaitaire|de base)/i)) ?? null,
    extras: extrasOf(rows, lastAmount),
    contributions: totals[0].value,
    employerContributions: totals[1].value,
    taxable: taxable ?? gross - totals[0].value,
    netBeforeTax: beforeTax,
    tax: taxOf(taxRow),
    taxRate: rateOf(taxRow),
    net,
  };
}

/** Akeneo's payslips up to May 2025. */
function readOldLayout(rows: Row[]): Payslip | null {
  const period = rowWith(rows, /Période de paie/)?.text.match(/(\d{2})\/(\d{2})\/(\d{4}) au/);
  const gross = amountsOf(rowWith(rows, /REMUNERATION TOTALE/)).at(-1)?.value;
  const contributions = amountsOf(rowWith(rows, /TT COTISATIONS SALARIALES/)).at(-1)?.value;
  const employerContributions = amountsOf(rowWith(rows, /TT COTISATIONS PATRONALES/)).at(-1)?.value;
  const taxable = amountsOf(rowWith(rows, /\*NET IMPOSABLE\*/)).at(-1)?.value;
  const beforeTax = amountsOf(rowWith(rows, /^NET A PAYER AVANT IMPOT/)).at(-1)?.value;
  const taxRow = rowWith(rows, /^Impôt sur le revenu prélevé à la source/);
  const netRow =
    rows.find(row => /NET A PAYER/.test(row.text) && !/AVANT IMPOT/.test(row.text) && amountsOf(row).length > 0) ??
    rows.find(row => /NET A PAYER/.test(row.text) && !/AVANT IMPOT/.test(row.text));
  const net = amountsOf(netRow).at(-1)?.value ?? Number.NaN;
  if (!period || gross === undefined || contributions === undefined || beforeTax === undefined || Number.isNaN(net)) {
    return null;
  }
  const siege = rows.findIndex(row => /Siège social/.test(row.text));
  const paid = rowWith(rows, /PAIEMENT PAR/)?.text.match(/Le (\d{1,2}) (\p{L}+) (\d{4})/u);
  const paidMonth = paid ? FRENCH_MONTHS.indexOf(plainText(paid[2])) + 1 : 0;
  return {
    month: `${period[3]}-${period[2]}`,
    employer: employerName(rows[siege + 1]?.cells[0]?.text ?? '', null),
    job: afterLabel(rowWith(rows, /^Emploi :/), /Emploi/),
    paidOn: paid && paidMonth ? `${paid[3]}-${String(paidMonth).padStart(2, '0')}-${paid[1].padStart(2, '0')}` : null,
    gross,
    base: lastAmount(rowWith(rows, /Forfait \d+ jours|salaire de base/i)) ?? null,
    extras: extrasOf(rows, lastAmount),
    contributions,
    employerContributions: employerContributions ?? 0,
    taxable: taxable ?? gross - contributions,
    netBeforeTax: beforeTax,
    tax: taxOf(taxRow),
    taxRate: rateOf(taxRow),
    net,
  };
}

/**
 * An amount as text recognition reads it off a scan: marks stick to either end ("• 4367,80", "2333,33ź"), and a last
 * 0 often comes out as letters ("2117,2ął" for 2117,20). Null when it holds no amount.
 */
export function scannedAmount(text: string) {
  const match = /^\D{0,3}(\d{1,6})[,.](\d{1,2})(?:\D*)$/.exec(text.trim());
  return match ? Number(`${match[1]}.${match[2].padEnd(2, '0')}`) : null;
}

/**
 * Sage's payslips (AGT Digital, 2014 to 2018), as text recognition reads a scan. Its figures are in the totals box at
 * the bottom: a heading per column (gross, the employee's contributions, the employer's, benefits in kind, taxable,
 * hours, overtime, net to pay), then the month's row ("Période") and the year's ("Année"). Recognised text comes in
 * loose rows, so each number goes to the column whose heading starts nearest on its left, and to the row whose label
 * is nearest in height; the net to pay sits between the two, in a box of its own. No income tax was withheld before
 * 2019.
 */
function readSageLayout(lines: PdfLine[], rows: Row[]): Payslip | null {
  const paid = rowWith(rows, /Paiement le/)?.text.match(/(\d{2})\/(\d{2})\/(\d{2,4})/);
  const headings = {
    gross: /Salaire brut/i,
    contributions: /^salariales$/i,
    employerContributions: /^patronales$/i,
    benefits: /^nature$/i,
    taxable: /Net imposable/i,
    hours: /travaill/i,
    overtime: /suppl/i,
    net: /NET A PAYER/,
  };
  const found = Object.entries(headings).flatMap(([key, pattern]) => {
    const line = lines.find(item => pattern.test(item.text) && item.top > 600);
    return line ? [{key, left: line.left, top: line.top}] : [];
  });
  if (!paid || found.length < Object.keys(headings).length) return null;
  const bottom = Math.max(...found.map(heading => heading.top));
  const end = lines.find(line => /^Compteurs$|^Pris$/.test(line.text) && line.top > bottom)?.top ?? bottom + 40;
  const period = lines.find(line => /^P[ée]riode$/.test(line.text) && line.top > bottom && line.top < end)?.top;
  const whole = lines.find(line => /^Ann[ée]e$/.test(line.text) && line.top > bottom && line.top < end)?.top;
  if (period === undefined) return null;
  const columns = new Map<string, number>();
  for (const line of lines) {
    const amount = scannedAmount(line.text);
    if (line.top <= bottom || line.top >= end || amount === null) continue;
    const heading = found
      .filter(item => item.left <= line.left + 5)
      .sort((first, second) => second.left - first.left)[0];
    const ofMonth = whole === undefined || Math.abs(line.top - period) < Math.abs(line.top - whole);
    if (heading && (ofMonth || heading.key === 'net')) columns.set(heading.key, amount);
  }
  const month = (key: string) => columns.get(key);
  const [gross, contributions, employerContributions, taxable, net] = [
    'gross',
    'contributions',
    'employerContributions',
    'taxable',
    'net',
  ].map(month);
  if ([gross, contributions, employerContributions, taxable, net].some(value => value === undefined)) return null;
  const year = paid[3].length === 2 ? `20${paid[3]}` : paid[3];
  const employer = lines.find(line => line.top < 80 && !/BULLETIN/.test(line.text) && /^[A-Z][A-Z ]+$/.test(line.text));
  // The pay lines are above the gross's ("Total Brut"), their amount right of their label and left of the absences
  // calendar down the right side ("01/06/16", "1,00 SAM").
  const grossTop = rows.find(row => /Total Brut/.test(row.text))?.top ?? bottom;
  const calendar = 440;
  const scanned = (row: Row, after: number) =>
    row.cells
      .filter(cell => cell.left > after && cell.left < calendar)
      .map(cell => scannedAmount(cell.text))
      .filter((value): value is number => value !== null)
      .at(-1);
  const baseRow = rows.find(row => /Salaire (?:mensuel|de la P[ée]riode)/i.test(row.text) && row.top < grossTop);
  return {
    month: `${year}-${paid[2]}`,
    employer: employerName(employer?.text ?? '', null),
    job: afterLabel(rowWith(rows, /^Emploi\b/), /Emploi/),
    paidOn: `${year}-${paid[2]}-${paid[1]}`,
    gross: gross ?? 0,
    base: baseRow ? (scanned(baseRow, 0) ?? null) : null,
    extras: extrasOf(
      rows.filter(row => row.top < grossTop),
      scanned,
    ),
    contributions: contributions ?? 0,
    employerContributions: employerContributions ?? 0,
    taxable: taxable ?? 0,
    netBeforeTax: net ?? 0,
    tax: 0,
    taxRate: null,
    net: net ?? 0,
  };
}

/** Whether the lines are a payslip's: its title is on the page. */
export function isPayslip(lines: PdfLine[]) {
  return lines.some(line => /BULLETIN DE (?:PAIE|SALAIRE)/.test(line.text));
}

/**
 * A payslip's figures, or null when the lines are none of the layouts known. `scanned`: the lines come from text
 * recognition, whose rows are looser.
 */
export function readPayslip(lines: PdfLine[], scanned = false): Payslip | null {
  if (!isPayslip(lines)) return null;
  const rows = rowsOf(lines, scanned ? 4 : 2);
  const read = lines.some(line => /© Sage/.test(line.text))
    ? readSageLayout(lines, rows)
    : lines.some(line => /BULLETIN DE SALAIRE/.test(line.text))
      ? readOldLayout(rows)
      : readNewLayout(rows);
  if (!read) return null;
  return {
    ...read,
    gross: round(read.gross),
    base: read.base === null ? null : round(read.base),
    contributions: round(read.contributions),
    employerContributions: round(read.employerContributions),
    taxable: round(read.taxable),
    netBeforeTax: round(read.netBeforeTax),
    tax: round(read.tax),
    net: round(read.net),
  };
}

/** A payslip's key in the store: its month and employer ("2026-11:akeneo"). */
export const payslipKey = (payslip: Pick<Payslip, 'month' | 'employer'>) =>
  `${payslip.month}:${plainText(payslip.employer)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`;

/**
 * What does not add up on a payslip, as words (none when all is well): gross less contributions is the net before
 * tax, give or take what the payslip adds or takes beside the pay (meal vouchers, transport, benefits in kind), and
 * the net before tax less the tax withheld is the net paid.
 */
export function payslipProblems(payslip: Payslip) {
  const problems: string[] = [];
  const aside = payslip.netBeforeTax - (payslip.gross - payslip.contributions);
  if (Math.abs(aside) > Math.max(250, payslip.gross * 0.08)) {
    problems.push(`gross less contributions is ${round(aside)} off the net before tax`);
  }
  if (Math.abs(payslip.netBeforeTax - payslip.tax - payslip.net) > 0.05) {
    problems.push('net before tax less the tax is not the net paid');
  }
  if (payslip.taxable < payslip.netBeforeTax * 0.8 || payslip.taxable > payslip.gross) {
    problems.push('the taxable pay is out of range');
  }
  return problems;
}
