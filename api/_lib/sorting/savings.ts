import type {SavingsStatement, Trade} from '../../../src/types';
import {HttpError} from '../http.js';
import {refreshPrices} from '../prices.js';
import {redis, SAVINGS_GOALS, SAVINGS_ORDER, SAVINGS_STATEMENTS, SAVINGS_VALUES, TRADES} from '../store.js';
import {isAmount, isDay, isText} from './checks.js';
import {saveEntries, type Saves} from './entries.js';

/* The savings accounts' values, statements, shares, goal and order. */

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

export const savingsSaves: Saves = {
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
    const kept = await saveEntries(TRADES, trades, {
      named: name => name.length > 0 && name.length <= 100,
      valid: (trade, name) => isTrade(trade) && name.startsWith(trade.date),
      atMost: 1000,
      error: 'Expected trades by notice',
    });
    return kept > 0 ? {prices: await refreshPrices({due: false})} : undefined;
  },

  /** {}: looks up the prices of the PEA's shares again, and answers them. */
  async prices() {
    return {prices: await refreshPrices({due: false})};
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
};
