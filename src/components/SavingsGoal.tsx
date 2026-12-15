import {useState} from 'react';
import {money} from '../format';
import {periodLabel, shiftPeriod} from '../periods';
import {goalFor} from '../savings';
import type {SavingsGoals} from '../types';
import {AmountKeypad} from './AmountKeypad';

interface Props {
  goals: SavingsGoals;
  /** This month, as "2026-12". */
  thisMonth: string;
  currency: string;
  /** A goal from a month on (0: none from then); null takes that change off. */
  onSave: (month: string, amount: number | null) => void;
}

/**
 * The monthly savings goal, beside the kept columns' name: this month's, as a link. Opened, each change with the month
 * it starts from, newest first (each taken off with its ×), and the keypad to set one from a month on. With no goal yet
 * the link opens the keypad at once.
 */
export function SavingsGoal({goals, thisMonth, currency, onSave}: Props) {
  const [open, setOpen] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [month, setMonth] = useState(thisMonth);
  const now = goalFor(goals, thisMonth);
  const changes = Object.entries(goals).sort(([first], [second]) => (first < second ? 1 : -1));
  // A year ahead to three years back, newest first.
  const months = Array.from({length: 48}, (_item, index) => shiftPeriod(thisMonth, 'month', 12 - index));
  const inForce = goalFor(goals, month);
  const keys = keypad && (
    <AmountKeypad
      title="Savings goal"
      hint="What to put in savings each month, from the month picked on."
      label={`${currency} a month`}
      current={inForce}
      onSave={amount => onSave(month, amount)}
      none="No goal"
      onNone={inForce ? () => onSave(month, 0) : undefined}
      onClose={() => setKeypad(false)}
    >
      <select
        className="select"
        aria-label="From the month"
        value={month}
        onChange={event => setMonth(event.target.value)}
      >
        {months.map(item => (
          <option key={item} value={item}>
            From {periodLabel(item, 'month')}
          </option>
        ))}
      </select>
    </AmountKeypad>
  );
  if (!open || changes.length === 0) {
    return (
      <>
        <button
          type="button"
          className="link-button"
          onClick={() => (changes.length > 0 ? setOpen(true) : setKeypad(true))}
        >
          {now ? `Savings goal ${money(now, currency)} a month` : 'Set a savings goal'}
        </button>
        {keys}
      </>
    );
  }

  return (
    <div className="goal-panel">
      <ul className="goal-list">
        {changes.map(([from, value]) => (
          <li key={from}>
            <span>From {periodLabel(from, 'month')}</span>
            <span className="goal-amount">{value > 0 ? `${money(value, currency)} a month` : 'No goal'}</span>
            <button
              type="button"
              className="link-button"
              aria-label={`Take off the goal from ${periodLabel(from, 'month')}`}
              onClick={() => onSave(from, null)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="goal-actions">
        <button type="button" className="button" onClick={() => setKeypad(true)}>
          Change the goal
        </button>
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          Done
        </button>
      </div>
      {keys}
    </div>
  );
}
