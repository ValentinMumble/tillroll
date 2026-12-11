import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {statementYears} from './components/StatementSection';
import {toRows} from './rows';
import {countsAsSaved, growthBetween, savingsAccounts} from './savings';
import type {SavingsStatement, Transaction} from './types';

/** A monthly debit to the assurance vie, as the current account's bank lists it. */
function debit(date: string, amount: number): Transaction {
  return {
    id: `bpce-${date}`,
    date,
    amount: -amount,
    currency: 'EUR',
    description: 'PRLV SEPA BPCE VIE',
    kind: 'transfer',
    mcc: null,
    pending: false,
    source: 'bank',
  };
}

const payment = (date: string, amount: number) => ({
  kind: 'payment' as const,
  label: `Versement programmé du ${date}`,
  date,
  amount,
  details: [],
});

// Opened in August 2024 with €1,000, then €250 a month; the bank data starts with September's debit.
const statement: SavingsStatement = {
  contract: 'MILLEVIE Essentielle 2',
  movements: [
    {...payment('2024-08-09', 1000), label: 'Versement initial du 09/08/2024'},
    payment('2024-09-05', 250),
    payment('2024-10-05', 250),
    {
      kind: 'management-fee',
      label: 'Frais de gestion sur encours du 31/12/2024',
      date: '2024-12-31',
      amount: 4,
      details: [],
    },
    {kind: 'interest', label: "Intérêts de l'année du 31/12/2024", date: '2024-12-31', amount: 12, details: []},
  ],
  values: [
    {date: '2023-12-31', value: 0, funds: []},
    {date: '2024-12-31', value: 1530, funds: [{name: 'Fonds en euros', isin: null, quantity: null, amount: 1530}]},
  ],
};

const rows = toRows([debit('2024-10-04', 250), debit('2024-09-04', 250)], {
  rules: {},
  categories: categoriesFrom([]),
  merges: {},
  labels: {},
  paymentCategories: {},
});

describe('a PEA', () => {
  it.each(['VIR VERS PEA', 'VIR VIREMENT CREATION COMPTE'])('is found from the money moved to it: %s', text => {
    const toPea = {...debit('2026-12-14', 1000), id: 'pea', description: text, bank: 'Boursorama Banque'};
    const rowsOf = toRows([toPea], {
      rules: {},
      categories: categoriesFrom([]),
      merges: {},
      labels: {},
      paymentCategories: {},
    });
    const pea = savingsAccounts(rowsOf, '2026-12', {}).find(account => account.key === 'pea');
    expect(pea?.paidIn).toBe(1000);
    expect(pea?.bank).toBe('Boursorama Banque');
  });
});

describe('an assurance vie with statements', () => {
  const [account] = savingsAccounts(rows, '2024-12', {}, {}, {'assurance-vie': statement});

  it('counts the payments its statements list before the bank data, and no payment twice', () => {
    expect(account.key).toBe('assurance-vie');
    expect(account.paidIn).toBe(1500);
    expect(account.first).toBe('2024-08-09');
    expect(account.flows.map(flow => flow.date)).toEqual(['2024-10-04', '2024-09-04', '2024-08-09']);
  });

  it('grows from its opening by what it holds beyond what was paid in', () => {
    expect(growthBetween(account, {date: '2024-08-08', value: 0}, {date: '2024-12-31', value: 1530})).toBe(30);
  });

  it('adds up each statement: paid in, fees, interest and what it grew', () => {
    expect(statementYears(statement)).toEqual([
      {label: '2024', paidIn: 1500, fees: 4, interest: 12, value: 1530, grown: 30},
    ]);
  });
});

/** A move at Crédit Coopératif, where the livret is too. */
function move(id: string, date: string, amount: number, description: string): Transaction {
  return {
    id,
    date,
    amount,
    currency: 'EUR',
    description,
    kind: 'transfer',
    mcc: null,
    pending: false,
    source: 'bank',
    bank: 'Crédit Coopératif',
  };
}

describe('a livret at the current account’s bank', () => {
  const moves = [
    move('ldds-oct', '2026-10-04', -500, 'VIREMENT VERS LDDS'),
    move('ldds-nov', '2026-11-04', -500, 'VIR SEPA M DUPONT JEAN'),
    // From a joint account at another bank: it names the holder too.
    move('joint', '2026-11-30', 391.1, 'VIR INST M DUPONT JEAN'),
    // The sale of a flat, put in the livret and ignored by hand.
    move('flat', '2026-12-02', -10_000, 'VIR SEPA M DUPONT JEAN'),
    // To one's new account at another bank: it names the holder too, and shows there the next day.
    move('new-bank', '2026-12-08', -800, 'VIR SEPA M DUPONT JEAN'),
    {...move('new-bank-in', '2026-12-09', 800, 'VIR SEPA M DUPONT JEAN'), bank: 'Boursorama Banque'},
  ];
  const livretOf = (paymentCategories = {}) =>
    savingsAccounts(
      toRows(moves, {
        rules: {},
        categories: categoriesFrom([]),
        merges: {},
        labels: {},
        paymentCategories,
        me: ['M DUPONT JEAN'],
      }),
      '2026-12',
      {},
      {'Crédit Coopératif': ['M DUPONT JEAN'], 'Boursorama Banque': ['M DUPONT JEAN']},
    ).find(account => account.key === 'livret');

  it('takes a transfer naming the holder as a move, but not an instant one or one to another bank', () => {
    const livret = livretOf();
    expect(livret?.moves.map(row => row.id)).toEqual(['flat', 'ldds-nov', 'ldds-oct']);
    expect(livret?.months.find(month => month.month === '2026-11')).toMatchObject({paidIn: 500, takenOut: 0});
  });

  it('keeps a move ignored by hand in what was paid in, apart for the kept chart and "to savings"', () => {
    const livret = livretOf({flat: 'ignored'});
    expect(livret?.paidIn).toBe(11_000);
    expect(livret?.months.find(month => month.month === '2026-12')).toMatchObject({paidIn: 10_000, ignored: 10_000});
    expect(livret?.moves.filter(countsAsSaved).map(row => row.id)).toEqual(['ldds-nov', 'ldds-oct']);
  });
});
