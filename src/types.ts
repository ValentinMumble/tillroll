/** What a money movement is, as far as the bank or the statement tells. */
export type Kind = 'card' | 'refund' | 'transfer' | 'topup' | 'exchange' | 'atm' | 'fee' | 'income';

/** One money movement, from the bank sync, a statement file or the sample data. */
export interface Transaction {
  id: string;
  /** The day of the payment, YYYY-MM-DD. */
  date: string;
  /**
   * The time of the payment, HH:MM, when the source gives it: statements do. The bank sync only gives the day, but a
   * Revolut payment's id holds its time (see revolutMoment).
   */
  time?: string;
  /** When the bank sync first saw it (an ISO date and time), to order a day's payments when there is no time. */
  seenAt?: string;
  /** Negative when money goes out. */
  amount: number;
  currency: string;
  /** The bank's text: the store for a card payment, the payee for a transfer. */
  description: string;
  kind: Kind;
  /** Merchant category code (ISO 18245), from the bank sync only. */
  mcc: string | null;
  pending: boolean;
  source: 'bank' | 'statement' | 'sample';
  /** The bank a payment comes from (Revolut, Crédit Coopératif...); older rows have none: Revolut. */
  bank?: string;
  /** The bank's own category, from most general to most precise ("Logement - maison > Internet et telephonie"). */
  bankCategory?: string;
  /** The day the bank books it, when later than the payment (a deferred debit card): statements meet the sync there. */
  bookedOn?: string;
  /** What the bank sync says of a transfer beyond its text, when it does: the label its sender wrote. */
  transferLabel?: string;
  /** And the last 4 characters of the account on the other side, never the whole number. */
  otherAccount?: string;
}

/** A built-in category's key, or "custom-..." for one added by hand. */
export type CategoryKey = string;

/** A monthly budget per category, by category key. */
export type Budgets = Record<CategoryKey, number>;
/** How much to put in savings each month, by the first month it holds for ("2026-11"); 0: no goal from then on. */
export type SavingsGoals = Record<string, number>;

/** A bank account's balance, as the bank gave it at the last sync. */
export interface Balance {
  bank: string;
  /** The account's name at the bank. */
  name: string;
  currency: string;
  amount: number;
  /** The day the bank gives it for. */
  date: string;
  /** Every balance the bank sent, by type (CLBD booked, XPCD expected, ITAV available...), from syncs since Nov 2026. */
  byType?: Record<string, number>;
  /** The card payments not debited yet, already taken off the amount (see withCardToDebit): the page works it out. */
  toDebit?: number;
}

export type BuiltInCategory =
  | 'groceries'
  | 'eating-out'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'travel'
  | 'health'
  | 'home'
  | 'cash'
  | 'other'
  | 'transfers'
  | 'own'
  | 'savings'
  | 'income'
  | 'ignored';

/** The category picked by hand for a store or payee, by store key (see src/stores.ts). */
export type Rules = Record<string, CategoryKey>;

/**
 * The categories a store had before its category was changed from one payment on ("From here on"), by store key: oldest
 * first, each for the payments made before its day. A null category is Tillroll's own guess.
 */
export type EarlierRules = Record<string, {until: string; category: CategoryKey | null}[]>;

/** A category picked for one payment only (an Amazon gift among household shopping), by transaction id. */
export type PaymentCategories = Record<string, CategoryKey>;

/** Labels put on payments by hand (a trip, a gift, a shared bill), by transaction id. */
export type Labels = Record<string, string[]>;

/** A label that names a trip: its first and last days when set by hand (else its payments' first and last days). */
export interface Trip {
  from?: string;
  to?: string;
  /** Where it went, for the trips map: a place's name and where it is. */
  place?: TripPlace;
}

export interface TripPlace {
  name: string;
  lat: number;
  lon: number;
}

/** The labels marked as trips, by label as written (matched without minding capitals). */
export type Trips = Record<string, Trip>;

/** Money in linked by hand to the payment it pays back (a friend's share of a flat), by id: the payment's id. */
export type Paybacks = Record<string, string>;

/** A savings account's value on a day, typed by hand (an assurance vie's statement, a livret's balance). */
export interface SavingsValue {
  date: string;
  value: number;
}

/** A savings account's values typed by hand, and the name of an account added by hand (one no payment shows). */
export interface SavingsRecord {
  name?: string;
  values: SavingsValue[];
}

/** By account key (see src/savings.ts): the found accounts' values, and the accounts added by hand. */
export type SavingsValues = Record<string, SavingsRecord>;

/** What a line of an assurance vie statement is: money paid in or taken out, a fee, interest, a switch between funds. */
export type StatementKind =
  | 'payment'
  | 'entry-fee'
  | 'management-fee'
  | 'interest'
  | 'extra-interest'
  | 'social-charges'
  | 'distribution'
  | 'switch'
  | 'withdrawal';

/** One line of a statement, as the insurer lists it, with how it was split between the funds. */
export interface StatementMovement {
  kind: StatementKind;
  /** The insurer's words ("Versement programmé du 05/09/2022"). */
  label: string;
  date: string;
  amount: number;
  details: {side: 'in' | 'out'; amount: number; isin?: string | null; fund?: string; unitValue?: number}[];
}

/** The account's value at a statement's end, fund by fund. */
export interface StatementValue {
  date: string;
  value: number;
  funds: {name: string; isin: string | null; quantity: number | null; amount: number}[];
}

/** An assurance vie's yearly statements, read from their PDFs (src/bpce.ts): every line, every value. */
export interface SavingsStatement {
  contract: string;
  movements: StatementMovement[];
  values: StatementValue[];
}

/** By account key, like SavingsValues. */
export type SavingsStatements = Record<string, SavingsStatement>;

/** Shares bought or sold in the PEA, read from its bank's trade notice (src/trades.ts): never the account's number. */
export interface Trade {
  side: 'buy' | 'sell';
  date: string;
  isin: string;
  /** The bank's short name for it ("EX.PEA WORLD UC.ETF ACC"). */
  name: string;
  quantity: number;
  /** What one share cost, in euros. */
  price: number;
  /** The commission and the tax on financial transactions. */
  fees: number;
  /** What left the account's cash (a buy) or came back to it (a sale), fees in. */
  net: number;
}

/** By the notice's day, time, ISIN and reference, so a notice imported twice counts once. */
export type Trades = Record<string, Trade>;

/** How much the owner's hobbies are used, by month ("2026-07"), as the server adds it up once a day (api/_lib/uses.ts). */
export interface Uses {
  checkedAt: string;
  /** The km ridden, from Statva. */
  km: Record<string, number>;
  /** The flights, from Flightdown. */
  flights: Record<string, number>;
}

/** A share's price day by day, as the server looks it up once a day (api/_lib/prices.ts). */
export interface SharePrices {
  /** Its full name, when the lookup found it. */
  name: string | null;
  symbol: string | null;
  checkedAt: string;
  /** The price at the end of each day, in euros; the last one may be from during its day. */
  closes: Record<string, number>;
}

/** By ISIN. */
export type Prices = Record<string, SharePrices>;

/**
 * A payslip's figures, read from its PDF (src/payslip.ts): never the holder's details (social security number,
 * address).
 */
export interface Payslip {
  /** The month it pays, as "2026-11". */
  month: string;
  employer: string;
  /** The job it names ("Senior Software Engineer"). */
  job: string | null;
  /** The day it was paid, when it says. */
  paidOn: string | null;
  /** Gross pay (brut). */
  gross: number;
  /** The salary the contract sets for a full month (salaire de base), before absences and extras. */
  base: number | null;
  /**
   * What came on top of the base: bonuses, on-call, overtime, holiday bonus ("Prime Astreinte", 500); a tax-free one
   * (prime de partage de la valeur) is not in the gross.
   */
  extras: {label: string; amount: number}[];
  /** What comes off the gross for social security, pensions, unemployment, CSG and CRDS (cotisations salariales). */
  contributions: number;
  /** What the employer pays on top of the gross (cotisations patronales). */
  employerContributions: number;
  /** The pay income tax counts (net imposable). */
  taxable: number;
  /** Net before income tax (net à payer avant impôt). */
  netBeforeTax: number;
  /** Income tax withheld (prélèvement à la source, since 2019) and its rate in percent. */
  tax: number;
  taxRate: number | null;
  /** What was paid into the account (net à payer). */
  net: number;
}

/** The income tax rate the tax office sets now, typed from impots.gouv.fr, and the day it was typed. */
export interface TaxRate {
  rate: number;
  set: string;
}

/**
 * A tax notice's figures (avis d'impôt, src/taxNotice.ts), for the year of the income it taxes: a couple's are the
 * household's (`joint`).
 */
export interface TaxNotice {
  /** The income's year: the 2025 notice taxes 2024's. */
  year: string;
  shares: number | null;
  joint: boolean;
  /** The first declarant's salaries and the like, before the 10% deduction. */
  salaries: number | null;
  /** The household's taxable income (revenu imposable). */
  taxable: number | null;
  /** The year's income tax (impôt sur le revenu net). */
  tax: number;
  /** What pay had taken for it (since 2019). */
  withheld: number;
  /** What was left to pay (above 0) or given back (below). */
  balance: number;
}

/** The tax notices, by the year of the income they tax. */
export type TaxNotices = Record<string, TaxNotice>;

/**
 * Shares an employer granted (BSPCE, stock options), as their grant letter gives them: how many, the price to pay for
 * each, and when they can be bought: a share of them at the cliff, then a share at the end of each full three months
 * after it, until all of them.
 */
export interface Grant {
  employer: string;
  /** Its plan's name in the letter ("AFK 2021"). */
  plan: string;
  /** The kind of shares: BSPCE or stock options. */
  kind: string;
  /** The day of the grant (YYYY-MM-DD). */
  granted: string;
  count: number;
  /** What each costs to buy (the strike price), in euros. */
  price: number;
  /** The first day some can be bought. */
  cliff: string;
  /** The share that can be bought from the cliff, then the share added each full three months after it (0 to 1). */
  atCliff: number;
  quarterly: number;
  /** The day they lapse if not bought. */
  expires: string;
}

/** The grants, by a key of their own (their plan's name, tidied). */
export type Grants = Record<string, Grant>;

/** The payslips, by month and employer (see payslipKey). */
export type Payslips = Record<string, Payslip>;

/** Stores merged into another, by store key: the name of the store they are now part of. */
export type Merges = Record<string, string>;

/** A category as set by hand: a built-in one changed, or a new one. Only those are saved. */
export interface CategoryEdit {
  key: CategoryKey;
  label: string;
  icon: string;
  /** False for money that only moves or comes in: it is not counted as spending. */
  spending: boolean;
  /** The group it is in, when not its usual one (see GROUPS in src/categories.ts). Spending only. */
  group?: GroupKey;
  /** Saved before groups: ticked as a hobby, so in the Hobbies group unless a group is set. Read, never written. */
  hobby?: boolean;
}

/** A group of categories, for the zoomed-out view (see GROUPS in src/categories.ts). */
export type GroupKey = 'food' | 'home' | 'transport' | 'going-out' | 'hobbies' | 'personal' | 'other';

/** One of the owner's bank connections, as the page sees it. */
export interface Connection {
  /** "<bank>|<country>", as the server keeps it. */
  id: string;
  bank: string;
  validUntil: string;
  expired: boolean;
  accounts: {name: string; currency: string}[];
  syncedAt: string | null;
}

/**
 * An order from Colisée (the owner's other app, on the same data store: his shop and second-hand orders), with what a
 * payment needs to show it.
 */
export interface ShopOrder {
  /** Colisée's key, `<site>:<order id>`. */
  key: string;
  /** The shop's name, as a payment's store would say it: "amazon", "vinted", or a shop of its own; "person" off them. */
  shop: string;
  /**
   * The seller of a purchase at a shop that is a marketplace ("BRICK'S STORE" on BrickLink), who the bank often names
   * instead of the shop.
   */
  seller?: string;
  side: 'purchase' | 'sale';
  title: string;
  /** Its first item's photo, or empty when Colisée has none. */
  photo: string;
  /** The price in euro cents. */
  cents: number;
  /** Whether the price was in euros: one in another currency was turned into euros at the day's rate. */
  exact: boolean;
  /** The day it was ordered, `YYYY-MM-DD`. */
  date: string;
  /** Cancelled or sent back: its money should come back. */
  cancelled?: boolean;
  /** What the shop gave back of it (an item sent back), each on its day, in euro cents. */
  refunds?: {date: string; cents: number}[];
}
