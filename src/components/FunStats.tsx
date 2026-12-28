import {useMemo, useState} from 'react';
import type {Categories} from '../categories';
import {hobbyStats} from '../hobbies';
import {dayLabel, MONTHS, WEEKDAYS} from '../periods';
import type {Row} from '../rows';
import {discYears, funStats} from '../stats';
import type {Uses} from '../types';
import {BarStrip} from './BarStrip';
import {FactList} from './FactList';
import {Info} from './Info';
import {MonthTapes} from './MonthTapes';
import {YearDisc} from './YearDisc';

interface Props {
  /** The payments of one currency, all time. */
  rows: Row[];
  currency: string;
  categories: Categories;
  /** How much the hobbies are used: the owner's only. */
  uses: Uses | null;
  /** Opens the category editor, where a category is put in the Hobbies group. */
  onEditCategories: () => void;
  /** Opens a month in the overview. */
  onOpenMonth: (month: string) => void;
}

/**
 * Playful facts about all the spending: a year on a disc (see YearDisc) and its months on tape (see MonthTapes), weekdays,
 * hours, seasons, records, streaks, friends, hobbies, labels. Then a tile per hobby (the categories in the Hobbies group). The trips and the trains have their own view (see TripsView).
 */
export function FunStats({rows, currency, categories, uses, onEditCategories, onOpenMonth}: Props) {
  const stats = useMemo(() => funStats(rows, currency, categories), [rows, currency, categories]);
  const hobbies = useMemo(() => hobbyStats(rows, currency, categories, uses), [rows, currency, categories, uses]);
  const years = useMemo(() => discYears(rows), [rows]);
  // The disc's keys change the year of both; the last one until a key is pressed.
  const [picked, setPicked] = useState<number | null>(null);
  const index = Math.min(picked ?? Infinity, years.length - 1);
  if (!stats) {
    return (
      <section className="card">
        <p className="empty">No spending yet.</p>
      </section>
    );
  }
  return (
    <>
      <section className="card fun-stats">
        <header className="card-head">
          <h2 className="view-title">Fun stats</h2>
          <span className="hint">
            all time, {dayLabel(stats.from, true)} to {dayLabel(stats.to, true)}
          </span>
        </header>
        <YearDisc years={years} index={index} onIndex={setPicked} currency={currency} />
        {years[index] && (
          <MonthTapes
            key={years[index].year}
            rows={rows}
            year={years[index].year}
            currency={currency}
            categories={categories}
            onOpenMonth={onOpenMonth}
          />
        )}
        <div className="stat-charts">
          <BarStrip
            caption="An average day, by weekday"
            values={stats.weekdays.map(day => day.average)}
            labels={WEEKDAYS.map(day => day.slice(0, 3))}
            currency={currency}
          />
          {stats.seasons && (
            <BarStrip
              caption="An average month, by month of the year"
              values={stats.seasons}
              labels={MONTHS.map(month => month.charAt(0))}
              titles={MONTHS}
              currency={currency}
            />
          )}
          {stats.hours && (
            <BarStrip
              caption="Spent by hour of the day"
              values={stats.hours}
              labels={stats.hours.map((_value, hour) => (hour % 3 === 0 ? String(hour) : ''))}
              titles={stats.hours.map((_value, hour) => `${hour}:00 to ${hour + 1}:00`)}
              currency={currency}
            />
          )}
        </div>
        <FactList facts={stats.facts} />
      </section>
      <section className="card fun-stats">
        <header className="card-head">
          <h2>Hobbies</h2>
          {hobbies.length > 0 ? (
            <Info label="About hobbies">What each cost once resales, refunds and paybacks are taken off.</Info>
          ) : (
            <span className="hint">Put your hobby categories in the Hobbies group: each gets a tile here.</span>
          )}
          {hobbies.length === 0 && (
            <button type="button" className="link-button" onClick={onEditCategories}>
              Edit categories
            </button>
          )}
        </header>
        {hobbies.length > 0 && <FactList facts={hobbies} />}
      </section>
    </>
  );
}
