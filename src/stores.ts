import {PEA_PAYMENT} from './banks';
import {plain} from './text';
import type {Merges} from './types';

/**
 * A store name from the bank's text: "SUMUP *CAFE DU COIN 75011" and "Cafe du coin" become one store. The key,
 * lowercase without accents, groups the payments and holds the category picked by hand.
 */

/** Brands whose bank text varies a lot: the first match names the store. */
const BRANDS: [RegExp, string][] = [
  [PEA_PAYMENT, 'PEA'],
  [/uber\s*\*?\s*eats/i, 'Uber Eats'],
  [/\buber\b/i, 'Uber'],
  // "Amz*efiredog": a Marketplace seller, in a Revolut statement's refunds.
  [/amzn|amazon|\bamz\s*\*/i, 'Amazon'],
  [/apple\.com|itunes|apple services/i, 'Apple'],
  [/google\s*\*|google play|google one/i, 'Google'],
  [/netflix/i, 'Netflix'],
  [/spotify/i, 'Spotify'],
  [/deliveroo/i, 'Deliveroo'],
  [/airbnb/i, 'Airbnb'],
  [/booking\.com/i, 'Booking.com'],
  [/sncf/i, 'SNCF'],
  [/ryanair/i, 'Ryanair'],
  [/easyjet/i, 'easyJet'],
  [/mcdo(nald)?/i, "McDonald's"],
  [/strava/i, 'Strava'],
  [/eurail|interrail/i, 'Eurail'],
  [/vinted/i, 'Vinted'],
];

/**
 * Payment apps that put their name before the store's: "SUMUP *CAFE DU COIN", "SUM*ADDU MAMMA" (cut by the bank),
 * "SUNDAY*LA FELICITA" (restaurant bills), "TRIBEE*", "LSP*LE BATEAU-LAVOIR" (Lightspeed), HiPay's "HPY*FNAC PHOTO",
 * MangoPay's "MGP*VINTED", PayPlug's "PPG*", Mollie's "MOL*", Lemonway's "LW*", Nayax's "NYA*" and "NYX*", CM.com's
 * "CM *" and Lemon Squeezy's "LEMSQZY*". Some also come with a space instead of the star ("HPY ZOOMALIA.COM").
 */
const PROCESSOR =
  /^((sumup|sum|sq|zettle|izettle|paypal|pp|sp|stripe|lydia|zen|mollie|mol|sunday|tribee|payplug|ppg|lyf|lsp|hpy|mgp|lw|nya|nyx|sta|uzr|wp|cm|lemsqzy)\s*[*_]+|(sp|hpy|mgp|ppg|sta|lw|lemsqzy)\s+(?=\S))\s*/i;

/**
 * A French bank's card payment around the store's name: "CB CAFE POP FACT 270826 378902******7" (the day it was
 * paid, then the card). The card's own statement says "CAFE POP": both make one store. Boursorama writes the day first
 * and the card last, with the amount in a foreign currency before it: "CARTE 05/12/26 CAFE POP CB*1234", "AVOIR ..."
 * for a refund, "RETRAIT DAB ..." for cash, "CARTE 05/12/26 ETSY 25,00USD 1 EURO = 1,0918 CB*1234". Its sync may
 * write them in small letters ("Carte 05/12/26 ..."). While it is pending, a payment has its town and country after the
 * name instead: "CAFE POP\NANTES\ FR".
 */
const CARD_PREFIX = /^CB\s+(?=\S)/;
const DATED_CARD_PREFIX = /^(carte|avoir|retrait dab) \d{2}\/\d{2}\/\d{2,4}\s+(?=\S)/i;
const PLACE = /\\.*$/;
const CARD_SUFFIX = /\s+(FACT\b.*|\d+,\d{2} ?[A-Z]{3}\b.*|CB\*\S*)$/i;
const TRANSFER_WORDS = /^(to|from|payment from|refund from|transfer (to|from)|virement (à|a|de|vers)|paiement à)\s+/i;

/** Short all-caps names that are acronyms, not words: they stay as they are. */
const ACRONYMS = new Set(['EDF', 'GDF', 'RATP', 'SNCF', 'UGC', 'ATM', 'TAN', 'TCL', 'MK2', 'G20', 'H&M', 'IKEA']);

function titleCase(text: string) {
  return text.replace(/[\p{L}\d&]+/gu, word => {
    // A known acronym (EDF, RATP) or a short word with no vowel (SFR, KFC): keep the capitals.
    if (ACRONYMS.has(word) || (word.length <= 4 && !/[AEIOUY]/.test(word))) return word;
    return word.charAt(0) + word.slice(1).toLowerCase();
  });
}

export function storeName(description: string) {
  const text = description.replace(/\s+/g, ' ').trim();
  for (const [pattern, name] of BRANDS) if (pattern.test(text)) return name;
  const name = text
    .replace(PLACE, '')
    .replace(CARD_PREFIX, '')
    .replace(DATED_CARD_PREFIX, '')
    .replace(CARD_SUFFIX, '')
    .replace(PROCESSOR, '')
    .replace(TRANSFER_WORDS, '')
    // Order numbers, terminal ids and postcodes after the name.
    .replace(/\*.*$/, '')
    .replace(/\s+[#\d][\d\s#/.-]{3,}$/, '')
    .replace(/\.(com|fr|de|es|it|nl|se|eu|co\.uk|co)$/i, '')
    .trim();
  const kept = name || text;
  const cased = kept === kept.toUpperCase() && /\p{Lu}/u.test(kept) ? titleCase(kept) : kept;
  // "le Narcisse" after "SumUp *": a name starts with a capital.
  return cased.charAt(0).toUpperCase() + cased.slice(1);
}

export function storeKey(name: string) {
  return plain(name);
}

/**
 * Merges stores into one by its name (`into`). The store of that name may itself be merged back into one of them
 * (Dr Martens Tour into Dr. Martens, then Dr. Martens into Dr Martens Tour): that would loop, so it becomes the store
 * they end in again. Returns the merges and the store keys that are no longer merged.
 */
export function mergedInto(merges: Merges, storeKeys: string[], into: string) {
  const next = {...merges};
  const targetKey = storeKey(into);
  const freed: string[] = [];
  let key = targetKey;
  for (let step = 0; step < 10 && next[key]; step += 1) {
    const after = storeKey(next[key]);
    if (after === key) break;
    if (storeKeys.includes(after)) {
      delete next[targetKey];
      freed.push(targetKey);
      break;
    }
    key = after;
  }
  for (const storeKey of storeKeys) next[storeKey] = into;
  return {merges: next, freed};
}
