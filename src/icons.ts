import {FACT_SHAPES, ICON_SHAPES} from './icon-shapes';

/** An emoji without the mark that asks for its coloured form, which some keyboards leave out. */
const bare = (emoji: string) => emoji.replaceAll('️', '');

const SHAPES = new Map([...ICON_SHAPES, ...FACT_SHAPES].map(shape => [shape.emoji, shape]));

/** Other emojis for the same thing, so a category saved with one gets its icon too. */
const SAME: Record<string, string> = {
  '🏡': '🏠',
  '👜': '🛍',
  '🐱': '🐈',
  '🐕': '🐶',
  '🍺': '🍻',
  '🎬': '🎥',
  '🎞': '🎥',
  '🎫': '🎟',
  '🚇': '🚆',
  '🚂': '🚆',
  '🚄': '🚆',
  '📖': '📚',
  '🎶': '🎵',
  '💘': '❤',
  '🗓': '📆',
};

/** The icon an emoji stands for, if it has one. */
export const iconShape = (emoji: string) => SHAPES.get(SAME[bare(emoji)] ?? bare(emoji));
