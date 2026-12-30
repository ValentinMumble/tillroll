import {useState} from 'react';
import {money} from '../format';
import {ChartTip} from './ChartTip';

/**
 * One series of bars with their labels under them (weekdays, hours, months): one colour, the length is the value; the
 * biggest is the strong one, with its amount. Each bar has a tooltip with its full name and amount. A small one, for the
 * corner of a screen, has bars alone, the last one strong: the tooltips say the rest.
 */
export function BarStrip({
  values,
  labels,
  titles = labels,
  currency,
  caption,
  small = false,
}: {
  values: number[];
  labels: string[];
  titles?: string[];
  currency: string;
  caption: string;
  small?: boolean;
}) {
  // The bar under the pointer (or tapped), with a tooltip like the month chart's.
  const [hovered, setHovered] = useState<number | null>(null);
  const top = Math.max(1, ...values);
  const strong = small ? values.length - 1 : values.indexOf(Math.max(...values));
  return (
    <figure className={`stat-bars${small ? ' is-small' : ''}`}>
      <figcaption className={small ? 'visually-hidden' : undefined}>{caption}</figcaption>
      <div className="stat-bars-plot" onPointerLeave={() => setHovered(null)}>
        {values.map((value, index) => (
          <div
            key={labels[index] + index}
            className="stat-bar"
            onPointerEnter={event => {
              if (event.pointerType === 'mouse') setHovered(index);
            }}
            // A tap shows it on a phone, and hides it again.
            onClick={() => setHovered(shown => (shown === index ? null : index))}
          >
            {!small && <span className="stat-bar-value">{index === strong ? money(value, currency) : ''}</span>}
            <span
              className={`stat-bar-fill${index === strong ? ' is-best' : ''}`}
              style={{height: `${(value / top) * 100}%`}}
            />
            {!small && <span className="stat-bar-label">{labels[index]}</span>}
            {hovered === index && (
              // Above the bar: past the label row under it and the bar's own height in the plot row.
              <ChartTip
                column={index}
                columns={values.length}
                bottom={small ? `calc(6px + 100% * ${value / top})` : `calc(24px + (100% - 34px) * ${value / top})`}
              >
                <strong>{titles[index]}</strong>
                <span>{money(value, currency)}</span>
              </ChartTip>
            )}
          </div>
        ))}
      </div>
    </figure>
  );
}
