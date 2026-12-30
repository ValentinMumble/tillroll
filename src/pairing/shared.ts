import type {Row} from '../rows';

/*
 * What the pairings of payments share.
 */

/** Money moved between one's own accounts at two banks leaves one and reaches the other this many days apart at most. */
export const TRANSFER_DAYS = 3;

export const cents = (amount: number) => Math.round(Math.abs(amount) * 100);

/**
 * Rows grouped by a key, each group in the rows' order. The pairings below look for a match among the rows that may
 * fit (the same amount, say) rather than all of them: tens of thousands of payments made the page slow to open.
 */
export function groupBy<Key>(rows: Row[], keyOf: (row: Row) => Key) {
  const groups = new Map<Key, Row[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}
