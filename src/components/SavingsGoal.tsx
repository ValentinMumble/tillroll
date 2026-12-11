import {useState} from 'react';
import {money, parseAmount} from '../format';
import {periodLabel, shiftPeriod} from '../periods';
import {goalFor} from '../savings';
import type {SavingsGoals} from '../types';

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
 * it starts from, newest first (each taken off with its ×), and a form to set one from a month on: 0 is no goal.
 */
export function SavingsGoal({goals, thisMonth, currency, onSave}: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(thisMonth);
  const [amount, setAmount] = useState('');
  const now = goalFor(goals, thisMonth);
  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => setOpen(true)}>
        {now ? `Savings goal ${money(now, currency)} a month` : 'Set a savings goal'}
      </button>
    );
  }
  const changes = Object.entries(goals).sort(([first], [second]) => (first < second ? 1 : -1));
  // A year ahead to three years back, newest first.
  const months = Array.from({length: 48}, (_item, index) => shiftPeriod(thisMonth, 'month', 12 - index));

  function set() {
    const value = parseAmount(amount);
    if (value === null || value < 0) return;
    onSave(month, value);
    setAmount('');
  }

  return (
    <div className="goal-panel">
      {changes.length > 0 && (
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
      )}
      <form
        className="goal-form"
        onSubmit={event => {
          event.preventDefault();
          set();
        }}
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
        <input
          className="text-input"
          inputMode="decimal"
          aria-label="Savings goal a month (0 for none)"
          placeholder={`A month, ${currency}`}
          value={amount}
          onChange={event => setAmount(event.target.value)}
        />
        <button type="submit" className="button" disabled={!amount.trim()}>
          Set
        </button>
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          Done
        </button>
      </form>
    </div>
  );
}
