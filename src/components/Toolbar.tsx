import {useState} from 'react';
import {type Grain, MONTHS, periodLabel, periodStart} from '../periods';
import {Readout} from './Digits';
import {FetchingMark} from './FetchingMark';
import {PadIcon, PadKey} from './PadKey';
import {PeriodKeypad} from './PeriodKeypad';

interface Props {
  grain: Grain;
  onGrain: (grain: Grain) => void;
  period: string;
  onStep: (steps: number) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Back to the period of the latest payment, given when another one is shown. */
  onToday?: () => void;
  /** Any month or year, from the keypad the date opens. */
  onPick: (grain: Grain, period: string) => void;
  /** The days of the first and the last payment, where the keypad's keys stop. */
  firstDay: string;
  lastDay: string;
  /** Fetches the banks' latest payments, for an owner with a bank. A wide screen has it in the sidebar instead. */
  onSync?: () => void;
  syncing?: boolean;
  /** Something else is running: no sync meanwhile. */
  busy?: boolean;
  currencies: string[];
  currency: string;
  onCurrency: (currency: string) => void;
  /** New payments are on their way: on a phone, the moving logo hangs under the bar once the header is gone. */
  fetching?: boolean;
  /** False on a view the period does not change (see OWN_PERIODS): only the currency stays. */
  periods?: boolean;
}

/** Each length with its name, and a shorter one for phones. */
const GRAINS: [Grain, string, string][] = [
  ['week', 'Week', 'Week'],
  ['month', 'Month', 'Month'],
  ['year', 'Year', 'Year'],
  ['all', 'All time', 'All'],
];

/** The period as the display shows it: each number under a word, "12" under "Dec" and "2026" under "Year". */
function dateParts(period: string, grain: Grain, firstDay: string): {label: string; value: string}[] {
  if (grain === 'all') return [{label: 'Since', value: firstDay.slice(0, 4)}];
  if (grain === 'year') return [{label: 'Year', value: period}];
  const [year, month, day] = periodStart(period, grain).split('-');
  const name = MONTHS[Number(month) - 1];
  return grain === 'month'
    ? [
        {label: name, value: month},
        {label: 'Year', value: year},
      ]
    : [
        {label: 'From', value: day},
        {label: name, value: month},
      ];
}

/**
 * The controls over every view: the length of the period, then, as a player's, its date in red digits (a tap opens the
 * keypad of months) and the transport keys: back, forward, today and the sync, then the currency when there are
 * several. On a phone the lengths are a row of their own, which scrolls away; the date and the keys stay. On a view
 * with periods of its own, the currency alone, or nothing but the moving logo.
 */
export function Toolbar(props: Props) {
  const {grain, onGrain, period, onStep, canGoBack, canGoForward, onToday, currencies, currency, onCurrency, fetching} =
    props;
  const {firstDay, lastDay, onSync} = props;
  const [keypad, setKeypad] = useState(false);
  const periods = props.periods ?? true;
  if (!periods && currencies.length <= 1) {
    return fetching ? (
      <div className="toolbar is-bare">
        <FetchingMark />
      </div>
    ) : null;
  }
  const label = periodLabel(period, grain);
  return (
    <div className={`toolbar${periods ? ' has-periods' : ''}`}>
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
      {periods && (
        <div className="transport">
          <button
            type="button"
            className="transport-date"
            aria-label={`${label}: go to a month`}
            title={`${label}: go to a month`}
            onClick={() => setKeypad(true)}
          >
            {dateParts(period, grain, firstDay).map(part => (
              <Readout key={part.label} {...part} windowed />
            ))}
          </button>
          <span className="visually-hidden" aria-live="polite">
            {label}
          </span>
          {/* The keys stay where they are whatever the period: one with nothing to do is off. */}
          <PadKey aria-label={`Previous ${grain}`} disabled={grain === 'all' || !canGoBack} onClick={() => onStep(-1)}>
            <PadIcon shape="back" />
          </PadKey>
          <PadKey aria-label={`Next ${grain}`} disabled={grain === 'all' || !canGoForward} onClick={() => onStep(1)}>
            <PadIcon shape="next" />
          </PadKey>
          <PadKey tone="grey" disabled={grain === 'all' || !onToday} onClick={onToday}>
            Today
          </PadKey>
          {onSync && (
            <PadKey
              tone="blue"
              className="transport-sync"
              disabled={props.busy}
              aria-busy={props.syncing}
              onClick={onSync}
            >
              Sync
            </PadKey>
          )}
        </div>
      )}
      {keypad && (
        <PeriodKeypad
          grain={grain}
          period={period}
          startYear={(grain === 'all' ? lastDay : periodStart(period, grain)).slice(0, 4)}
          firstMonth={firstDay.slice(0, 7)}
          lastMonth={lastDay.slice(0, 7)}
          onPick={props.onPick}
          onClose={() => setKeypad(false)}
        />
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
