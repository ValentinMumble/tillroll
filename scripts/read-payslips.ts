// Reads every payslip and tax notice PDF in a folder (and its subfolders) into the figures Tillroll keeps, on this Mac: a PDF with
// text through pdf.js, as the app reads it, a scan through macOS's text recognition (scripts/ocr.swift). It prints
// each payslip and what does not add up, and with --import sends them to Tillroll in owner mode (OWNER_KEY from
// .env.local, never printed). A scan text recognition cannot read is read by eye: write its figures into the JSON
// --out leaves, then send that with --from.
//
//   node scripts/read-payslips.ts <folder> [--out payslips.json] [--import http://127.0.0.1:5192]
//   node scripts/read-payslips.ts --from payslips.json --import http://127.0.0.1:5192
//
// Node 24 runs it as it is (it strips the types).
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {payslipKey, payslipProblems, readPayslip} from '../src/payslip.ts';
import {readTaxNotice} from '../src/taxNotice.ts';
import type {PdfLine} from '../src/bpce.ts';
import type {Payslip, TaxNotice} from '../src/types.ts';

const repo = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const folder = args.find((arg, index) => !arg.startsWith('--') && !args[index - 1]?.startsWith('--'));
const from = option('--from');
if (!folder && !from) {
  throw new Error(
    'Usage: node scripts/read-payslips.ts <folder> [--out file.json] [--import <site>], or --from file.json',
  );
}

function pdfsIn(path: string): string[] {
  return readdirSync(path)
    .sort()
    .flatMap(name => {
      const full = join(path, name);
      if (statSync(full).isDirectory()) return pdfsIn(full);
      return /\.pdf$/i.test(name) ? [full] : [];
    });
}

const pdfjs = await import(join(repo, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs'));

/** The PDF's text runs, as src/pdfLines.ts reads them in the browser. */
async function textLines(file: string): Promise<PdfLine[]> {
  const task = pdfjs.getDocument({data: new Uint8Array(readFileSync(file)), verbosity: 0});
  const document = await task.promise;
  try {
    const lines: PdfLine[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const {height} = page.getViewport({scale: 1});
      for (const item of (await page.getTextContent()).items) {
        if (!('str' in item) || !item.str.trim()) continue;
        lines.push({
          page: number,
          top: Math.round(height - item.transform[5] - item.height),
          left: Math.round(item.transform[4]),
          text: item.str.trim(),
        });
      }
    }
    return lines;
  } finally {
    await task.destroy();
  }
}

/** The text recognition tool, built once from scripts/ocr.swift. */
function ocrTool() {
  const tool = join(repo, 'node_modules/.cache/payslip-ocr');
  if (!existsSync(tool)) {
    mkdirSync(join(repo, 'node_modules/.cache'), {recursive: true});
    execFileSync('swiftc', ['-O', join(repo, 'scripts/ocr.swift'), '-o', tool], {stdio: 'inherit'});
  }
  return tool;
}

const read: Payslip[] = from ? JSON.parse(readFileSync(from, 'utf8')) : [];
const notices: TaxNotice[] = [];
let failed = 0;
for (const file of folder ? pdfsIn(resolve(folder)) : []) {
  let lines = await textLines(file);
  const scanned = lines.length === 0;
  if (scanned) lines = JSON.parse(execFileSync(ocrTool(), [file], {encoding: 'utf8', maxBuffer: 1 << 26}));
  const name = file.slice(resolve(folder ?? '').length + 1);
  const payslip = readPayslip(lines, scanned);
  const notice = payslip || scanned ? null : readTaxNotice(lines);
  if (notice) {
    notices.push(notice);
    console.log(
      `✓ notice for ${notice.year} income${notice.joint ? ' (joint)' : ''}: tax ${notice.tax}, taken ${notice.withheld}, then ${notice.balance}`,
    );
    continue;
  }
  if (!payslip) {
    failed += 1;
    console.log(`✗ ${name}: not read`);
    continue;
  }
  const named = /(\d{4})-(\d{2})/.exec(name);
  const problems = payslipProblems(payslip);
  if (named && `${named[1]}-${named[2]}` !== payslip.month) problems.push(`its name says ${named[1]}-${named[2]}`);
  read.push(payslip);
  const figures = [
    payslip.gross,
    payslip.contributions,
    payslip.taxable,
    payslip.netBeforeTax,
    payslip.tax,
    payslip.net,
  ];
  console.log(
    `${problems.length ? '!' : '✓'} ${payslip.month} ${payslip.employer.padEnd(12)} ${figures.map(value => value.toFixed(2).padStart(9)).join(' ')}` +
      `${payslip.taxRate === null ? '' : ` ${payslip.taxRate}%`}${scanned ? ' (scan)' : ''}${problems.length ? `  ${problems.join('; ')}` : ''}`,
  );
}
console.log(
  `\n${read.length} payslips and ${notices.length} tax notices read, ${failed} not read. Payslip columns: gross, contributions, taxable, net before tax, tax, net.`,
);

const out = option('--out');
if (out) writeFileSync(out, JSON.stringify(read, null, 2));

const site = option('--import');
if (site) {
  const key = /^OWNER_KEY=["']?([^"'\n]+)/m.exec(readFileSync(join(repo, '.env.local'), 'utf8'))?.[1];
  if (!key) throw new Error('No OWNER_KEY in .env.local');
  const send = async (part: string, body: object, what: string) => {
    const answer = await fetch(new URL(`api/sorting?part=${part}`, site), {
      method: 'PUT',
      headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json'},
      body: JSON.stringify(body),
    });
    console.log(answer.ok ? `Sent ${what} to ${site}.` : `${site} answered ${answer.status}: ${await answer.text()}`);
  };
  if (read.length) {
    await send(
      'payslips',
      {payslips: Object.fromEntries(read.map(payslip => [payslipKey(payslip), payslip]))},
      `${read.length} payslips`,
    );
  }
  if (notices.length) {
    await send(
      'tax-notices',
      {notices: Object.fromEntries(notices.map(notice => [notice.year, notice]))},
      `${notices.length} tax notices`,
    );
  }
}
