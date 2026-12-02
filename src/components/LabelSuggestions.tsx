import {useContext} from 'react';
import {TripLabels} from '../tripLabels';

/**
 * The labels in use offered under a label field (see suggestLabels), a chip each to tap: a trip's without its #, as
 * its chip. Never a browser datalist, which a phone hardly shows.
 */
export function LabelSuggestions({labels, onPick}: {labels: string[]; onPick: (label: string) => void}) {
  const trips = useContext(TripLabels);
  if (labels.length === 0) return null;
  return (
    <span className="label-suggestions" role="group" aria-label="Labels in use">
      {labels.map(label => (
        <button key={label} type="button" className="label-suggestion" onClick={() => onPick(label)}>
          {trips.has(label.toLowerCase()) ? label : `# ${label}`}
        </button>
      ))}
    </span>
  );
}
