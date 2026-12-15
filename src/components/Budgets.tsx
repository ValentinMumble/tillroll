import {useState} from 'react';
import {type Categories, colourStyle} from '../categories';
import {money} from '../format';
import {daysBetween, type Grain, today} from '../periods';
import type {Report} from '../report';
import type {Budgets as BudgetList, CategoryKey} from '../types';
import {AmountKeypad} from './AmountKeypad';
import {CategoryIcon} from './CategoryIcon';
import {EditButton} from './EditButton';
import {Info} from './Info';

interface Props {
  report: Report;
  grain: Grain;
  categories: Categories;
  budgets: BudgetList;
  currency: string;
  /** Sets a budget, or takes it off (null). Without it the card only shows them (the overview). */
  onSave?: (category: CategoryKey, amount: number | null) => void;
  /** The overview's link to where budgets are set: the overview then lists only the budgets over or spending fast. */
  onEdit?: () => void;
  /** Shows this month, from a week or all time, where budgets have nothing to say. */
  onMonth?: () => void;
}

/**
 * Monthly budgets per category: what the period spent against each (twelve months' worth for a year), and while the
 * period runs, whether it is on pace: the share of the budget spent against the share of the period gone, marked on
 * the bar. A month or a year only: on a week or all time, a way to a month. The overview (onEdit) lists only the
 * budgets to watch (over, or spending fast), and nothing when all keep to them: Categories has them all.
 */
export function BudgetCard({report, grain, categories, budgets, currency, onSave, onEdit, onMonth}: Props) {
  // The category whose budget the keypad sets ('' until one is picked); null while the keypad is closed.
  const [editing, setEditing] = useState<CategoryKey | null>(null);
  if (grain !== 'month' && grain !== 'year') {
    if (!onSave) return null;
    return (
      <section className="card budgets">
        <header className="card-head">
          <h2>Budgets</h2>
          <span className="hint">Budgets are a month's: they show on a month or a year.</span>
          {onMonth && (
            <button type="button" className="link-button" onClick={onMonth}>
              See this month
            </button>
          )}
        </header>
      </section>
    );
  }
  const months = grain === 'year' ? 12 : 1;
  const pace = report.ongoing ? daysBetween(report.from, today()) / daysBetween(report.from, report.to) : 1;
  const items = Object.entries(budgets)
    .filter(([key]) => categories.byKey[key])
    .map(([key, monthly]) => {
      const budget = monthly * months;
      const spent = Math.max(0, report.current.categories.get(key) ?? 0);
      // Spending a tenth faster than the period goes is spending fast.
      const status = spent > budget ? 'over' : report.ongoing && spent > budget * pace * 1.1 ? 'fast' : 'ok';
      return {key, budget, spent, status};
    })
    .sort((first, second) => second.spent / second.budget - first.spent / first.budget)
    .filter(item => !onEdit || item.status !== 'ok');
  if (items.length === 0 && !onSave) return null;
  const spending = categories.alphabetical.filter(item => item.spending);

  return (
    <section className="card budgets">
      <header className="card-head">
        <h2>{onEdit ? 'Budgets to watch' : 'Budgets'}</h2>
        {items.length > 0 && !onEdit && (
          <>
            <span className="view-total">
              {money(
                items.reduce((sum, item) => sum + item.spent, 0),
                currency,
              )}
            </span>
            <span className="hint">
              of{' '}
              {money(
                items.reduce((sum, item) => sum + item.budget, 0),
                currency,
              )}
              {grain === 'year' ? ' this year (12 months of each budget)' : ' this month'}
            </span>
            {report.ongoing && (
              <Info label="About the bars">The line on each bar is where spending would be by today, on pace.</Info>
            )}
          </>
        )}
        {onEdit && (
          <button type="button" className="link-button" onClick={onEdit}>
            All budgets
          </button>
        )}
      </header>
      {items.length === 0 ? (
        <p className="empty">No budget yet: give a category a monthly amount, and see how each month keeps to it.</p>
      ) : (
        <ul>
          {items.map(({key, budget, spent, status}) => {
            const details = categories.byKey[key];
            return (
              <li key={key} style={colourStyle(categories.colours[key])}>
                <span className="budget-name">
                  <CategoryIcon icon={details.icon} /> {details.label}
                </span>
                <span className="budget-figures">
                  {money(spent, currency)} <small>of {money(budget, currency)}</small>
                </span>
                {onSave && (
                  <EditButton label={`Change the budget of ${details.label}`} onClick={() => setEditing(key)} />
                )}
                <span className="budget-track" aria-hidden="true">
                  <span
                    className={`budget-fill is-${status}`}
                    style={{width: `${Math.min(1, spent / budget) * 100}%`}}
                  />
                  {report.ongoing && <span className="budget-pace" style={{left: `${pace * 100}%`}} />}
                </span>
                <span className={`budget-status is-${status}`}>
                  {status === 'over'
                    ? `${money(spent - budget, currency)} over`
                    : status === 'fast'
                      ? 'Spending fast'
                      : report.ongoing
                        ? 'On pace'
                        : `${money(budget - spent, currency)} under`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {onSave && (
        <button type="button" className="button budget-add" onClick={() => setEditing('')}>
          Set a budget
        </button>
      )}
      {onSave && editing !== null && (
        <AmountKeypad
          title={editing && budgets[editing] ? 'Change a budget' : 'Set a budget'}
          hint="What a category may cost a month."
          label={`${currency} a month`}
          current={budgets[editing] ?? null}
          ready={editing !== ''}
          onSave={amount => onSave(editing, amount)}
          none="No budget"
          onNone={budgets[editing] ? () => onSave(editing, null) : undefined}
          onClose={() => setEditing(null)}
        >
          <select
            className="select"
            aria-label="Category of the budget"
            value={editing}
            onChange={event => setEditing(event.target.value)}
          >
            <option value="">Category…</option>
            {spending.map(item => (
              <option key={item.key} value={item.key}>
                {item.label}
                {budgets[item.key] ? ` (${money(budgets[item.key], currency)})` : ''}
              </option>
            ))}
          </select>
        </AmountKeypad>
      )}
    </section>
  );
}
