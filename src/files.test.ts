import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {filesOverview, type HeldFiles} from './files';
import {toRows} from './rows';
import type {Connection, Payslip, Payslips, SavingsStatement, TaxNotice, Transaction} from './types';

const categories = categoriesFrom([]);
let lastId = 0;

function payment(fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount' | 'description'>): Transaction {
  lastId += 1;
  return {id: `f${lastId}`, currency: 'EUR', kind: 'card', mcc: null, pending: false, source: 'bank', ...fields};
}

/** A made-up payslip, paid on the 26th. */
const payslip = (month: string, employer = 'Acme', net = 2000): Payslip => ({
  month,
  employer,
  job: null,
  paidOn: `${month}-26`,
  gross: 2600,
  base: 2600,
  extras: [],
  contributions: 500,
  employerContributions: 900,
  taxable: 2200,
  netBeforeTax: 2100,
  taxRate: 5,
  tax: 100,
  net,
});
const payslipsOf = (...list: Payslip[]): Payslips =>
  Object.fromEntries(list.map(item => [`${item.month}:${item.employer.toLowerCase()}`, item]));

/** Pay from Acme, in the bank on the 28th. */
const payOf = (month: string, amount = 2000) =>
  payment({date: `${month}-28`, amount, description: 'Acme SAS', kind: 'income'});

const notice = (year: string): TaxNotice => ({
  year,
  shares: 1,
  joint: false,
  salaries: 26000,
  taxable: 23000,
  tax: 1500,
  withheld: 1200,
  balance: 300,
});
const noticesOf = (...years: string[]) => Object.fromEntries(years.map(year => [year, notice(year)]));

const statementOf = (...dates: string[]): SavingsStatement => ({
  contract: 'Made-up contract',
  movements: [],
  values: dates.map(date => ({date, value: 100, funds: []})),
});

function overview(fields: Partial<HeldFiles>, day: string) {
  const transactions = fields.transactions ?? [];
  const rows = toRows(transactions, {rules: {}, categories, merges: {}, labels: {}, paymentCategories: {}});
  return filesOverview(
    {
      payslips: {},
      taxNotices: {},
      savingsStatements: {},
      trades: {},
      connections: [],
      skipped: [],
      ...fields,
      transactions,
      rows,
    },
    day,
  );
}

describe('payslips', () => {
  const held = {
    payslips: payslipsOf(payslip('2026-09'), payslip('2026-10'), payslip('2026-11')),
    transactions: [payOf('2026-09'), payOf('2026-10'), payOf('2026-11')],
  };
  const payslips = (fields: Partial<HeldFiles>, day: string) => overview(fields, day).kinds[0];

  it('says what is in and when the next one comes', () => {
    const kind = payslips(held, '2026-12-15');
    expect(kind.have).toBe('Sept 2026 to Nov 2026');
    expect(kind.next).toBe('December 2026, around the 26th');
    expect(kind.wanted).toEqual([]);
  });

  it('waits a few days after the pay reached the bank, then wants its payslip', () => {
    const paid = {...held, transactions: [...held.transactions, payOf('2026-12')]};
    expect(payslips(paid, '2026-12-30').next).toBe(
      'December 2026: your pay came in on 28 Dec, so it should be there soon',
    );
    expect(overview(paid, '2026-12-30').late).toBe(0);
    const late = payslips(paid, '2027-01-03');
    expect(late.wanted).toEqual([
      {
        key: 'payslip:2026-12',
        name: 'December 2026',
        why: 'Your pay came in on 28 Dec',
        late: true,
        skipped: false,
      },
    ]);
    expect(late.next).toBe('January 2027, around the 26th');
    expect(overview(paid, '2027-01-03').late).toBe(1);
  });

  it('never takes expenses paid back by the employer for pay', () => {
    const expenses = {...held, transactions: [...held.transactions, payOf('2026-12', 85)]};
    expect(payslips(expenses, '2027-01-10').wanted).toEqual([]);
  });

  it('counts pay of the first days of a month for the month before', () => {
    const paid = payment({date: '2027-01-02', amount: 2000, description: 'Acme SAS', kind: 'income'});
    const [wanted] = payslips({...held, transactions: [...held.transactions, paid]}, '2027-01-12').wanted;
    expect(wanted.key).toBe('payslip:2026-12');
  });

  it('expects nothing once the pay stopped', () => {
    const kind = payslips(held, '2027-03-15');
    expect(kind.wanted).toEqual([]);
    expect(kind.next).toBeNull();
  });

  it('wants a month missing inside a job, not the months between two jobs', () => {
    const list = payslipsOf(payslip('2025-01', 'Old'), payslip('2025-06'), payslip('2025-08'));
    expect(payslips({payslips: list}, '2025-08-30').wanted.map(item => item.key)).toEqual(['payslip:2025-07']);
  });

  it('lists a file the owner does not have, without counting it', () => {
    const list = {payslips: payslipsOf(payslip('2025-06'), payslip('2025-08')), skipped: ['payslip:2025-07']};
    expect(payslips(list, '2025-08-30').wanted[0].skipped).toBe(true);
    expect(overview(list, '2025-08-30').late).toBe(0);
  });
});

describe('tax notices', () => {
  const notices = (fields: Partial<HeldFiles>, day: string) => overview(fields, day).kinds[1];

  it('expects the next one in summer, and wants it from September', () => {
    const held = {taxNotices: noticesOf('2023', '2024', '2025')};
    expect(notices(held, '2026-12-15')).toMatchObject({
      have: '2023 to 2025 income',
      next: '2026 income, in summer 2027',
      wanted: [],
    });
    expect(notices(held, '2027-08-31').wanted).toEqual([]);
    const late = notices(held, '2027-09-01');
    expect(late.wanted.map(item => item.key)).toEqual(['tax-notice:2026']);
    expect(late.next).toBe('2027 income, in summer 2028');
  });

  it('wants a year missing between two, and only lists one with pay before the first', () => {
    const held = {taxNotices: noticesOf('2023', '2025'), payslips: payslipsOf(payslip('2022-12'))};
    const wanted = notices(held, '2026-12-15').wanted;
    expect(wanted.map(item => [item.key, item.late])).toEqual([
      ['tax-notice:2024', true],
      ['tax-notice:2022', false],
    ]);
  });
});

describe('BPCE Vie statements', () => {
  const statements = (dates: string[], day: string) =>
    overview({savingsStatements: {'assurance-vie': statementOf(...dates)}}, day).kinds[2];

  it('expects the whole year after one that stops in the middle', () => {
    expect(statements(['2024-12-31', '2025-12-31', '2026-11-13'], '2026-12-15')).toMatchObject({
      have: '2024 to 13 Nov 2026',
      next: 'All of 2026, early in 2027',
      wanted: [],
    });
  });

  it('wants last year from April on', () => {
    const dates = ['2024-12-31', '2025-12-31', '2026-11-13'];
    expect(statements(dates, '2027-03-31')).toMatchObject({next: 'All of 2026, early in 2027', wanted: []});
    const late = statements(dates, '2027-04-01');
    expect(late.wanted.map(item => item.key)).toEqual(['assurance-vie:2026']);
    expect(late.next).toBe('All of 2027, early in 2028');
  });

  it('wants a year missing between two', () => {
    expect(statements(['2023-12-31', '2025-12-31'], '2026-12-15').wanted.map(item => item.key)).toEqual([
      'assurance-vie:2024',
    ]);
  });
});

describe('banks', () => {
  const connection: Connection = {id: 'Revolut|FR', bank: 'Revolut', expired: false} as Connection;
  const row = (date: string, source: Transaction['source'], bank?: string) =>
    payment({date, amount: -10, description: 'Carrefour', source, ...(bank ? {bank} : {})});

  it('says since when each bank is in, and until when one read from files only', () => {
    const transactions = [
      row('2025-01-04', 'statement'),
      row('2025-02-01', 'bank'),
      row('2025-03-01', 'statement', 'PayPal'),
    ];
    const {banks, late} = overview({transactions, connections: [connection]}, '2025-04-01');
    expect(banks).toMatchObject([
      {bank: 'Revolut', from: '2025-01-04', to: null, connection, wanted: []},
      {bank: 'PayPal', from: '2025-03-01', to: '2025-03-01', connection: null, wanted: []},
    ]);
    expect(late).toBe(0);
  });

  it('finds the hole between the last file and the first sync', () => {
    const {banks, late} = overview(
      {transactions: [row('2025-01-04', 'statement'), row('2025-04-01', 'bank')], connections: [connection]},
      '2025-05-01',
    );
    expect(banks[0].wanted[0].name).toBe('5 Jan 2025 to 31 Mar 2025');
    expect(late).toBe(1);
  });

  it('leaves the sample out', () => {
    expect(overview({transactions: [row('2025-01-04', 'sample')]}, '2025-05-01').banks).toEqual([]);
  });
});

describe('trade notices', () => {
  it('say the days they go from and to, and never that one is missing', () => {
    const trade = {side: 'buy', isin: 'FR0000000001', name: 'ETF', quantity: 1, price: 10, fees: 0, net: 10} as const;
    const trades = {first: {...trade, date: '2026-03-05'}, second: {...trade, date: '2026-05-04'}};
    const kind = overview({trades}, '2026-12-01').kinds.find(item => item.name === 'PEA trade notices');
    expect(kind).toMatchObject({have: '5 Mar 2026 to 4 May 2026', next: 'after your next buy or sale', wanted: []});
  });
});
