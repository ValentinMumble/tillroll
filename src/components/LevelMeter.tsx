/** Bars in a column. */
const BARS = 12;

/**
 * What came in and what was spent as a tape machine's two level columns, beside the receipt's large number: on one
 * scale, the higher of the two lights its whole column, so the step between them is what was kept (or overspent). The
 * amounts are in the figures under it, so a screen reader skips it.
 */
export function LevelMeter({moneyIn, spent}: {moneyIn: number; spent: number}) {
  const top = Math.max(moneyIn, spent, 1);
  return (
    <span className="level-meter" aria-hidden="true">
      {[
        {name: 'In', value: moneyIn},
        {name: 'Out', value: spent},
      ].map(({name, value}) => {
        // Something is never nothing: one bar at least.
        const lit = value < 0.5 ? 0 : Math.max(1, Math.round((value / top) * BARS));
        return (
          <span key={name} className="level-column">
            {Array.from({length: BARS}, (_value, index) => (
              <i key={index} className={BARS - index <= lit ? 'is-lit' : undefined} />
            ))}
            <span>{name}</span>
          </span>
        );
      })}
    </span>
  );
}
