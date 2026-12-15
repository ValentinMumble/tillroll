/** Which of a digit's seven bars are lit: a on top, then clockwise to f, and g across the middle. */
const LIT: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  ' ': '',
};

/** A digit is drawn 12 by 20, each bar with pointed ends. */
const across = (top: number) => `M2.1 ${top}L3.3 ${top - 1.15}H8.7L9.9 ${top}L8.7 ${top + 1.15}H3.3Z`;
const down = (left: number, from: number) => `M${left} ${from}l1.15 1.2v5l-1.15 1.2l-1.15 -1.2v-5Z`;
const BARS = Object.entries({
  a: across(1.6),
  b: down(10.4, 2.1),
  c: down(10.4, 10.5),
  d: across(18.4),
  e: down(1.6, 10.5),
  f: down(1.6, 2.1),
  g: across(10),
});

/** From one digit to the next, and the room at each end for their slant. */
const STEP = 15;
const MARGIN = 3;

interface Props {
  /** Digits, spaces (a place left unlit) and one comma or dot, which takes no place of its own. */
  value: string;
  /** How many digits it always has room for, the first ones unlit. */
  places?: number;
}

/**
 * A number in red seven-bar digits, as on an old CD player's display, the bars that are off showing faintly. Its size
 * comes from the CSS (`.digits`, by its height). For counts and dates, on black only: an amount of money stays in type.
 */
export function Digits({value, places = 0}: Props) {
  const cells: {digit: string; point: boolean}[] = [];
  for (const character of value) {
    if (character === ',' || character === '.') {
      if (cells.length > 0) cells[cells.length - 1].point = true;
    } else cells.push({digit: character, point: false});
  }
  while (cells.length < places) cells.unshift({digit: ' ', point: false});
  const width = cells.length * STEP + MARGIN;
  return (
    <svg
      className="digits"
      viewBox={`0 -1 ${width} 22`}
      style={{aspectRatio: `${width} / 22`}}
      role="img"
      aria-label={value.trim().replace(/^0+(?=\d)/, '')}
    >
      {cells.map(({digit, point}, index) => (
        // A place in a row of digits is its position: nothing else tells two of them apart.
        <g key={index} transform={`translate(${index * STEP + MARGIN} 0) skewX(-7)`}>
          {BARS.map(([bar, shape]) => (
            <path key={bar} d={shape} className={LIT[digit]?.includes(bar) ? 'is-lit' : undefined} />
          ))}
          {point && <circle className="is-lit" cx="13.6" cy="18.6" r="1.4" />}
        </g>
      ))}
    </svg>
  );
}

/** Digits under their name and a hairline, on the screen; in a black window of their own when they sit on the case. */
export function Readout({label, value, places, windowed}: Props & {label: string; windowed?: boolean}) {
  return (
    <span className={`readout${windowed ? ' is-windowed' : ''}`}>
      <span className="readout-label">{label}</span>
      <span className="readout-window">
        <Digits value={value} places={places} />
      </span>
    </span>
  );
}
