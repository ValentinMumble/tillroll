// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import App from './App';
import {loadTheRest} from './onDemand';
import {sampleTransactions} from './sample';
import {saveCategoryView, saveGrain, saveLocalData, saveLocalSorting} from './storage';
import {TABS} from './tabs';
import type {Payslip} from './types';

/**
 * Every view drawn whole, in a stand-in browser, on the sample data: a view that crashes, or that React complains
 * about, fails here. What they say is each part's own tests' to check.
 */

const TODAY = '2026-10-15';

/** A year of made-up payslips, for Career. */
const payslips = Object.fromEntries(
  Array.from({length: 12}, (_item, index): [string, Payslip] => {
    const month = `2026-${String(index + 1).padStart(2, '0')}`;
    return [
      `${month}|Example Works`,
      {
        month,
        employer: 'Example Works',
        job: 'Engineer',
        paidOn: null,
        gross: 4000,
        base: 4000,
        extras: [],
        contributions: 900,
        employerContributions: 1600,
        taxable: 3200,
        netBeforeTax: 3100,
        tax: 200,
        taxRate: 6.2,
        net: 2900,
      },
    ];
  }).slice(0, 9),
);

/** What a visitor may have added to the sample: a sale in a category, a trip, savings, a budget, a goal, a tax notice. */
function addEverything() {
  const transactions = sampleTransactions();
  const incoming = transactions.find(item => item.amount > 0 && item.date.startsWith('2026') && item.kind === 'income');
  const latest = transactions.filter(item => item.kind === 'card').slice(0, 4);
  saveLocalSorting({
    paymentCategories: incoming ? {[incoming.id]: 'shopping'} : {},
    labels: Object.fromEntries(latest.map(item => [item.id, ['Example trip']])),
    trips: {'Example trip': {}},
    savingsValues: {
      'added-1': {
        name: 'Example savings',
        values: [
          {date: '2026-01-01', value: 1000},
          {date: '2026-09-01', value: 1020},
        ],
      },
    },
    budgets: {groceries: 300},
    savingsGoals: {'2026-01': 200},
    payslips,
    taxNotices: {
      '2025': {
        year: '2025',
        shares: 1,
        joint: false,
        salaries: 38_000,
        taxable: 34_000,
        tax: 2500,
        withheld: 2400,
        balance: 100,
      },
    },
  });
}

function emptyStorage() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

let root: Root | null = null;
let problems: unknown[] = [];

/** Opens the app at an address. */
async function open(hash: string) {
  window.history.replaceState(null, '', `/${hash}`);
  const page = document.body.appendChild(document.createElement('div'));
  root = createRoot(page, {onUncaughtError: error => problems.push(error)});
  await act(async () => root?.render(<App />));
  return page;
}

const press = async (page: Element, words: string) => {
  const button = [...page.querySelectorAll('button')].find(item => item.textContent?.trim() === words);
  expect(button, `the "${words}" button`).toBeDefined();
  await act(async () => button?.click());
};

// The views that load apart, as the page does in the background (onDemand's own tests have the wait).
beforeAll(loadTheRest);

beforeEach(() => {
  vi.useFakeTimers({toFake: ['Date'], now: new Date(`${TODAY}T12:00:00`)});
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Nothing goes out: a view that needs the network shows what it does without it.
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('No network in tests')));
  vi.spyOn(console, 'error').mockImplementation((...words) => void problems.push(words.join(' ')));
  problems = [];
  // Node has a localStorage of its own, which does nothing without a file: the test's is a plain list.
  vi.stubGlobal('localStorage', emptyStorage());
  saveLocalData({source: 'sample'});
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the app', () => {
  it('opens on its first screen with no data', async () => {
    saveLocalData(null);
    const page = await open('');
    expect(page.textContent).toContain('sample data');
    expect(problems).toEqual([]);
  });

  it.each(TABS.map(item => item.key))('draws %s', async tab => {
    const page = await open(`#${tab}`);
    expect(page.querySelector('main')?.textContent?.length).toBeGreaterThan(40);
    expect(problems).toEqual([]);
  });

  it.each(TABS.map(item => item.key))('draws %s with everything a visitor can add', async tab => {
    addEverything();
    const page = await open(`#${tab}`);
    expect(page.querySelector('main')?.textContent?.length).toBeGreaterThan(40);
    expect(problems).toEqual([]);
  });

  it('opens a store, picks its category and renames it, all at once', async () => {
    const page = await open('#stores');
    const edit = page.querySelector<HTMLButtonElement>('main .row-edit');
    await act(async () => edit?.click());
    const dialog = () => page.querySelector('.store-dialog');
    expect(dialog()?.querySelector('.store-screen')?.textContent).toMatch(/payment/);
    const [category, rename] = dialog()?.querySelectorAll<HTMLButtonElement>('.store-key') ?? [];
    await act(async () => category.click());
    const travel = dialog()?.querySelector<HTMLButtonElement>('.category-picker [aria-label="Travel"]');
    await act(async () => travel?.click());
    // The categories fold away and the dialog stays, on the new category.
    expect(dialog()?.querySelector('.category-picker')).toBeNull();
    expect(category.textContent).toBe('Travel');
    await act(async () => rename.click());
    expect(dialog()?.querySelector('.store-rename input')).not.toBeNull();
    expect(problems).toEqual([]);
  });

  it('opens a payment on every category, with where the choice applies', async () => {
    const page = await open('#payments');
    await act(async () => page.querySelector<HTMLButtonElement>('main .category-button')?.click());
    const sheet = page.querySelector('.category-sheet');
    expect(sheet?.querySelectorAll('.picker-choice').length).toBeGreaterThan(12);
    expect(sheet?.querySelectorAll('.scope-keys [aria-pressed="true"]').length).toBe(1);
    // The whole store at first, which asks before it changes other payments; a no leaves the sheet open.
    const asked = vi.fn(() => false);
    window.confirm = asked;
    await act(async () => sheet?.querySelector<HTMLButtonElement>('.category-picker [aria-label="Travel"]')?.click());
    expect(asked).toHaveBeenCalledOnce();
    expect(page.querySelector('.category-sheet')).not.toBeNull();
    expect(problems).toEqual([]);
  });

  it.each(['week', 'year', 'all'] as const)('draws the views a period changes, by %s', async grain => {
    addEverything();
    saveGrain(grain);
    const page = await open('#overview');
    for (const tab of ['payments', 'categories', 'stores', 'money'] as const) {
      await press(page, TABS.find(item => item.key === tab)?.label ?? tab);
      expect(page.querySelector('main')?.textContent?.length).toBeGreaterThan(40);
    }
    expect(problems).toEqual([]);
  });

  it('sets what the savings earn beside a Livret A', async () => {
    addEverything();
    const page = await open('#money');
    expect(page.querySelector('.earnings')?.closest('details')?.querySelector('summary')?.textContent).toMatch(
      /^What your savings earn: €\d+ (more|less) than a Livret A$/,
    );
    expect(page.querySelectorAll('.earning-rate').length).toBeGreaterThanOrEqual(2);
    expect(problems).toEqual([]);
  });

  it('says what a category bought and sold, in the mixer and in its dialog', async () => {
    addEverything();
    saveGrain('year');
    const page = await open('#categories');
    const channel = [...page.querySelectorAll('.channel')].find(item => item.textContent?.includes('Shopping'));
    await act(async () => (channel as HTMLButtonElement).click());
    expect(page.querySelector('.mixer-channel')?.textContent).toMatch(/€[\d,]+ sold/);
    await act(async () => root?.unmount());
    saveCategoryView('trends');
    const trends = await open('#categories');
    const card = [...trends.querySelectorAll('.trend-card')].find(item => item.textContent?.includes('Shopping'));
    await act(async () => (card as HTMLButtonElement).click());
    expect(trends.querySelector('dialog')?.textContent).toMatch(/€[\d,]+ sold/);
    expect(problems).toEqual([]);
  });
});
