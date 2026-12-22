import {useEffect, useRef, useState} from 'react';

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

/** One step to its figure once the sync is over: a bar up or down, its top light coming down with it. */
function settledStepOf({lit, peak}: Level, target: number): Level {
  const next = lit + Math.sign(target - lit);
  return {lit: next, peak: Math.max(next, peak - 1), floated: 0};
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

/**
 * The two columns' levels while a sync runs, as a song's left and right: they start from their figures, and go back to
 * them bar by bar once it is over. Null at rest, or with Reduce Motion.
 */
function useDance(isSyncing: boolean, figures: number[]) {
  const [levels, setLevels] = useState<Level[] | null>(null);
  const current = useRef<Level[] | null>(null);
  // As they are now: the sync may change them just before it ends.
  const latest = useRef(figures);
  useEffect(() => {
    latest.current = figures;
  });
  useEffect(() => {
    // At rest already: nothing to bring back.
    if (!isSyncing && !current.current) return;
    if (isSyncing && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let steps = 0;
    const timer = window.setInterval(() => {
      const before = current.current ?? latest.current.map(lit => ({lit, peak: lit, floated: 0}));
      if (isSyncing) {
        const hits = steps % EIGHTH === 0 ? hitsAt(steps / EIGHTH) : [0, 0];
        steps += 1;
        current.current = before.map((level, index) => stepOf(level, hits[index]));
      } else if (before.every(({lit, peak}, index) => lit === latest.current[index] && peak === lit)) {
        current.current = null;
        window.clearInterval(timer);
      } else {
        current.current = before.map((level, index) => settledStepOf(level, latest.current[index]));
      }
      setLevels(current.current);
    }, STEP);
    return () => window.clearInterval(timer);
  }, [isSyncing]);
  return levels;
}

/**
 * What came in and what was spent as a tape machine's two level columns, beside the receipt's large number: on one
 * scale, the higher of the two lights its whole column, so the step between them is what was kept (or overspent). The
 * amounts are in the figures under it, so a screen reader skips it. While a sync runs, they move like a song's
 * left and right, each pushing up a light that floats a moment over it, then go bar by bar to the figures.
 */
export function LevelMeter({moneyIn, spent, isSyncing}: {moneyIn: number; spent: number; isSyncing: boolean}) {
  const top = Math.max(moneyIn, spent, 1);
  const figures = [barsFor(moneyIn, top), barsFor(spent, top)];
  const dance = useDance(isSyncing, figures);
  const columns = ['In', 'Out'].map((name, index) => ({name, lit: figures[index], peak: 0, ...dance?.[index]}));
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
