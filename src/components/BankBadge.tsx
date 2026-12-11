import {BANKS, bankLetter, bankName} from '../banks';

/** The bank a payment comes from, as a coloured letter before its name (the name on hover). No bank is Revolut. */
export function BankBadge({bank = 'Revolut'}: {bank?: string}) {
  const known = BANKS[bank];
  return (
    <span
      className={`bank-badge${known ? ` is-${known.tone}` : ''}`}
      role="img"
      aria-label={bankName(bank)}
      title={bankName(bank)}
    >
      {bankLetter(bank)}
    </span>
  );
}
