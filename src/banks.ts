/**
 * Banks known by their initial and colour; any other shows its first letter. `name` is the one shown when it is not
 * the one Enable Banking lists (and Tillroll stores, to reconnect the bank).
 */
export const BANKS: Record<string, {letter: string; tone: string; name?: string}> = {
  Revolut: {letter: 'R', tone: 'revolut'},
  'Crédit Coopératif': {letter: 'C', tone: 'credit-cooperatif'},
  PayPal: {letter: 'P', tone: 'paypal'},
  'La Nef': {letter: 'N', tone: 'la-nef'},
  'Boursorama Banque': {letter: 'B', tone: 'boursorama', name: 'BoursoBank'},
};

/**
 * BoursoBank's text for a transfer sent with no words of one's own. It never says where the money went: taken as a
 * payment to the PEA there, unless the same amount came in at one's other bank (see nameOwnMoves in src/rows.ts).
 */
export const PEA_PAYMENT = /^vir(ement)? virement depuis boursobank$/i;

/** The banks with a letter of their own. */
export const BANK_NAMES = Object.keys(BANKS);

/** A bank's name as the page shows it: BoursoBank for Enable Banking's Boursorama Banque. */
export const bankName = (bank: string) => BANKS[bank]?.name ?? bank;

/** A bank's letter, as its badge shows it. */
export const bankLetter = (bank: string) => BANKS[bank]?.letter ?? bank.charAt(0).toUpperCase();
