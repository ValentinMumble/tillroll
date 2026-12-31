import {afterEach, describe, expect, it, vi} from 'vitest';
import type {SharePrices, Trade} from '../../src/types';
import {fitsTrades, lookUpPrices, rangeFrom} from './prices.js';

const ISIN = 'FR0000000001';
const trade: Trade = {
  side: 'buy',
  date: '2026-03-05',
  isin: ISIN,
  name: 'EXAMPLE WORLD ETF',
  quantity: 20,
  price: 10,
  fees: 0,
  net: 200,
};
const NOW = Date.parse('2026-03-10T05:00:00Z');
/** 9:00 in Paris, in winter. */
const at = (day: string) => Date.parse(`${day}T08:00:00Z`) / 1000;

const chart = (closes: Record<string, number | null>, currency = 'EUR') => ({
  chart: {
    result: [
      {
        meta: {currency, gmtoffset: 3600},
        timestamp: Object.keys(closes).map(at),
        indicators: {quote: [{close: Object.values(closes)}]},
      },
    ],
  },
});

/** Yahoo Finance, answering each address with the first entry its text holds. */
function stubLookup(answers: Record<string, unknown>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    const key = Object.keys(answers).find(part => url.includes(part));
    return key ? Response.json(answers[key]) : new Response('', {status: 404});
  });
  return asked;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the prices of a share', () => {
  const search = {
    quotes: [
      {symbol: `${ISIN}.SG`, exchange: 'STU', shortname: 'Example'},
      {symbol: 'EXW.PA', exchange: 'PAR', longname: 'Example World ETF'},
    ],
  };

  it('come from Paris first, from the first trade on, without the days that have none', async () => {
    const asked = stubLookup({
      search,
      'EXW.PA': chart({'2026-03-04': 9.9, '2026-03-05': 10.1234567, '2026-03-06': null, '2026-03-09': 10.5}),
    });
    const prices = await lookUpPrices(ISIN, [trade], undefined, NOW);
    expect(prices).toEqual({
      name: 'Example World ETF',
      symbol: 'EXW.PA',
      checkedAt: '2026-03-10T05:00:00.000Z',
      closes: {'2026-03-05': 10.1235, '2026-03-09': 10.5},
    });
    // Nothing of the trade is in what is asked.
    expect(asked.join(' ')).not.toMatch(/2026-03|200/);
  });

  it('skip a place in another currency, or one whose price is of another share', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubLookup({
      search,
      'EXW.PA': chart({'2026-03-05': 10}, 'USD'),
      [`${ISIN}.SG`]: chart({'2026-03-05': 55}),
    });
    expect(await lookUpPrices(ISIN, [trade], undefined, NOW)).toMatchObject({symbol: null, closes: {}});
  });

  it('keep the ones already there when the lookup fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubLookup({});
    const kept: SharePrices = {name: 'Example', symbol: 'EXW.PA', checkedAt: '', closes: {'2026-03-05': 10}};
    expect(await lookUpPrices(ISIN, [trade], kept, NOW)).toEqual({...kept, checkedAt: '2026-03-10T05:00:00.000Z'});
  });

  it('add the new days to the ones kept, with no search again', async () => {
    const asked = stubLookup({'EXW.PA': chart({'2026-03-09': 10.5})});
    const kept: SharePrices = {name: 'Example', symbol: 'EXW.PA', checkedAt: '', closes: {'2026-03-05': 10}};
    const {closes} = await lookUpPrices(ISIN, [trade], kept, NOW);
    expect(closes).toEqual({'2026-03-05': 10, '2026-03-09': 10.5});
    expect(asked.filter(url => url.includes('search'))).toHaveLength(0);
  });

  describe('of a share its ISIN only finds in Milan', () => {
    const name = 'Example World ETF';
    const answers = {
      [`q=${ISIN}`]: {quotes: [{symbol: 'EXW.MI', longname: name}]},
      'q=Example': {
        quotes: [
          {symbol: 'OTH.PA', longname: 'Example World ETF Dist'},
          {symbol: 'EXW.PA', longname: name},
        ],
      },
      'EXW.MI': chart({'2026-03-05': 10.1}),
      'EXW.PA': chart({'2026-03-05': 10, '2026-03-09': 10.5}),
    };
    const kept: SharePrices = {name, symbol: 'EXW.MI', checkedAt: '', closes: {'2026-03-05': 10.1}};

    it('come from Paris, found by the very same name', async () => {
      stubLookup(answers);
      expect(await lookUpPrices(ISIN, [trade], undefined, NOW)).toMatchObject({
        symbol: 'EXW.PA',
        closes: {'2026-03-05': 10, '2026-03-09': 10.5},
      });
    });

    it('move to Paris when Milan was kept', async () => {
      stubLookup(answers);
      expect(await lookUpPrices(ISIN, [trade], kept, NOW)).toMatchObject({
        symbol: 'EXW.PA',
        closes: {'2026-03-05': 10, '2026-03-09': 10.5},
      });
    });

    it('stay in Milan when Paris has none, or the search fails', async () => {
      const onlyMilan = {'EXW.MI': chart({'2026-03-09': 10.6})};
      const milan = {symbol: 'EXW.MI', closes: {'2026-03-05': 10.1, '2026-03-09': 10.6}};
      stubLookup({...onlyMilan, [`q=${ISIN}`]: answers[`q=${ISIN}`], 'q=Example': {quotes: []}});
      expect(await lookUpPrices(ISIN, [trade], kept, NOW)).toMatchObject(milan);
      stubLookup(onlyMilan);
      expect(await lookUpPrices(ISIN, [trade], kept, NOW)).toMatchObject(milan);
    });
  });

  it("fill a day the daily prices leave blank with that day's last hourly price", async () => {
    const hourly = chart({'2026-03-06': 10.2, '2026-03-09': 10.4});
    hourly.chart.result[0].timestamp = [at('2026-03-06'), at('2026-03-06') + 3600, at('2026-03-09')];
    hourly.chart.result[0].indicators.quote[0].close = [10.2, 10.3, 10.4];
    stubLookup({'interval=1h': hourly, 'EXW.PA': chart({'2026-03-06': null, '2026-03-09': 10.5})});
    const kept: SharePrices = {name: 'Example', symbol: 'EXW.PA', checkedAt: '', closes: {'2026-03-05': 10}};
    const {closes} = await lookUpPrices(ISIN, [trade], kept, NOW);
    expect(closes).toEqual({'2026-03-05': 10, '2026-03-06': 10.3, '2026-03-09': 10.5});
  });

  it('keep the daily prices when the hourly ones fail', async () => {
    stubLookup({'interval=1d': chart({'2026-03-09': 10.5})});
    const kept: SharePrices = {name: 'Example', symbol: 'EXW.PA', checkedAt: '', closes: {'2026-03-05': 10}};
    const {closes} = await lookUpPrices(ISIN, [trade], kept, NOW);
    expect(closes).toEqual({'2026-03-05': 10, '2026-03-09': 10.5});
  });

  it('asked again the same day, replace the price of that day', async () => {
    stubLookup({'interval=1d': chart({'2026-03-10': 10.8}), 'interval=1h': chart({'2026-03-10': 10.8})});
    const closes = {'2026-03-05': 10, '2026-03-10': 10.6};
    const kept: SharePrices = {name: 'Example', symbol: 'EXW.PA', checkedAt: '', closes};
    expect((await lookUpPrices(ISIN, [trade], kept, NOW)).closes).toEqual({'2026-03-05': 10, '2026-03-10': 10.8});
  });

  it('are asked for over a usual length, never from a day', () => {
    expect(rangeFrom('2026-03-05', NOW)).toBe('1mo');
    expect(rangeFrom('2025-06-01', NOW)).toBe('1y');
    expect(rangeFrom('2010-01-01', NOW)).toBe('max');
  });

  it('fit a trade within a fifth of what it paid', () => {
    expect(fitsTrades({'2026-03-05': 11}, [trade])).toBe(true);
    expect(fitsTrades({'2026-03-05': 5}, [trade])).toBe(false);
    expect(fitsTrades({'2026-03-06': 5}, [trade])).toBe(true);
  });
});
