import {amountOf, dayOf, type PdfLine} from './bpce';
import type {Trade, Trades} from './types';

/** A number as the notices write it: "20", "1 200", "10,125". */
const NUMBER = /^\d{1,3}(?:\s\d{3})*(?:,\d+)?$/;
/** An amount with its currency: "202,50 EUR". */
const AMOUNT = /^(\d{1,3}(?:\s\d{3})*(?:,\d+)?)\s+([A-Z]{3})$/;
/** Cells of one line can sit a point or two apart. */
const SAME_ROW = 3;

/** True for Boursorama's (BoursoBank's) "Opération de bourse", the notice of a share bought or sold. */
export function isTradeNotice(lines: PdfLine[]) {
  return (
    lines.some(line => line.text === 'OPERATION DE BOURSE') &&
    lines.some(line => /boursorama|boursobank/i.test(line.text))
  );
}

/** A label's value: the next cell on its line. */
function valueOf(lines: PdfLine[], label: string) {
  const start = lines.find(line => line.text.startsWith(label));
  return start && rightOf(lines, start)[0]?.text;
}

/** The cells on a line past one of them, left to right. */
const rightOf = (lines: PdfLine[], start: PdfLine) =>
  lines
    .filter(line => Math.abs(line.top - start.top) <= SAME_ROW && line.left > start.left)
    .sort((first, second) => first.left - second.left);

/** One notice, a page: the trade and what it is saved under. */
function readPage(lines: PdfLine[]): [string, Trade] {
  const account = lines.find(line => /^Compte\s/.test(line.text))?.text;
  if (account !== 'Compte PEA') throw new Error("A trade notice of another account than a PEA: Tillroll reads a PEA's");
  const side = lines.some(line => /^ACHAT\b/.test(line.text))
    ? 'buy'
    : lines.some(line => /^VENTE\b/.test(line.text))
      ? 'sell'
      : null;
  // The line of the trade: its day, how many, the share's name.
  const day = lines.find(line => /^\d{2}\/\d{2}\/\d{4}$/.test(line.text));
  const [quantity, name] = day ? rightOf(lines, day) : [];
  const date = day && dayOf(day.text);
  const time = lines.find(line => /^\d{2}:\d{2}:\d{2}$/.test(line.text))?.text ?? '';
  const isin = valueOf(lines, 'Code ISIN');
  const price = AMOUNT.exec(valueOf(lines, 'Cours exécuté') ?? '');
  // The amounts, under their headings: before fees, the fees, then what the account paid or got.
  const heading = lines.find(line => line.text === 'Montant brut');
  const amounts = heading
    ? lines
        .filter(line => line.top > heading.top + SAME_ROW && line.top < heading.top + 40 && AMOUNT.test(line.text))
        .sort((first, second) => first.left - second.left)
        .map(line => amountOf(AMOUNT.exec(line.text)?.[1] ?? ''))
    : [];
  const [gross] = amounts;
  const net = amounts.at(-1);
  if (!side || !date || !isin || !/^[A-Z]{2}[A-Z0-9]{10}$/.test(isin) || !price || !NUMBER.test(quantity?.text ?? '')) {
    throw new Error('A trade notice in a layout Tillroll does not know');
  }
  if (price[2] !== 'EUR') throw new Error(`A trade in ${price[2]}: Tillroll reads the ones in euros`);
  const trade: Trade = {
    side,
    date,
    isin,
    name: name?.text ?? isin,
    quantity: amountOf(quantity.text),
    price: amountOf(price[1]),
    fees: Math.round(Math.abs((net ?? 0) - (gross ?? 0)) * 100) / 100,
    net: net ?? 0,
  };
  // The figures check each other: a price read in another's place would not add up.
  const expected = trade.quantity * trade.price;
  if (amounts.length < 2 || expected <= 0 || Math.abs(expected - gross) > Math.max(0.02, expected * 0.005)) {
    throw new Error('A trade notice whose figures do not add up');
  }
  return [[`${date}T${time}`, isin, valueOf(lines, 'Référence :') ?? ''].join(':'), trade];
}

/**
 * The trades of a notice, one a page, each under its day, time, ISIN and reference: the share, how many, the price, the
 * fees and the net amount, never the holder's name, address or account number.
 */
export function readTradeNotice(lines: PdfLine[]): Trades {
  const pages = [...new Set(lines.map(line => line.page))].map(page => lines.filter(line => line.page === page));
  return Object.fromEntries(pages.filter(page => page.some(line => line.text === 'OPERATION DE BOURSE')).map(readPage));
}
