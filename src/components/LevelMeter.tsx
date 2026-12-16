import {useEffect, useState} from 'react';

/** Bars in a column. */
const BARS = 12;

/** How often the columns move while a sync runs, in milliseconds. */
const BEAT = 110;

/** Something is never nothing: one bar at least. */
const barsFor = (value: number, top: number) => (value < 0.5 ? 0 : Math.max(1, Math.round((value / top) * BARS)));

/** Somewhere from a little under half to full, as HK's L and R bars move with a song. */
const randomLevel = () => Math.round(BARS * (0.45 + 0.55 * Math.random()));

/** The two columns' levels while a sync runs, each at random; null at rest, or with Reduce Motion. */
function useDance(isSyncing: boolean) {
  const [levels, setLevels] = useState<number[] | null>(null);
  useEffect(() => {
    if (!isSyncing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const beat = window.setInterval(() => setLevels([randomLevel(), randomLevel()]), BEAT);
    return () => {
      window.clearInterval(beat);
      setLevels(null);
    };
  }, [isSyncing]);
  return levels;
}

/**
 * What came in and what was spent as a tape machine's two level columns, beside the receipt's large number: on one
 * scale, the higher of the two lights its whole column, so the step between them is what was kept (or overspent). The
 * amounts are in the figures under it, so a screen reader skips it. While a sync runs, they jump about like a song's
 * left and right, then settle on the figures.
 */
export function LevelMeter({moneyIn, spent, isSyncing}: {moneyIn: number; spent: number; isSyncing: boolean}) {
  const top = Math.max(moneyIn, spent, 1);
  const dance = useDance(isSyncing);
  return (
    <span className="level-meter" aria-hidden="true">
      {[
        {name: 'In', lit: dance?.[0] ?? barsFor(moneyIn, top)},
        {name: 'Out', lit: dance?.[1] ?? barsFor(spent, top)},
      ].map(({name, lit}) => (
        <span key={name} className="level-column">
          {Array.from({length: BARS}, (_value, index) => (
            <i key={index} className={BARS - index <= lit ? 'is-lit' : undefined} />
          ))}
          <span>{name}</span>
        </span>
      ))}
    </span>
  );
}
