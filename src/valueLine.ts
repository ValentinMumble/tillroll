import {addDays} from './periods';
import type {SavingsAccount} from './savings';
import type {SavingsValue} from './types';

/** A point a savings account's line goes through. `straight`: reached in a straight line, else by a smooth curve. */
export interface LinePoint extends SavingsValue {
  straight?: boolean;
}

/** What was paid in (or taken out, negative) each day after `since`, up to `until`, oldest first. */
function movedByDay(account: SavingsAccount, since: string, until: string) {
  const days = new Map<string, number>();
  for (const flow of account.flows) {
    if (flow.date > since && flow.date <= until) days.set(flow.date, (days.get(flow.date) ?? 0) - flow.amount);
  }
  return [...days]
    .filter(([, moved]) => Math.abs(moved) >= 0.005)
    .sort(([first], [second]) => (first < second ? -1 : 1))
    .map(([date, moved]) => ({date, moved}));
}

/** A step per day with money moved, on top of `valueOn`, the value that day without any of it. */
function stepsOf(days: {date: string; moved: number}[], valueOn: (date: string) => number): LinePoint[] {
  let moved = 0;
  return days.flatMap(day => {
    const before = valueOn(day.date) + moved;
    moved += day.moved;
    return [
      {date: day.date, value: before, straight: true},
      {date: day.date, value: before + day.moved, straight: true},
    ];
  });
}

/**
 * The line between an account's known values (oldest first): a step on each day money was paid in or taken out, and
 * between them what it grew, spread evenly over the days, so it goes through every known value. The payments are known
 * from `paymentsFrom` on: between a value before that day and one after it, the line works back from the later one to
 * that day (what it grew in between is unknown), and a smooth curve does the rest. With no money moved between two
 * values, or when the steps would go under zero (a payment is missing), the curve joins them.
 */
export function valueLine(account: SavingsAccount, values: SavingsValue[], paymentsFrom?: string | null): LinePoint[] {
  return values.flatMap((to, index): LinePoint[] => {
    const from = values[index - 1];
    if (!from || !paymentsFrom || to.date < paymentsFrom) return [to];
    const isCovered = from.date >= paymentsFrom;
    const since = isCovered ? from.date : addDays(paymentsFrom, -1);
    const days = movedByDay(account, since, to.date);
    if (days.length === 0) return [to];
    const moved = days.reduce((sum, day) => sum + day.moved, 0);
    const opening = isCovered ? from.value : to.value - moved;
    const grown = to.value - moved - opening;
    const [start, end] = [Date.parse(since), Date.parse(to.date)];
    const steps = stepsOf(days, date => opening + (grown * (Date.parse(date) - start)) / (end - start));
    if ([{value: opening}, ...steps].some(point => point.value < -0.5)) return [to];
    // Worked back to a day right after the value before it, that value is the start already.
    const opened = isCovered || since <= from.date ? [] : [{date: since, value: opening}];
    return [...opened, ...steps, {...to, straight: true}];
  });
}

/** From the latest known value on to today's estimate: a step on each day money moved since. */
export function lineToToday(account: SavingsAccount, latest: SavingsValue, day: string): LinePoint[] {
  const steps = stepsOf(movedByDay(account, latest.date, day), () => latest.value);
  return [...steps, {date: day, value: steps.at(-1)?.value ?? latest.value, straight: true}];
}
