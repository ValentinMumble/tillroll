import type {PdfLine} from './bpce';
// With its extension: scripts/read-payslips.ts runs this file in Node as it is.
import {type Row, rowsOf} from './payslip.ts';
import type {TaxNotice} from './types';

/*
 * The French income tax notice (avis d'impôt), read from its PDF: the year's figures only, never names, numbers or
 * addresses. Its layout changed over the years, its wording did not: "Impôt sur les revenus de 2024", "Total des
 * salaires et assimilés", "Revenu imposable", "Total de l'impôt sur le revenu net", "Retenue à la source prélevée",
 * "Solde d'impôt" (a "-" before it: given back), or before 2019 "Montant de votre impôt sur le revenu".
 */

/** An amount as a notice writes it: "25081", "2 153,00 €", "1,00". */
function amountOf(text: string) {
  const value = text
    .replace(/\s*€$/, '')
    .replace(/[\s  ]/g, '')
    .replace(',', '.');
  return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : null;
}

/** The amounts in a row, left to right, and whether a "-" stands alone before the last. */
function amountsOf(row: Row | undefined) {
  const cells = row?.cells ?? [];
  const amounts = cells.flatMap(cell => {
    const value = amountOf(cell.text);
    return value === null ? [] : [{left: cell.left, value}];
  });
  const lastIndex = cells.findLastIndex(cell => amountOf(cell.text) !== null);
  return {amounts, minus: lastIndex > 0 && cells[lastIndex - 1].text.trim() === '-'};
}

const rowWith = (rows: Row[], pattern: RegExp) =>
  rows.find(row => pattern.test(row.text) && amountsOf(row).amounts.length > 0);

/** Whether the lines are a tax notice's. */
export function isTaxNotice(lines: PdfLine[]) {
  const text = lines.map(line => line.text).join(' ');
  return /Impôt sur les revenus de/.test(text) && /Revenu fiscal de référence/.test(text);
}

/** A tax notice's figures, or null when the lines are no notice or its tax cannot be found. */
export function readTaxNotice(lines: PdfLine[]): TaxNotice | null {
  if (!isTaxNotice(lines)) return null;
  const rows = rowsOf(lines, 2);
  const year = lines.map(line => /Impôt sur les revenus de (?:l'année )?(\d{4})/.exec(line.text)?.[1]).find(Boolean);
  const tax = amountsOf(rowWith(rows, /Total de l'impôt sur le revenu net/)).amounts.at(-1)?.value;
  if (!year || tax === undefined) return null;
  const salaries = amountsOf(rowWith(rows, /Total des salaires et assimilés/)).amounts;
  // The salaries' row starts with its line number (2): the declarants' amounts are the ones after it.
  const declared = salaries.filter(amount => amount.left > 200);
  const shares = lines.map(line => /^([1-9],\d{2})$/.exec(line.text.trim())?.[1]).find(Boolean);
  const withheld = amountsOf(rowWith(rows, /Retenue à la source prélevée/)).amounts.at(-1)?.value ?? 0;
  const solde = amountsOf(rowWith(rows, /Solde d'impôt/));
  const before2019 = amountsOf(rowWith(rows, /Montant de votre impôt sur le revenu/)).amounts.at(-1)?.value;
  const balance = solde.amounts.length
    ? (solde.minus ? -1 : 1) * (solde.amounts.at(-1)?.value ?? 0)
    : (before2019 ?? (lines.some(line => /rien à payer/.test(line.text)) ? 0 : tax - withheld));
  const shareCount = shares ? Number(shares.replace(',', '.')) : null;
  return {
    year,
    shares: shareCount,
    joint: (shareCount ?? 1) >= 2 || declared.length >= 2,
    salaries: declared[0]?.value ?? null,
    taxable: amountsOf(rowWith(rows, /^Revenu imposable/)).amounts.at(-1)?.value ?? null,
    tax,
    withheld,
    balance,
  };
}
