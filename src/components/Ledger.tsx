import type {ReactNode} from 'react';

/** The colour of a line's part of a chart, as a dot before its label. */
export type LedgerSwatch = 'kept' | 'short' | 'saved' | 'tax' | 'contributions';

/**
 * A line of a money list, like a receipt's: its label, its amount on the right, lined up with the others; a dot in the
 * colour of its part of a chart when it has one; a total in bold with a rule above, the figure it is for larger; a
 * note in small grey type under it.
 */
export function LedgerRow({
  label,
  value,
  total = false,
  big = false,
  swatch,
  note,
}: {
  label: ReactNode;
  value: ReactNode;
  total?: boolean;
  big?: boolean;
  swatch?: LedgerSwatch;
  note?: ReactNode;
}) {
  return (
    <span className={`ledger-row${total ? ' is-total' : ''}${big ? ' is-big' : ''}`}>
      <span className={`ledger-dot${swatch ? ` is-${swatch}` : ''}`} aria-hidden="true" />
      <span>{label}</span>
      <span className="ledger-value">{value}</span>
      {note && <span className="ledger-note">{note}</span>}
    </span>
  );
}
