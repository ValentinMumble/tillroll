import type {SharePrices, Trade, Trades} from '../../src/types';
import {PRICES, redis, TRADES} from './store.js';

/*
 * The price of each share held, looked up once a day on Yahoo Finance: free and without a key, but not an official
 * service, so every failure keeps the prices already there. It is asked for a share by its ISIN, then for its prices
 * over a usual length of time: never when it was bought, how many or by whom.
 */

const SEARCH = 'https://query1.finance.yahoo.com/v1/finance/search';
const CHART = 'https://query1.finance.yahoo.com/v8/finance/chart';
/** Long enough for a slow answer, short enough for the page that waits. */
const TIMEOUT = 5000;
/** The daily run looks the prices up; the page only does when that run has missed a day. */
const CHECK_AFTER = 26 * 3_600_000;
const DAY = 86_400_000;

/** How far back the prices can be asked, shortest first. */
const RANGES: [string, number][] = [
  ['1mo', 28],
  ['6mo', 180],
  ['1y', 360],
  ['2y', 720],
  ['5y', 1800],
  ['10y', 3600],
];

/** The shortest range that goes back to a day. */
export function rangeFrom(from: string, now: number) {
  const days = (now - Date.parse(from)) / DAY;
  return RANGES.find(([, length]) => days <= length)?.[0] ?? 'max';
}

async function ask(url: string): Promise<unknown> {
  const answer = await fetch(url, {
    headers: {'User-Agent': 'Mozilla/5.0', Accept: 'application/json'},
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!answer.ok) throw new Error(`The price lookup answered ${answer.status}`);
  return answer.json();
}

interface Found {
  symbol: string;
  name: string | null;
}

/** How Yahoo ends the symbol of a share traded in Paris. */
const isParis = ({symbol}: Found) => symbol.endsWith('.PA');

/** What Yahoo finds for an ISIN or a name. */
async function search(words: string): Promise<Found[]> {
  const {quotes = []} = (await ask(`${SEARCH}?q=${encodeURIComponent(words)}&newsCount=0`)) as {
    quotes?: {symbol?: string; longname?: string; shortname?: string}[];
  };
  return quotes.flatMap(({symbol, longname, shortname}) =>
    symbol ? [{symbol, name: longname ?? shortname ?? null}] : [],
  );
}

/**
 * The places a share is traded under, Paris first: a PEA's orders go there. An ISIN can give another place only (Milan,
 * closed on other days): the share is then looked for in Paris under the very same name.
 */
async function findSymbols(isin: string): Promise<Found[]> {
  const found = await search(isin);
  const name = found.find(place => place.name)?.name;
  const named = name && !found.some(isParis) ? await search(name).catch(() => []) : [];
  const places = [...found, ...named.filter(place => isParis(place) && place.name === name)];
  return places.sort((first, second) => Number(isParis(second)) - Number(isParis(first)));
}

/** Where to read a share's prices: the place kept when it is Paris, else Paris if it is found now, then that place. */
async function placesFor(isin: string, {symbol, name}: SharePrices): Promise<Found[]> {
  if (!symbol) return findSymbols(isin);
  const kept = {symbol, name};
  if (isParis(kept)) return [kept];
  const found = await findSymbols(isin).catch(() => []);
  return [...found.filter(isParis), kept];
}

/** A day where the share is traded, from a time in seconds and the place's hours from UTC. */
const dayAt = (seconds: number, offset: number) => new Date((seconds + offset) * 1000).toISOString().slice(0, 10);

/** How far back the hourly prices fill the days the daily ones leave blank. */
const HOURLY_RANGE = '1mo';

/**
 * The price at the end of each day, in euros; none for a share quoted in another currency. Hourly (`1h`), the last
 * price of each day.
 */
async function readCloses(symbol: string, range: string, interval = '1d'): Promise<Record<string, number>> {
  const {chart} = (await ask(`${CHART}/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`)) as {
    chart?: {
      result?: {
        meta?: {currency?: string; gmtoffset?: number};
        timestamp?: number[];
        indicators?: {quote?: {close?: (number | null)[]}[]};
      }[];
    };
  };
  const result = chart?.result?.[0];
  if (result?.meta?.currency !== 'EUR') return {};
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const days = (result.timestamp ?? []).flatMap((seconds, index): [string, number][] => {
    const close = closes[index];
    // A day can come without a price: the one before it holds.
    return typeof close === 'number' && close > 0
      ? [[dayAt(seconds, result.meta?.gmtoffset ?? 0), Math.round(close * 10_000) / 10_000]]
      : [];
  });
  return Object.fromEntries(days);
}

/**
 * Whether prices are the share's: near what its trades paid on a day both have. A share of another name, or one split
 * since, is far off; with no day in common there is nothing to check.
 */
export function fitsTrades(closes: Record<string, number>, trades: Trade[]) {
  return trades.every(({date, price}) => closes[date] === undefined || Math.abs(closes[date] / price - 1) < 0.2);
}

/** A share's prices since its first trade, added to the ones kept. Never throws: it keeps what there is. */
export async function lookUpPrices(
  isin: string,
  trades: Trade[],
  kept: SharePrices | undefined,
  now = Date.now(),
): Promise<SharePrices> {
  const before: SharePrices = kept ?? {name: null, symbol: null, checkedAt: '', closes: {}};
  const checked = {...before, checkedAt: new Date(now).toISOString()};
  try {
    const bought = trades.map(trade => trade.date).sort()[0];
    const days = Object.keys(before.closes).sort();
    // From the last price kept, or from the first trade when the ones kept start after it (an older notice read later).
    const lastKept = days.at(-1);
    const from = lastKept && days[0] <= bought ? lastKept : bought;
    const range = rangeFrom(from, now);
    const places = await placesFor(isin, before);
    for (const place of places.slice(0, 4)) {
      const closes = await readCloses(place.symbol, range);
      if (Object.keys(closes).length === 0 || !fitsTrades(closes, trades)) continue;
      // Yahoo's daily prices miss some days its hourly ones have: those fill the blanks of the last weeks.
      const hourly = await readCloses(place.symbol, HOURLY_RANGE, '1h').catch(() => ({}));
      const since = Object.entries({...before.closes, ...hourly, ...closes}).filter(([day]) => day >= bought);
      since.sort(([first], [second]) => (first < second ? -1 : 1));
      return {...checked, ...place, closes: Object.fromEntries(since)};
    }
    console.error(`No price found for ${isin}`);
  } catch (error) {
    console.error(`The price of ${isin} could not be looked up`, error);
  }
  return checked;
}

/** Looks up the price of every share traded, and answers them all. `due`: only the ones a daily run has missed. */
export async function refreshPrices({due}: {due: boolean}) {
  const store = redis();
  const [trades, prices] = await Promise.all([
    store.hgetall<Trades>(TRADES),
    store.hgetall<Record<string, SharePrices>>(PRICES),
  ]);
  const byIsin = new Map<string, Trade[]>();
  for (const trade of Object.values(trades ?? {})) byIsin.set(trade.isin, [...(byIsin.get(trade.isin) ?? []), trade]);
  const asked = [...byIsin].filter(([isin]) => {
    const checkedAt = prices?.[isin]?.checkedAt;
    return !due || !checkedAt || Date.now() - Date.parse(checkedAt) > CHECK_AFTER;
  });
  if (asked.length === 0) return prices ?? {};
  const found = Object.fromEntries(
    await Promise.all(
      asked.map(async ([isin, list]) => [isin, await lookUpPrices(isin, list, prices?.[isin])] as const),
    ),
  );
  await store.hset(PRICES, found);
  return {...prices, ...found};
}
