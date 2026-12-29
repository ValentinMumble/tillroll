import {useState} from 'react';
import {steppedPath} from '../curve';
import {compactMoney, money} from '../format';
import {addDays, dayLabel} from '../periods';
import type {SavingsValue} from '../types';
import type {LinePoint} from '../valueLine';
import {ChartTip} from './ChartTip';

/** The least room between two dots, in percent of the chart's width, or of its height beside today's estimate. */
const MIN_DOT_GAP = 4;
const MIN_DOT_RISE = 12;

/** How far back the chart goes, counted from the latest value. */
const RANGES = [
  {key: 'quarter', label: '3 months', days: 92},
  {key: 'year', label: '1 year', days: 366},
  {key: 'all', label: 'All', days: null},
] as const;
type Range = (typeof RANGES)[number]['key'];

interface Props {
  /** The values typed by hand, oldest first. */
  values: SavingsValue[];
  /** What the line goes through, from the first value to the latest (see valueLine); the values alone without it. */
  line?: LinePoint[];
  currency: string;
  /** Its value today when it is an estimate: the latest one typed, what moved since, and the line there. */
  estimate?: {date: string; value: number; moved: number; line: LinePoint[]};
  /** What the values are. */
  name?: string;
  /** The range it opens on, when it has one to show; else the shortest. */
  opensOn?: Range;
}

/**
 * A savings account's value over time: a line through the values typed by hand, placed by their day, between its
 * lowest and highest value (not from zero, so a few percent show). It steps up or down on each day money was paid in
 * or taken out, and is smooth where none is known. It goes back 3 months, 1 year or all the way: a year-end value from
 * a statement would squeeze the values typed lately into one corner. It opens on the shortest range with two days to
 * join, and offers only the ranges that show more. Each value is a dot with a tooltip: its day, the value, and the
 * change since the one before. Money moved since the latest value carries the line on to today, dashed, to a hollow
 * dot at the estimate. None with fewer than two values.
 */
export function ValueChart({values, line = values, currency, estimate, name = 'Value', opensOn}: Props) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [chosen, setChosen] = useState<Range | null>(null);
  if (values.length < 2) return null;
  const latest = values[values.length - 1].date;
  // Where each range starts on the line, keeping a range only when it joins two days and shows more than the one before.
  const starts = new Map<Range, number>();
  let previous = -1;
  for (const range of RANGES) {
    const from = range.days === null ? '' : addDays(latest, -range.days);
    const found = line.findIndex(item => item.date >= from);
    // On a day money moved it starts after the step: half a step at the edge would lead from nowhere.
    const start = line[found + 1]?.date === line[found].date ? found + 1 : found;
    if (line[start].date < latest && start !== previous) {
      starts.set(range.key, start);
      previous = start;
    }
  }
  const wanted = chosen ?? opensOn;
  const range = wanted && starts.has(wanted) ? wanted : (starts.keys().next().value ?? 'all');
  const drawn = line.slice(starts.get(range) ?? 0);
  const start = values.findIndex(item => item.date >= drawn[0].date);
  const typed = values.slice(start);
  const shown = estimate ? [...typed, estimate] : typed;
  const toToday = estimate?.line ?? [];
  const [first, last] = [Date.parse(drawn[0].date), Date.parse(shown[shown.length - 1].date)];
  const levels = [...drawn, ...toToday].map(item => item.value);
  const lowest = Math.min(...levels);
  const highest = Math.max(...levels);
  // A little room above and below, so the line never sits on the edge.
  const room = Math.max((highest - lowest) * 0.15, highest * 0.002, 1);
  const [low, high] = [lowest - room, highest + room];
  const xOn = (date: string) => (last === first ? 50 : ((Date.parse(date) - first) / (last - first)) * 100);
  const x = (index: number) => xOn(shown[index].date);
  const y = (value: number) => ((value - low) / (high - low)) * 100;
  const placed = ({date, value, straight}: LinePoint) => ({x: xOn(date), y: 100 - y(value), straight});
  const path = steppedPath(drawn.map(placed));
  const lastTyped = typed.length - 1;
  // The latest value, then the steps since: dashed, and the end of the fill.
  const ahead = estimate ? steppedPath([typed[lastTyped], ...toToday].map(placed)) : '';
  // A dot for each value at least 4% of the width from the next one kept, so values typed days apart do not pile up:
  // the latest always has one, and the list under the chart has them all. The latest one typed also keeps its own next
  // to today's estimate, when it sits well above or below it.
  const dotted = new Set<number>();
  for (let index = shown.length - 1, kept = Infinity; index >= 0; index -= 1) {
    const isClear =
      estimate && index === lastTyped && Math.abs(y(estimate.value) - y(shown[index].value)) >= MIN_DOT_RISE;
    if (kept - x(index) >= MIN_DOT_GAP || isClear) {
      dotted.add(index);
      kept = x(index);
    }
  }
  return (
    <figure className="value-chart">
      <figcaption>
        {name}
        {starts.size > 1 && (
          <span className="segmented is-small" role="group" aria-label="How far back">
            {RANGES.filter(item => starts.has(item.key)).map(item => (
              <button
                key={item.key}
                type="button"
                aria-pressed={item.key === range}
                onClick={() => {
                  setChosen(item.key);
                  setHovered(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </span>
        )}
      </figcaption>
      <div className="value-plot">
        <span className="value-axis is-top">{compactMoney(highest, currency)}</span>
        <span className="value-axis is-bottom">{compactMoney(lowest, currency)}</span>
        <svg className="value-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="value-area" d={`${path} ${ahead.replace('M', 'L')} L100,100 L0,100 Z`} />
          <path d={path} vectorEffect="non-scaling-stroke" />
          {estimate && <path className="value-estimate" d={ahead} vectorEffect="non-scaling-stroke" />}
        </svg>
        {shown.map((item, index) => {
          if (!dotted.has(index)) return null;
          // The change since the value typed before it, even one before the range.
          const before = values[start + index - 1];
          const isEstimate = index > lastTyped;
          return (
            <span
              key={item.date}
              className={`value-dot${isEstimate ? ' is-estimate' : ''}${hovered === index ? ' is-hovered' : ''}`}
              style={{left: `${x(index)}%`, bottom: `${y(item.value)}%`}}
              onPointerEnter={() => setHovered(index)}
              onPointerLeave={() => setHovered(null)}
              // A tap shows it on a phone, and hides it again.
              onClick={() => setHovered(open => (open === index ? null : index))}
            >
              {hovered === index && (
                <ChartTip edge={x(index) < 15 ? 'start' : x(index) > 85 ? 'end' : null} bottom="14px">
                  <strong>{isEstimate ? 'Today, estimated' : dayLabel(item.date, true)}</strong>
                  <span>{money(item.value, currency, true)}</span>
                  {isEstimate && estimate && before && (
                    <span>
                      {money(Math.abs(estimate.moved), currency, true)} {estimate.moved > 0 ? 'paid in' : 'taken out'}{' '}
                      since {dayLabel(before.date, true)}
                    </span>
                  )}
                  {!isEstimate && before && (
                    <span>
                      {item.value >= before.value ? '+' : '−'}
                      {money(Math.abs(item.value - before.value), currency, true)} since {dayLabel(before.date, true)}
                    </span>
                  )}
                </ChartTip>
              )}
            </span>
          );
        })}
      </div>
      <div className="value-dates" aria-hidden="true">
        <span>{dayLabel(drawn[0].date, true)}</span>
        <span>{estimate ? 'Today' : dayLabel(shown[shown.length - 1].date, true)}</span>
      </div>
    </figure>
  );
}
