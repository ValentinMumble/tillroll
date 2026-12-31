import type {ReactNode} from 'react';

/** The colour of a line's part of a chart, as a dot before its label. */
export type LedgerSwatch = 'kept' | 'tax' | 'contributions';

/**
 * A line of a money list, like a receipt's: its label, its amount on the right, lined up with the others; a dot in the
 * colour of its part of a chart when it has one; a total in bold with a rule above, the figure it is for larger; a
 * note in small grey type under it. What is left or missing in the end (balance) colours its amount: green above zero,
 * orange under it.
 */
export function LedgerRow({
  label,
  value,
  total = false,
  big = false,
  balance = 0,
  swatch,
  colour,
  note,
}: {
  label: ReactNode;
  value: ReactNode;
  total?: boolean;
  big?: boolean;
  balance?: number;
  swatch?: LedgerSwatch;
  /** Its dot's colour, a CSS value, when it is not one of the swatches. */
  colour?: string;
  note?: ReactNode;
}) {
  const side = balance >= 0.5 ? ' is-left' : balance <= -0.5 ? ' is-missing' : '';
  return (
    <span className={`ledger-row${total ? ' is-total' : ''}${big ? ' is-big' : ''}`}>
      <span
        className={`ledger-dot${swatch ? ` is-${swatch}` : ''}`}
        style={colour ? {background: colour} : undefined}
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className={`ledger-value${side}`}>{value}</span>
      {note && <span className="ledger-note">{note}</span>}
    </span>
  );
}
