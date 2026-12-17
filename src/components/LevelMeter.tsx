import {useEffect, useState} from 'react';

/** Bars in a column. */
const BARS = 11;

/** While a sync runs, how often the columns move, in milliseconds. */
const STEP = 80;
/** Steps between two hits of the song they seem to play: eighth notes at 94 beats a minute. */
const EIGHTH = 4;
/** How loud each eighth of a bar hits, in lit bars: the kick on 1 and 3, the snare on 2 and 4, a hi-hat between. */
const HITS = [10, 5, 8, 4, 9, 6, 8.5, 5];
/** What plays under the drums, in lit bars: a column never falls lower. */
const BED = 2;
/** Eighths the song takes to swell and calm down: four bars. */
const PHRASE = 32;
/** Steps the top light floats where a column pushed it, before it comes down. */
const HOLD = 9;

/** Something is never nothing: one bar at least. */
const barsFor = (value: number, top: number) => (value < 0.5 ? 0 : Math.max(1, Math.round((value / top) * BARS)));

/** A column while a sync runs: its lit bars, and the top light it pushed up, with the steps that one has floated. */
interface Level {
  lit: number;
  peak: number;
  floated: number;
}

/** One step: a hit throws a column up, then it comes down bar by bar; its top light floats, then comes down too. */
function stepOf({lit, peak, floated}: Level, hit: number): Level {
  const next = Math.min(BARS, Math.max(Math.round(hit), lit - 1, BED));
  if (next >= peak) return {lit: next, peak: next, floated: 0};
  return {lit: next, peak: floated < HOLD ? peak : peak - 1, floated: floated + 1};
}

/** Up to this much more or less. */
const about = (spread: number) => (Math.random() * 2 - 1) * spread;

/**
 * An eighth's hit on the left and on the right: the same drum for both, as in a song, a little apart. A hi-hat, played
 * to one side, sets them further apart than a kick or a snare, in the middle.
 */
function hitsAt(eighth: number) {
  const swell = 1.5 * Math.sin((eighth / PHRASE) * 2 * Math.PI);
  const hit = HITS[eighth % HITS.length] + swell + about(1);
  const side = about(eighth % 2 ? 2.5 : 0.8);
  return [hit + side, hit - side];
}

/** The two columns' levels while a sync runs, as a song's left and right; null at rest, or with Reduce Motion. */
function useDance(isSyncing: boolean) {
  const [levels, setLevels] = useState<Level[] | null>(null);
  useEffect(() => {
    if (!isSyncing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let current: Level[] = [0, 0].map(lit => ({lit, peak: lit, floated: 0}));
    let steps = 0;
    const timer = window.setInterval(() => {
      const hits = steps % EIGHTH === 0 ? hitsAt(steps / EIGHTH) : [0, 0];
      steps += 1;
      current = current.map((level, index) => stepOf(level, hits[index]));
      setLevels(current);
    }, STEP);
    return () => {
      window.clearInterval(timer);
      setLevels(null);
    };
  }, [isSyncing]);
  return levels;
}

/**
 * What came in and what was spent as a tape machine's two level columns, beside the receipt's large number: on one
 * scale, the higher of the two lights its whole column, so the step between them is what was kept (or overspent). The
 * amounts are in the figures under it, so a screen reader skips it. While a sync runs, they move like a song's
 * left and right, each pushing up a light that floats a moment over it, then settle on the figures.
 */
export function LevelMeter({moneyIn, spent, isSyncing}: {moneyIn: number; spent: number; isSyncing: boolean}) {
  const top = Math.max(moneyIn, spent, 1);
  const dance = useDance(isSyncing);
  const columns = [
    {name: 'In', lit: barsFor(moneyIn, top), peak: 0, ...dance?.[0]},
    {name: 'Out', lit: barsFor(spent, top), peak: 0, ...dance?.[1]},
  ];
  return (
    <span className="level-meter" aria-hidden="true">
      <span className="readout-window level-window">
        {columns.map(({name, lit, peak}) => (
          <span key={name} className="level-column">
            {Array.from({length: BARS}, (_value, index) => (
              <i key={index} className={BARS - index <= lit || BARS - index === peak ? 'is-lit' : undefined} />
            ))}
          </span>
        ))}
      </span>
      {columns.map(({name}) => (
        <span key={name} className="level-name">
          {name}
        </span>
      ))}
    </span>
  );
}
