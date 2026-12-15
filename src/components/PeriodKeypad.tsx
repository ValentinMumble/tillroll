import {useState} from 'react';
import {type Grain, MONTHS, periodLabel} from '../periods';
import {useDialog} from '../useDialog';
import {Readout} from './Digits';
import {PadIcon, PadKey} from './PadKey';

interface Props {
  /** The period shown, whose key has its light on. */
  grain: Grain;
  period: string;
  /** The year it opens on. */
  startYear: string;
  /** The first and the last month with payments: the keys before and after are off. */
  firstMonth: string;
  lastMonth: string;
  onPick: (grain: Grain, period: string) => void;
  onClose: () => void;
}

/** Twelve keys, one a month, under their year in red digits, and one for the whole year: any period in two taps. */
export function PeriodKeypad({grain, period, startYear, firstMonth, lastMonth, onPick, onClose}: Props) {
  const {ref, onKeyDown, close} = useDialog();
  const [year, setYear] = useState(Number(startYear));
  const pick = (next: Grain, value: string) => {
    onPick(next, value);
    close();
  };
  return (
    <dialog ref={ref} className="dialog period-keypad" onKeyDown={onKeyDown} onClose={onClose}>
      <div className="dialog-head">
        <h2>Go to a month</h2>
        <button type="button" className="dialog-close" aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
      <div className="keypad-top">
        <Readout label="Year" value={String(year)} windowed />
        <PadKey
          aria-label="The year before"
          disabled={year <= Number(firstMonth.slice(0, 4))}
          onClick={() => setYear(year - 1)}
        >
          <PadIcon shape="back" />
        </PadKey>
        <PadKey
          aria-label="The year after"
          disabled={year >= Number(lastMonth.slice(0, 4))}
          onClick={() => setYear(year + 1)}
        >
          <PadIcon shape="next" />
        </PadKey>
      </div>
      <div className="keypad is-months">
        {MONTHS.map((name, index) => {
          const month = `${year}-${String(index + 1).padStart(2, '0')}`;
          return (
            <PadKey
              key={name}
              on={grain === 'month' && period === month}
              aria-label={periodLabel(month, 'month')}
              disabled={month < firstMonth || month > lastMonth}
              onClick={() => pick('month', month)}
            >
              {name}
            </PadKey>
          );
        })}
        <PadKey
          tone="grey"
          className="is-wide"
          on={grain === 'year' && period === String(year)}
          onClick={() => pick('year', String(year))}
        >
          All of {year}
        </PadKey>
      </div>
    </dialog>
  );
}
