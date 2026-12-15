import drawings from './icon-shapes.txt?raw';

export interface IconShape {
  /** The emoji a category is saved with, without its variation selector. */
  emoji: string;
  name: string;
  /** Its lit pixels, on a grid of 16 by 16. */
  path: string;
}

const GRID = 16;

/** A row as it is drawn, its mirrored half added (see the top of the drawings). */
function wholeRow(row: string) {
  const half = row.slice(0, -1);
  if (row.endsWith('|')) return half + [...half].reverse().join('');
  if (row.endsWith('!')) return half + [...half].reverse().slice(1).join('');
  return row;
}

/** A drawing's emoji, name and rows as an icon: each run of lit pixels is a box in its path. */
function readShape(drawing: string): IconShape {
  const [title, ...lines] = drawing.split('\n');
  const space = title.indexOf(' ');
  const rows = lines.map(wholeRow);
  const left = Math.floor((GRID - Math.max(...rows.map(row => row.length))) / 2);
  const top = Math.floor((GRID - rows.length) / 2);
  const boxes = rows.flatMap((row, down) =>
    [...row.matchAll(/#+/g)].map(run => `M${left + run.index} ${top + down}h${run[0].length}v1h-${run[0].length}z`),
  );
  return {emoji: title.slice(0, space), name: title.slice(space + 1), path: boxes.join('')};
}

const [forPicker, forFacts] = drawings.trim().split(/\n\n==.*\n\n/);
const readAll = (part: string) => part.split('\n\n').map(readShape);

/** The icons a category can have, in the picker's order (the text at the top of the file is no drawing). */
export const ICON_SHAPES = readAll(forPicker.slice(forPicker.indexOf('\n\n') + 2));

/** The icons only facts use (Fun stats, Trips). */
export const FACT_SHAPES = readAll(forFacts);
