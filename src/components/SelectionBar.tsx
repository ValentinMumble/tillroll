import {money} from '../format';
import {suggestLabels, tidyLabel, withLabel} from '../labels';
import type {Row} from '../rows';
import type {Labels} from '../types';
import {LabelSuggestions} from './LabelSuggestions';

interface Props {
  /** The payments ticked, one at least. */
  selection: Row[];
  currency: string;
  /** The label typed for them, kept while they are unticked and others ticked. */
  label: string;
  onLabel: (label: string) => void;
  labelNames: string[];
  onLabels: (changes: Labels) => void;
  /** Opens the category sheet on them. */
  onSheet: () => void;
  /** Leaves them out of every total, or counts them again. */
  onIgnore: (ignored: boolean) => void;
  onPayback: (credit: Row, paymentId: string) => void;
  onUntick: () => void;
}

/** The bar over the list while payments are ticked: one category, one label, ignored or not, for all of them. */
export function SelectionBar({
  selection,
  currency,
  label,
  onLabel,
  labelNames,
  onLabels,
  onSheet,
  onIgnore,
  onPayback,
  onUntick,
}: Props) {
  const allIgnored = selection.every(row => row.category === 'ignored');
  // One money in and one payment with something left to pay back ticked: the money in can pay it back in one tap (as
  // the money in's sheet links it, see PaybackPicker).
  const credit = selection.length === 2 ? selection.find(row => row.amount > 0) : undefined;
  const repaid =
    credit && !credit.refundOf?.byHand
      ? selection.find(row => row.amount < 0 && row.counts && -row.amount - row.refunded >= 0.005)
      : undefined;

  function addLabel(name: string) {
    if (!name) return;
    onLabels(Object.fromEntries(selection.map(row => [row.id, withLabel(row.labels, name)])));
    onLabel('');
  }

  return (
    <div className="selection-bar" role="region" aria-label="Ticked payments">
      <strong>{selection.length} ticked</strong>
      <span className="muted">
        {money(
          selection.reduce((sum, row) => sum + row.spend, 0),
          currency,
          true,
        )}
      </span>
      {credit && repaid && (
        <button
          type="button"
          className="button"
          title={`${credit.store}, ${money(credit.amount, credit.currency, true)}, pays back ${repaid.store}`}
          onClick={() => onPayback(credit, repaid.id)}
        >
          Link as payback
        </button>
      )}
      <button type="button" className="button" onClick={onSheet}>
        Set category
      </button>
      <button
        type="button"
        className="button is-quiet"
        title={allIgnored ? 'Back to their usual category' : 'Leave them out of every total'}
        onClick={() => onIgnore(!allIgnored)}
      >
        {allIgnored ? 'Count again' : 'Ignore'}
      </button>
      <form
        className="selection-label"
        onSubmit={event => {
          event.preventDefault();
          addLabel(tidyLabel(label));
        }}
      >
        <input
          className="text-input"
          aria-label="Label for the ticked payments"
          placeholder="Label them"
          value={label}
          maxLength={40}
          onChange={event => onLabel(event.target.value)}
        />
        <button type="submit" className="button" disabled={!tidyLabel(label)}>
          Add label
        </button>
        {label.trim() && <LabelSuggestions labels={suggestLabels(labelNames, label)} onPick={addLabel} />}
      </form>
      <button type="button" className="link-button" onClick={onUntick}>
        Untick all
      </button>
    </div>
  );
}
