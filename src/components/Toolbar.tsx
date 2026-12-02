import {compactPeriodLabel, type Grain, periodLabel} from '../periods';
import {FetchingMark} from './FetchingMark';

interface Props {
  grain: Grain;
  onGrain: (grain: Grain) => void;
  period: string;
  onStep: (steps: number) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Back to the period of the latest payment, given when another one is shown. */
  onToday?: () => void;
  currencies: string[];
  currency: string;
  onCurrency: (currency: string) => void;
  /** New payments are on their way: on a phone, the moving logo hangs under the bar once the header is gone. */
  fetching?: boolean;
  /** False on a view with periods of its own (Calendar picks its year): only the currency stays. */
  periods?: boolean;
}

/** Each length with its name, and a shorter one for phones. */
const GRAINS: [Grain, string, string][] = [
  ['week', 'Week', 'Week'],
  ['month', 'Month', 'Month'],
  ['year', 'Year', 'Year'],
  ['all', 'All time', 'All'],
];

/**
 * The one row of controls: the length of the period, which one, and the currency when there are several. On a view
 * with periods of its own, the currency alone, or nothing but the moving logo.
 */
export function Toolbar(props: Props) {
  const {grain, onGrain, period, onStep, canGoBack, canGoForward, onToday, currencies, currency, onCurrency, fetching} =
    props;
  const periods = props.periods ?? true;
  if (!periods && currencies.length <= 1) {
    return fetching ? (
      <div className="toolbar is-bare">
        <FetchingMark />
      </div>
    ) : null;
  }
  const label = (
    <>
      <span className="long">{periodLabel(period, grain)}</span>
      <span className="short" aria-hidden="true">
        {compactPeriodLabel(period, grain)}
      </span>
    </>
  );
  return (
    <div className="toolbar">
      {periods && (
        <div className="segmented" role="group" aria-label="Period">
          {GRAINS.map(([item, label, short]) => (
            <button
              key={item}
              type="button"
              aria-pressed={grain === item}
              aria-label={label}
              onClick={() => onGrain(item)}
            >
              <span className="long">{label}</span>
              <span className="short" aria-hidden="true">
                {short}
              </span>
            </button>
          ))}
        </div>
      )}
      {periods && grain !== 'all' && (
        <div className="stepper">
          <button type="button" aria-label={`Previous ${grain}`} disabled={!canGoBack} onClick={() => onStep(-1)}>
            ‹
          </button>
          <span className="stepper-label" aria-live="polite">
            {/* On a phone, where the Today button does not fit, the period's name takes back to today. */}
            {onToday ? (
              <button type="button" className="today-link" title="Back to today" onClick={onToday}>
                {label}
              </button>
            ) : (
              label
            )}
          </span>
          <button type="button" aria-label={`Next ${grain}`} disabled={!canGoForward} onClick={() => onStep(1)}>
            ›
          </button>
        </div>
      )}
      {periods && grain !== 'all' && onToday && (
        <button type="button" className="chip toolbar-today" onClick={onToday}>
          Today
        </button>
      )}
      {currencies.length > 1 && (
        <select
          className="select toolbar-currency"
          aria-label="Currency"
          value={currency}
          onChange={event => onCurrency(event.target.value)}
        >
          {currencies.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      )}
      {fetching && <FetchingMark />}
    </div>
  );
}
