import {describe, expect, it} from 'vitest';
import {categoriesFrom} from './categories';
import {statementYears} from './components/StatementSection';
import {toRows} from './rows';
import {
  balanceOn,
  bankBalances,
  countsAsSaved,
  goalFor,
  goalWords,
  growthBetween,
  inOrder,
  putAsideSplit,
  savingsAccounts,
  withCardToDebit,
  withSavingsCategory,
} from './savings';
import type {Balance, SavingsStatement, Transaction} from './types';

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

describe('bank balances', () => {
  const balance = (fields: Partial<Balance>): Balance => ({
    bank: 'Boursorama Banque',
    name: 'A HOLDER',
    currency: 'EUR',
    amount: 60,
    date: '2026-03-15',
    ...fields,
  });

  it('leave out a card listed beside its account', () => {
    const card = balance({name: 'Carte bancaire - A HOLDER', amount: -20, byType: {OTHR: -20}});
    expect(bankBalances([card, balance({})], 'EUR').get('Boursorama Banque')?.amount).toBe(60);
  });

  it('give back the pending payments for a day before them, when the balance has them taken off', () => {
    const paid = toRows(
      [
        {...debit('2026-03-14', 20), bank: 'Boursorama Banque', description: 'KIOSK', kind: 'card', pending: true},
        {...debit('2026-03-12', 40), bank: 'Boursorama Banque', description: 'BAKERY', kind: 'card'},
      ],
      {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories: {}},
    );
    const before = (byType: Record<string, number>) => balanceOn(balance({byType}), paid, '2026-03-10');
    expect(before({CLBD: 80, XPCD: 60})).toBe(120);
    expect(before({ITAV: 60})).toBe(120);
    expect(before({CLBD: 60})).toBe(100);
  });

  describe('with a deferred debit card', () => {
    const bank = 'Crédit Coopératif';
    const card = '123456******7';
    const line = (date: string, amount: number, description: string): Transaction => ({
      ...debit(date, amount),
      id: `${date}-${amount}`,
      bank,
      description,
      kind: 'card',
    });
    const lines = [
      line('2026-03-04', 30, `CB GROCER          FACT 200226      ${card}`),
      line('2026-03-05', 12.5, `CAFE POP                              ${card}`),
      line('2026-03-10', 40.1, `BAKERY 24/24                          ${card}`),
      line('2026-03-11', 60, `RETRAIT DAB 10-03-12345-67890A        ${card}`),
      line('2026-03-12', -8, `CB BOOKSHOP                           ${card}`),
      line('2026-03-13', 100, 'PRLV INSURANCE'),
    ];

    it('take off the card payments not debited yet, and only those', () => {
      const [left] = withCardToDebit([balance({bank, amount: 500, byType: {CLBD: 500}})], lines);
      expect(left).toMatchObject({amount: 447.4, toDebit: 52.6});
      expect(bankBalances([left], 'EUR').get(bank)).toMatchObject({amount: 447.4, toDebit: 52.6});
    });

    it('count a payment on the day it was made, debited or not', () => {
      const paid = toRows(lines, {
        rules: {},
        categories: categoriesFrom([]),
        merges: {},
        labels: {},
        paymentCategories: {},
      });
      const [left] = withCardToDebit([balance({bank, amount: 500, byType: {CLBD: 500}})], lines);
      expect(balanceOn(left, paid, '2026-03-09')).toBeCloseTo(447.4 + 40.1 + 60 - 8 + 100);
      expect(balanceOn(left, paid, '2026-03-04')).toBeCloseTo(balanceOn(left, paid, '2026-02-20'));
    });

    it('leave a balance alone when its bank takes them off itself', () => {
      const expected = balance({bank, amount: 500, byType: {CLBD: 552.6, XPCD: 500}});
      expect(withCardToDebit([expected], lines)).toEqual([expected]);
    });
  });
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

  describe('paid by a transfer with no words of its own', () => {
    const me = ['M DUPONT JEAN'];
    const sent: Transaction = {
      ...debit('2026-12-14', 700),
      id: 'sent',
      description: 'VIR Virement depuis BoursoBank',
      bank: 'Boursorama Banque',
    };
    const received: Transaction = {
      ...sent,
      id: 'received',
      amount: 700,
      description: 'VIR INST M DUPONT JEAN',
      kind: 'income',
      bank: 'Crédit Coopératif',
    };
    const read = (transactions: Transaction[], paymentCategories = {}) => {
      const built = toRows(transactions, {
        rules: {},
        categories: categoriesFrom([]),
        merges: {},
        labels: {},
        paymentCategories,
        me,
      });
      const pea = savingsAccounts(built, '2026-12', {}).find(account => account.key === 'pea');
      return {pea, row: withSavingsCategory(built, {}, {}).find(row => row.id === 'sent')};
    };

    it('is named PEA, counts in it and is not spending', () => {
      const {pea, row} = read([sent]);
      expect(pea?.paidIn).toBe(700);
      expect(row).toMatchObject({store: 'PEA', category: 'savings', spend: 0});
    });

    it('shows as Savings while pending, and counts in the PEA once the bank books it', () => {
      const {pea, row} = read([{...sent, pending: true}]);
      expect(pea).toBeUndefined();
      expect(row).toMatchObject({store: 'PEA', category: 'savings', spend: 0});
    });

    it("is a move to one's other bank when that one got the money", () => {
      const {pea, row} = read([sent, received]);
      expect(pea).toBeUndefined();
      expect(row).toMatchObject({store: 'To Crédit Coopératif', category: 'own'});
    });

    it('is not the PEA once another category is picked for it', () => {
      const {pea, row} = read([sent], {sent: 'transfers'});
      expect(pea).toBeUndefined();
      expect(row?.category).toBe('transfers');
    });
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

describe('goalFor', () => {
  const goals = {'2024-01': 800, '2026-11': 1200};

  it('gives the latest goal set from that month or before', () => {
    expect(goalFor(goals, '2025-06')).toBe(800);
    expect(goalFor(goals, '2026-10')).toBe(800);
    expect(goalFor(goals, '2026-11')).toBe(1200);
    expect(goalFor(goals, '2027-03')).toBe(1200);
  });

  it('gives none before the first goal, or after a 0', () => {
    expect(goalFor(goals, '2023-12')).toBeNull();
    expect(goalFor({...goals, '2027-01': 0}, '2027-02')).toBeNull();
    expect(goalFor({}, '2026-12')).toBeNull();
  });
});

describe('goalWords', () => {
  it('says how a month did against its goal', () => {
    expect(goalWords(1000, 800, 'EUR')).toBe('✓ €800 goal');
    expect(goalWords(540, 800, 'EUR')).toBe('€540 of €800 goal');
  });

  it('shows money taken back from savings as less than nothing', () => {
    expect(goalWords(-500, 800, 'EUR')).toBe('−€500 of €800 goal');
  });
});

describe('putAsideSplit', () => {
  it('covers the income tax from what stayed in the bank first, then from savings', () => {
    // Kept 1,700, 1,200 to savings: 500 stayed in the bank, so 400 of the 900 tax comes from savings.
    expect(putAsideSplit(1700, 1200, 900)).toEqual({taxCovered: 900, fromSavings: 400, towardGoal: 800});
    expect(putAsideSplit(3000, 1200, 900)).toEqual({taxCovered: 900, fromSavings: 0, towardGoal: 1200});
  });

  it('leaves the tax short when the bank and savings do not cover it', () => {
    expect(putAsideSplit(200, 400, 900)).toEqual({taxCovered: 400, fromSavings: 400, towardGoal: 0});
  });

  it('counts money taken back from savings against the goal', () => {
    expect(putAsideSplit(1000, -500, 900)).toEqual({taxCovered: 900, fromSavings: 0, towardGoal: -500});
    expect(putAsideSplit(1000, -500, 0)).toEqual({taxCovered: 0, fromSavings: 0, towardGoal: -500});
  });
});

describe('inOrder', () => {
  const accounts = [{key: 'livret-a'}, {key: 'assurance-vie'}, {key: 'pea'}, {key: 'flat'}];

  it('puts the accounts in the order chosen, the others after as they came', () => {
    expect(inOrder(accounts, ['pea', 'livret-a']).map(account => account.key)).toEqual([
      'pea',
      'livret-a',
      'assurance-vie',
      'flat',
    ]);
    expect(inOrder(accounts, []).map(account => account.key)).toEqual(['livret-a', 'assurance-vie', 'pea', 'flat']);
  });
});

describe('withSavingsCategory', () => {
  const move = (id: string, description: string, amount: number): Transaction => ({
    id,
    date: '2026-11-20',
    amount,
    currency: 'EUR',
    description,
    kind: 'transfer',
    mcc: null,
    pending: false,
    source: 'bank',
  });
  const rowsOf = (paymentCategories = {}) =>
    toRows(
      [
        move('vault-in', 'To EUR Savings Vault', -300),
        move('vault-out', 'From EUR Savings Vault', 120),
        move('pocket', 'To pocket EUR Holidays', -50),
      ],
      {rules: {}, categories: categoriesFrom([]), merges: {}, labels: {}, paymentCategories},
    );

  it("puts the moves to and from Money's savings accounts in Savings, the other own moves staying in My accounts", () => {
    const before = rowsOf();
    const after = withSavingsCategory(before, {}, {});
    const category = (id: string) => after.find(row => row.id === id)?.category;
    expect(before.every(row => row.category === 'own')).toBe(true);
    expect([category('vault-in'), category('vault-out'), category('pocket')]).toEqual(['savings', 'savings', 'own']);
  });

  it('changes no amount: Savings is left out of every total like My accounts', () => {
    const before = rowsOf();
    const after = withSavingsCategory(before, {}, {});
    const money = ({id, amount, spend, counts, leftOut}: (typeof before)[number]) => ({
      id,
      amount,
      spend,
      counts,
      leftOut,
    });
    expect(after.map(money)).toEqual(before.map(money));
  });

  it('keeps a category picked by hand', () => {
    const after = withSavingsCategory(rowsOf({'vault-in': 'other'}), {}, {});
    expect(after.find(row => row.id === 'vault-in')?.category).toBe('other');
  });
});

describe('a livret added by hand', () => {
  const paid = (date: string, description: string): Transaction => ({...debit(date, 300), id: date, description});
  const paidIn = (
    payments: Transaction[],
    stored: Parameters<typeof savingsAccounts>[2],
    labels: Record<string, string[]> = {},
    paymentCategories: Record<string, string> = {},
  ) => {
    const sorting = {rules: {}, categories: categoriesFrom([]), merges: {}, labels, paymentCategories};
    const holders = {'Crédit Coopératif': ['M DUPONT JEAN']};
    return savingsAccounts(toRows(payments, {...sorting, me: ['M DUPONT JEAN']}), '2026-04', stored, holders).map(
      account => [account.name, account.paidIn],
    );
  };
  const livretA = {'added-livret-a': {name: 'Livret A', values: []}};

  it('takes the payments that name it, out of the livret found', () => {
    const payments = [paid('2026-03-04', 'VIREMENT VERS LDDS'), paid('2026-04-04', 'VIREMENT VERS LIVRET A')];
    expect(paidIn(payments, livretA)).toEqual([
      ['LDDS', 300],
      ['Livret A', 300],
    ]);
    expect(paidIn(payments, {})).toEqual([['LDDS', 600]]);
  });

  it('takes the ones labelled with its name, when the bank words both the same', () => {
    const bank = 'Crédit Coopératif';
    const payments = [
      {...paid('2026-03-04', 'VIREMENT VERS LDDS'), bank},
      {...paid('2026-04-04', 'VIR SEPA M DUPONT JEAN'), bank},
    ];
    expect(paidIn(payments, livretA)).toEqual([
      ['LDDS', 600],
      ['Livret A', 0],
    ]);
    expect(paidIn(payments, livretA, {'2026-04-04': ['livret a']})).toEqual([
      ['LDDS', 300],
      ['Livret A', 300],
    ]);
    // A purchase with that label is no money put aside.
    expect(paidIn(payments, livretA, {'2026-04-04': ['livret a']}, {'2026-04-04': 'shopping'})[1]).toEqual([
      'Livret A',
      0,
    ]);
  });
});
