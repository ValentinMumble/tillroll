import type {CategoryEdit, Grant, Payslip, SavingsStatement, TaxNotice, Trade} from '../src/types';
import {handle, HttpError, json, readJson} from './_lib/http.js';
import {requireOwner} from './_lib/owner.js';
import {refreshPrices} from './_lib/prices.js';
import {
  BUDGETS,
  CATEGORIES,
  DISTINCT,
  EARLIER_RULES,
  GRANTS,
  LABELS,
  MERGES,
  ORDER_PAYMENTS,
  PAYBACKS,
  PAYMENT_CATEGORIES,
  PAYSLIPS,
  redis,
  RULES,
  SAVINGS_GOALS,
  SAVINGS_ORDER,
  SAVINGS_STATEMENTS,
  SAVINGS_VALUES,
  SKIPPED_FILES,
  TAX_NOTICES,
  TAX_RATE,
  TRADES,
  TRIPS,
} from './_lib/store.js';

/*
 * Everything the owner sorts by hand, saved through one route: the Hobby plan takes 12 functions at most.
 */

const isCategoryKey = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{2,60}$/.test(value);
const isStoreKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 200;

const STATEMENT_KINDS = [
  'payment',
  'entry-fee',
  'management-fee',
  'interest',
  'extra-interest',
  'social-charges',
  'distribution',
  'switch',
  'withdrawal',
];
const isDay = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isAmount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) < 1e9;
const isText = (value: unknown, length: number) => typeof value === 'string' && value.length <= length;

/** A tax notice's figures as src/taxNotice.ts reads them, and nothing else. */
function isTaxNotice(value: unknown, year: string): value is TaxNotice {
  const notice = value as TaxNotice;
  return (
    typeof notice === 'object' &&
    notice !== null &&
    Object.keys(notice).length === 8 &&
    notice.year === year &&
    (notice.shares === null || (isAmount(notice.shares) && notice.shares > 0 && notice.shares <= 20)) &&
    typeof notice.joint === 'boolean' &&
    (notice.salaries === null || isAmount(notice.salaries)) &&
    (notice.taxable === null || isAmount(notice.taxable)) &&
    [notice.tax, notice.withheld, notice.balance].every(isAmount)
  );
}

const isShare = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const isName = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 60;

/** A grant's figures (see Grant), and nothing else. */
function isGrant(value: unknown): value is Grant {
  const grant = value as Grant;
  return (
    typeof grant === 'object' &&
    grant !== null &&
    Object.keys(grant).length === 10 &&
    [grant.employer, grant.plan, grant.kind].every(isName) &&
    [grant.granted, grant.cliff, grant.expires].every(isDay) &&
    Number.isInteger(grant.count) &&
    grant.count > 0 &&
    grant.count < 1e7 &&
    isAmount(grant.price) &&
    grant.price > 0 &&
    isShare(grant.atCliff) &&
    isShare(grant.quarterly)
  );
}

/** A payslip's figures as src/payslip.ts reads them, and nothing else. */
function isPayslip(value: unknown): value is Payslip {
  const payslip = value as Payslip;
  return (
    typeof payslip === 'object' &&
    payslip !== null &&
    Object.keys(payslip).length === 14 &&
    typeof payslip.month === 'string' &&
    /^\d{4}-\d{2}$/.test(payslip.month) &&
    isText(payslip.employer, 120) &&
    (payslip.job === null || isText(payslip.job, 120)) &&
    (payslip.paidOn === null || isDay(payslip.paidOn)) &&
    [
      payslip.gross,
      payslip.contributions,
      payslip.employerContributions,
      payslip.taxable,
      payslip.netBeforeTax,
      payslip.tax,
      payslip.net,
    ].every(isAmount) &&
    (payslip.taxRate === null || (isAmount(payslip.taxRate) && payslip.taxRate >= 0 && payslip.taxRate <= 100)) &&
    (payslip.base === null || isAmount(payslip.base)) &&
    Array.isArray(payslip.extras) &&
    payslip.extras.length <= 30 &&
    payslip.extras.every(
      extra => isText(extra?.label, 120) && isAmount(extra?.amount) && Object.keys(extra).length === 2,
    )
  );
}

/** An assurance vie's statements as src/bpce.ts reads them from their PDFs. */
function isStatement(value: unknown): value is SavingsStatement {
  const statement = value as SavingsStatement;
  return (
    typeof statement === 'object' &&
    statement !== null &&
    isText(statement.contract, 120) &&
    Array.isArray(statement.movements) &&
    statement.movements.length <= 3000 &&
    statement.movements.every(
      movement =>
        STATEMENT_KINDS.includes(movement.kind) &&
        isText(movement.label, 300) &&
        isDay(movement.date) &&
        isAmount(movement.amount) &&
        Array.isArray(movement.details) &&
        movement.details.length <= 100 &&
        movement.details.every(
          detail =>
            (detail.side === 'in' || detail.side === 'out') &&
            isAmount(detail.amount) &&
            (detail.isin === undefined || detail.isin === null || isText(detail.isin, 20)) &&
            (detail.fund === undefined || isText(detail.fund, 120)) &&
            (detail.unitValue === undefined || isAmount(detail.unitValue)),
        ),
    ) &&
    Array.isArray(statement.values) &&
    statement.values.length <= 200 &&
    statement.values.every(
      item =>
        isDay(item.date) &&
        isAmount(item.value) &&
        Array.isArray(item.funds) &&
        item.funds.length <= 200 &&
        item.funds.every(
          fund =>
            isText(fund.name, 120) &&
            (fund.isin === null || isText(fund.isin, 20)) &&
            (fund.quantity === null || isAmount(fund.quantity)) &&
            isAmount(fund.amount),
        ),
    )
  );
}

/** A trade's figures as src/trades.ts reads them, and nothing else. */
function isTrade(value: unknown): value is Trade {
  const trade = value as Trade;
  return (
    typeof trade === 'object' &&
    trade !== null &&
    Object.keys(trade).length === 8 &&
    (trade.side === 'buy' || trade.side === 'sell') &&
    isDay(trade.date) &&
    typeof trade.isin === 'string' &&
    /^[A-Z]{2}[A-Z0-9]{10}$/.test(trade.isin) &&
    isText(trade.name, 120) &&
    [trade.quantity, trade.price, trade.fees, trade.net].every(isAmount) &&
    trade.quantity > 0 &&
    trade.price > 0 &&
    trade.fees >= 0
  );
}

function isEdit(value: unknown): value is CategoryEdit {
  const item = value as CategoryEdit;
  return (
    typeof item === 'object' &&
    item !== null &&
    isCategoryKey(item.key) &&
    typeof item.label === 'string' &&
    item.label.trim().length > 0 &&
    item.label.length <= 40 &&
    typeof item.icon === 'string' &&
    item.icon.length > 0 &&
    item.icon.length <= 16 &&
    typeof item.spending === 'boolean' &&
    (item.group === undefined || (typeof item.group === 'string' && /^[a-z-]{2,20}$/.test(item.group))) &&
    (item.hobby === undefined || typeof item.hobby === 'boolean')
  );
}

function isLabelList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 10 &&
    value.every(label => typeof label === 'string' && label.trim().length > 0 && label.length <= 40)
  );
}

/** A hash of values by payment, changed for some payments: `dropped` tells the values that take it off. */
async function savePerPayment(
  key: string,
  value: unknown,
  valid: (item: unknown) => boolean,
  dropped: (item: unknown) => boolean,
  error: string,
) {
  const entries = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null;
  if (!entries || entries.length > 2000 || !entries.every(([id, item]) => id.length <= 200 && valid(item))) {
    throw new HttpError(400, error);
  }
  const store = redis();
  const kept = entries.filter(([, item]) => !dropped(item));
  const gone = entries.filter(([, item]) => dropped(item)).map(([id]) => id);
  if (kept.length) await store.hset(key, Object.fromEntries(kept));
  if (gone.length) await store.hdel(key, ...gone);
}

const PARTS: Record<string, (body: Record<string, unknown>) => Promise<unknown>> = {
  /**
   * { store, category }: the category of a store, picked by hand, for all its payments: the categories it had before a
   * day go. A null category drops the choice.
   */
  async rules({store: storeKey, category}) {
    if (!isStoreKey(storeKey)) throw new HttpError(400, 'Expected a store');
    if (category !== null && !isCategoryKey(category)) throw new HttpError(400, 'Expected a category');
    await redis().hdel(EARLIER_RULES, storeKey);
    if (category === null) return redis().hdel(RULES, storeKey);
    return redis().hset(RULES, {[storeKey]: category});
  },

  /**
   * { store, category, earlier }: the category of a store from one payment on, and the categories it keeps before
   * (see EarlierRules). A null category drops the choice from then on.
   */
  async 'earlier-rules'({store: storeKey, category, earlier}) {
    const valid =
      isStoreKey(storeKey) &&
      (category === null || isCategoryKey(category)) &&
      Array.isArray(earlier) &&
      earlier.length <= 50 &&
      earlier.every(
        item =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.until === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.until) &&
          (item.category === null || isCategoryKey(item.category)),
      );
    if (!valid) throw new HttpError(400, 'Expected a store, its category and the ones it had before');
    const store = redis();
    const list = (earlier as {until: string; category: string | null}[]).map(({until, category: before}) => ({
      until,
      category: before,
    }));
    if (list.length) await store.hset(EARLIER_RULES, {[storeKey]: list});
    else await store.hdel(EARLIER_RULES, storeKey);
    if (category === null) return store.hdel(RULES, storeKey);
    return store.hset(RULES, {[storeKey]: category});
  },

  /** { categories }: the categories changed or added by hand, all of them at once. */
  async categories({categories}) {
    if (!Array.isArray(categories) || categories.length > 100 || !categories.every(isEdit)) {
      throw new HttpError(400, 'Expected a list of categories');
    }
    return redis().set(
      CATEGORIES,
      categories.map(({key, label, icon, spending, group, hobby}) => ({
        key,
        label: label.trim(),
        icon: icon.trim(),
        spending,
        ...(group ? {group} : {}),
        ...(hobby ? {hobby} : {}),
      })),
    );
  },

  /** { store, into }: merges a store (its key) into another (its name). A null `into` separates it. */
  async merges({store: storeKey, into}) {
    if (!isStoreKey(storeKey)) throw new HttpError(400, 'Expected a store');
    if (into === null) return redis().hdel(MERGES, storeKey);
    if (typeof into !== 'string' || !into.trim() || into.length > 200) {
      throw new HttpError(400, 'Expected the store to merge into');
    }
    return redis().hset(MERGES, {[storeKey]: into.trim()});
  },

  /** { categories: { <transaction id>: <category> | null } }: categories picked for single payments. */
  async 'payment-categories'({categories}) {
    return savePerPayment(
      PAYMENT_CATEGORIES,
      categories,
      item => item === null || isCategoryKey(item),
      item => item === null,
      'Expected categories by payment',
    );
  },

  /** { paybacks: { <transaction id>: <payment id> | null } }: money in linked to the payment it pays back. */
  async paybacks({paybacks}) {
    return savePerPayment(
      PAYBACKS,
      paybacks,
      item => item === null || (typeof item === 'string' && item.length > 0 && item.length <= 200),
      item => item === null,
      'Expected payments by payment',
    );
  },

  /** { labels: { <transaction id>: [labels] } }: each payment's full list of labels; an empty one takes them off. */
  async labels({labels}) {
    return savePerPayment(
      LABELS,
      labels,
      isLabelList,
      item => (item as string[]).length === 0,
      'Expected labels by payment',
    );
  },

  /**
   * { account, name?, values: [{date, value}] }: a savings account's values typed by hand, all of them, and the name of
   * one added by hand. No values and no name takes it off.
   */
  async 'savings-values'({account, name, values}) {
    const valid =
      typeof account === 'string' &&
      /^[a-z0-9-]{2,60}$/.test(account) &&
      (name === undefined || (typeof name === 'string' && name.trim().length > 0 && name.length <= 60)) &&
      Array.isArray(values) &&
      values.length <= 500 &&
      values.every(
        item =>
          typeof item === 'object' &&
          item !== null &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
          Number.isFinite(item.value) &&
          Math.abs(item.value) < 1e9,
      );
    if (!valid) throw new HttpError(400, 'Expected a savings account and its values');
    const list = (values as {date: string; value: number}[]).map(({date, value}) => ({date, value}));
    if (list.length === 0 && name === undefined) return redis().hdel(SAVINGS_VALUES, account);
    return redis().hset(SAVINGS_VALUES, {
      [account]: name === undefined ? {values: list} : {name: name.trim(), values: list},
    });
  },

  /**
   * { account, statement }: an assurance vie's statements read from their PDFs (src/bpce.ts, on import), every
   * line and every value; null takes them off.
   */
  async 'savings-statements'({account, statement}) {
    if (
      typeof account !== 'string' ||
      !/^[a-z0-9-]{2,60}$/.test(account) ||
      !(statement === null || isStatement(statement)) ||
      JSON.stringify(statement).length > 500_000
    ) {
      throw new HttpError(400, 'Expected a savings account and its statements');
    }
    if (statement === null) return redis().hdel(SAVINGS_STATEMENTS, account);
    return redis().hset(SAVINGS_STATEMENTS, {[account]: statement});
  },

  /**
   * { trades: {<notice>: trade or null} }: shares bought and sold in the PEA, read from its trade notices
   * (src/trades.ts); null takes one off. It answers the prices of the shares held, looked up for a share just added.
   */
  async trades({trades}) {
    const entries = Object.entries((trades ?? {}) as Record<string, unknown>);
    if (
      typeof trades !== 'object' ||
      trades === null ||
      entries.length === 0 ||
      entries.length > 1000 ||
      !entries.every(
        ([key, trade]) =>
          key.length > 0 && key.length <= 100 && (trade === null || (isTrade(trade) && key.startsWith(trade.date))),
      )
    ) {
      throw new HttpError(400, 'Expected trades by notice');
    }
    const gone = entries.filter(([, trade]) => trade === null).map(([key]) => key);
    const kept = Object.fromEntries(entries.filter(([, trade]) => trade !== null));
    if (gone.length) await redis().hdel(TRADES, ...gone);
    if (Object.keys(kept).length === 0) return;
    await redis().hset(TRADES, kept);
    return {prices: await refreshPrices({due: false})};
  },

  /** {}: looks up the prices of the PEA's shares again, and answers them. */
  async prices() {
    return {prices: await refreshPrices({due: false})};
  },

  /**
   * { payslips: {"2026-11:akeneo": payslip or null} }: payslips' figures read from their PDFs (src/payslip.ts), the
   * figures only; null takes one off.
   */
  async payslips({payslips}) {
    const entries = Object.entries((payslips ?? {}) as Record<string, unknown>);
    if (
      typeof payslips !== 'object' ||
      payslips === null ||
      entries.length === 0 ||
      entries.length > 1000 ||
      !entries.every(
        ([key, payslip]) => /^\d{4}-\d{2}:[a-z0-9-]{1,60}$/.test(key) && (payslip === null || isPayslip(payslip)),
      )
    ) {
      throw new HttpError(400, 'Expected payslips by month and employer');
    }
    const gone = entries.filter(([, payslip]) => payslip === null).map(([key]) => key);
    const kept = Object.fromEntries(entries.filter(([, payslip]) => payslip !== null));
    await Promise.all([
      gone.length ? redis().hdel(PAYSLIPS, ...gone) : null,
      Object.keys(kept).length ? redis().hset(PAYSLIPS, kept) : null,
    ]);
  },

  /** { notices: {"2024": notice or null} }: tax notices' figures (src/taxNotice.ts); null takes one off. */
  async 'tax-notices'({notices}) {
    const entries = Object.entries((notices ?? {}) as Record<string, unknown>);
    if (
      typeof notices !== 'object' ||
      notices === null ||
      entries.length === 0 ||
      entries.length > 100 ||
      !entries.every(([year, notice]) => /^\d{4}$/.test(year) && (notice === null || isTaxNotice(notice, year)))
    ) {
      throw new HttpError(400, 'Expected tax notices by year');
    }
    const gone = entries.filter(([, notice]) => notice === null).map(([year]) => year);
    const kept = Object.fromEntries(entries.filter(([, notice]) => notice !== null));
    await Promise.all([
      gone.length ? redis().hdel(TAX_NOTICES, ...gone) : null,
      Object.keys(kept).length ? redis().hset(TAX_NOTICES, kept) : null,
    ]);
  },

  /** { file: "payslip:2026-12", skipped }: a file the owner does not have, never asked for again, or asked for after all. */
  async 'skipped-files'({file, skipped}) {
    const valid =
      typeof file === 'string' &&
      file.length <= 120 &&
      /^(payslip|tax-notice|assurance-vie|bank):./.test(file) &&
      typeof skipped === 'boolean';
    if (!valid) throw new HttpError(400, 'Expected a file and whether to skip it');
    return skipped ? redis().sadd(SKIPPED_FILES, file) : redis().srem(SKIPPED_FILES, file);
  },

  /** { grants: {"afk-2021": grant or null} }: shares an employer granted (see Grant); null takes one off. */
  async grants({grants}) {
    const entries = Object.entries((grants ?? {}) as Record<string, unknown>);
    if (
      typeof grants !== 'object' ||
      grants === null ||
      entries.length === 0 ||
      entries.length > 50 ||
      !entries.every(([key, grant]) => /^[a-z0-9-]{2,60}$/.test(key) && (grant === null || isGrant(grant)))
    ) {
      throw new HttpError(400, 'Expected grants by key');
    }
    const gone = entries.filter(([, grant]) => grant === null).map(([key]) => key);
    const kept = Object.fromEntries(entries.filter(([, grant]) => grant !== null));
    await Promise.all([
      gone.length ? redis().hdel(GRANTS, ...gone) : null,
      Object.keys(kept).length ? redis().hset(GRANTS, kept) : null,
    ]);
  },

  /** { taxRate: {rate, set} }: the income tax rate typed from impots.gouv.fr; null takes it off. */
  async 'tax-rate'({taxRate}) {
    if (taxRate === null) return redis().del(TAX_RATE);
    const {rate, set} = (taxRate ?? {}) as {rate?: unknown; set?: unknown};
    if (!isAmount(rate) || (rate as number) < 0 || (rate as number) > 100 || !isDay(set)) {
      throw new HttpError(400, 'Expected a rate between 0 and 100 and its day');
    }
    return redis().set(TAX_RATE, {rate, set});
  },

  /**
   * { label, trip: {from?, to?, place?} }: marks a label as a trip, with its days when set by hand and where it went;
   * a null trip unmarks it.
   */
  async trips({label, trip}) {
    const isDay = (value: unknown) =>
      value === undefined || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
    const isPlace = (value: unknown) => {
      if (value === undefined) return true;
      const place = value as {name?: unknown; lat?: unknown; lon?: unknown} | null;
      return (
        typeof place === 'object' &&
        place !== null &&
        typeof place.name === 'string' &&
        place.name.trim().length > 0 &&
        place.name.length <= 80 &&
        typeof place.lat === 'number' &&
        Math.abs(place.lat) <= 90 &&
        typeof place.lon === 'number' &&
        Math.abs(place.lon) <= 180
      );
    };
    const days = trip as {from?: unknown; to?: unknown; place?: unknown} | null;
    const valid =
      typeof label === 'string' &&
      label.trim().length > 0 &&
      label.length <= 40 &&
      (days === null || (typeof days === 'object' && isDay(days.from) && isDay(days.to) && isPlace(days.place)));
    if (!valid) throw new HttpError(400, 'Expected a label, its trip days and its place');
    if (days === null) return redis().hdel(TRIPS, label);
    const {from, to, place} = days as {from?: string; to?: string; place?: {name: string; lat: number; lon: number}};
    return redis().hset(TRIPS, {
      [label]: {
        ...(from ? {from} : {}),
        ...(to ? {to} : {}),
        ...(place ? {place: {name: place.name.trim(), lat: place.lat, lon: place.lon}} : {}),
      },
    });
  },

  /** { category, amount }: a category's monthly budget; null takes it off. */
  async budgets({category, amount}) {
    const valid =
      typeof category === 'string' &&
      category.length > 0 &&
      category.length <= 60 &&
      (amount === null || (typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount < 1e9));
    if (!valid) throw new HttpError(400, 'Expected a category and its monthly budget');
    if (amount === null) return redis().hdel(BUDGETS, category);
    return redis().hset(BUDGETS, {[category]: amount});
  },

  /** { month, amount }: how much to put in savings each month from that month on (0: none); null takes it off. */
  async 'savings-goal'({month, amount}) {
    const valid =
      typeof month === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
      (amount === null || (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && amount < 1e9));
    if (!valid) throw new HttpError(400, 'Expected a month and its monthly savings goal');
    if (amount === null) return redis().hdel(SAVINGS_GOALS, month);
    return redis().hset(SAVINGS_GOALS, {[month]: amount});
  },

  /** { order }: the savings accounts' keys in the order Money lists them. */
  async 'savings-order'({order}) {
    const valid =
      Array.isArray(order) &&
      order.length <= 200 &&
      order.every(key => typeof key === 'string' && key.length > 0 && key.length <= 120);
    if (!valid) throw new HttpError(400, 'Expected the savings accounts in order');
    return redis().set(SAVINGS_ORDER, order);
  },

  /** { days }: the Colisée orders a payment matched, each with its first payment's day, for Colisée to link back. */
  async 'order-payments'({days}) {
    const entries = days && typeof days === 'object' && !Array.isArray(days) ? Object.entries(days) : null;
    const valid =
      entries !== null &&
      entries.length <= 20_000 &&
      entries.every(
        ([key, day]) =>
          key.length > 0 && key.length <= 200 && typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day),
      );
    if (!valid) throw new HttpError(400, 'Expected the matched orders and their days');
    return redis().set(ORDER_PAYMENTS, days);
  },

  /** { pairs }: pairs of stores marked "not the same", so the duplicates deck never shows them again. */
  async distinct({pairs}) {
    if (
      !Array.isArray(pairs) ||
      pairs.length === 0 ||
      pairs.length > 500 ||
      !pairs.every(pair => typeof pair === 'string' && pair.includes('|') && pair.length <= 400)
    ) {
      throw new HttpError(400, 'Expected pairs of stores');
    }
    const [first, ...rest] = pairs as string[];
    return redis().sadd(DISTINCT, first, ...rest);
  },
};

/**
 * PUT /api/sorting?part=<rules|earlier-rules|categories|merges|payment-categories|labels|trips|distinct|savings-values|
 * savings-statements|trades|prices|payslips|tax-notices|skipped-files|tax-rate|grants|budgets|savings-goal|savings-order|
 * order-payments>, with that part's body.
 */
export function PUT(request: Request) {
  return handle(async () => {
    requireOwner(request);
    const save = PARTS[new URL(request.url).searchParams.get('part') ?? ''];
    if (!save) throw new HttpError(404, 'No such part');
    const answer = await save(await readJson(request));
    return json({ok: true, ...(answer && typeof answer === 'object' ? answer : {})});
  });
}
