// Writes src/icon-shapes.ts, the icons of categories and facts: Phosphor's two-tone ones (MIT), from react-icons, and
// a helicopter drawn here. Run it after changing the list: node design/category-icons.mjs <a project with react-icons>
import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const require = createRequire(resolve(process.argv[2], 'package.json'));
const phosphor = require('react-icons/pi');

// The emoji a category is saved with, what the picker calls it, and Phosphor's name for it. In the picker's order.
const LIST = `
🛒 Groceries ShoppingCartSimple
🍴 Fork and knife ForkKnife
🍽 Meal BowlFood
☕ Coffee Coffee
🍕 Pizza Pizza
🍔 Burger Hamburger
🥖 Bread Bread
🥕 Vegetables Carrot
🎂 Cake Cake
🍦 Ice cream IceCream
🍷 Wine Wine
🍻 Beer BeerStein
🍸 Cocktail Martini
🏠 House House
🔑 Key Key
🧾 Bill Receipt
🏢 Building Buildings
🛋 Sofa Couch
🛏 Bed Bed
⚡ Electricity Lightning
💧 Water Drop
📶 Internet WifiHigh
📱 Phone DeviceMobile
🔧 Tools Wrench
🧹 Cleaning Broom
🧺 Laundry WashingMachine
🪴 Plant PottedPlant
🚆 Train Train
🚌 Bus Bus
🚗 Car Car
🚕 Taxi Taxi
⛽ Fuel GasPump
🚲 Bike Bicycle
🛵 Scooter Moped
✈ Plane AirplaneTilt
🧳 Suitcase SuitcaseRolling
⛵ Boat Sailboat
⛺ Tent Tent
🏔 Mountains Mountains
🏝 Island Island
🎉 Party Confetti
🎟 Ticket Ticket
🎥 Film FilmSlate
🎭 Theatre MaskHappy
🎤 Microphone MicrophoneStage
🎸 Guitar Guitar
🎵 Music MusicNotes
🎹 Piano PianoKeys
🎧 Headphones Headphones
🎮 Video games GameController
🎲 Dice DiceFive
🧱 Building brick Lego
🚁 Helicopter -
🎨 Palette Palette
📷 Camera Camera
📚 Books Books
🏛 Museum Bank
⚽ Football SoccerBall
🎾 Tennis TennisBall
🏋 Gym Barbell
🏃 Running PersonSimpleRun
🏊 Swimming PersonSimpleSwim
🎣 Fish FishSimple
🛍 Shopping bag Handbag
👕 Clothes TShirt
👟 Shoes Sneaker
✂ Scissors Scissors
👓 Glasses Eyeglasses
💻 Laptop Laptop
📺 Television Television
🎁 Gift Gift
💆 Health Heartbeat
💊 Pill Pill
🦷 Tooth Tooth
❤ Heart Heart
🚬 Tobacco Cigarette
🐈 Cat Cat
🐶 Dog Dog
👶 Baby Baby
🎓 School GraduationCap
🏧 Banknotes Money
💸 Money out MoneyWavy
🏦 Coins in hand HandCoins
💳 Card CreditCard
💶 Euro CurrencyEur
📥 Money in DownloadSimple
🐷 Piggy bank PiggyBank
↔ Both ways ArrowsLeftRight
🔁 Round trip Repeat
🛡 Insurance Shield
🏪 Shop Storefront
📰 Newspaper Newspaper
📅 Calendar CalendarBlank
📦 Box Package
🗂 Stack Stack
🏷 Tag Tag
✨ Sparkle Sparkle
⭐ Star Star
🙈 Hidden EyeSlash
`;

// The icons only facts use (Fun stats, Trips), left out of the picker.
const FACTS = `
☄ Meteor Meteor
🧘 Calm FlowerLotus
🔥 Fire Fire
🐜 Bug Bug
👑 Crown Crown
🎯 Target Target
⭕ Circle Circle
🌙 Night MoonStars
🌅 Sunrise SunHorizon
🤝 Handshake Handshake
🪙 Coins Coins
📆 Month CalendarDots
📈 Rise TrendUp
📉 Drop TrendDown
⏳ Hourglass Hourglass
⚖ Scales Scales
🔂 Repeat once RepeatOnce
👋 Wave HandWaving
🏅 Medal Medal
↩ Back ArrowUUpLeft
🌿 Leaf Leaf
🌱 Sprout Plant
🛤 Line Path
🗺 Map MapTrifold
🌍 Globe GlobeHemisphereWest
📏 Ruler Ruler
`;

// Phosphor has no helicopter: a cabin with its window, the tail, the rotor and the skids, 16 thick like the rest.
const HELICOPTER = [
  'M104 88h48c44 0 80 32 80 68 0 14-11 24-25 24h-83c-28 0-52-24-52-52v-8c0-18 14-32 32-32z',
  'M104 88h48c44 0 80 32 80 68 0 14-11 24-25 24h-83c-28 0-52-24-52-52v-8c0-18 14-32 32-32zm48 16h-48c-9 0-16 7-16 16v8c0 20 16 36 36 36h83c5 0 9-3 9-8 0-27-28-52-64-52z' +
    'M152 96h16v36h54v16h-62a8 8 0 0 1-8-8zM22 72a8 8 0 0 1 10 5l9 23h39v16H35a8 8 0 0 1-7-5L17 82a8 8 0 0 1 5-10z' +
    'M64 40h144a8 8 0 0 1 0 16H64a8 8 0 0 1 0-16zM128 48h16v48h-16zM116 172h16v36h-16zM172 172h16v36h-16zM96 200h112a8 8 0 0 1 0 16H96a8 8 0 0 1 0-16z',
];

/** One decimal is plenty at this size, on a grid of 256. */
const short = path =>
  path.replace(/\d*\.\d{2,}/g, (number, at) => {
    const value = String(Number(Number(number).toFixed(1)));
    return number.startsWith('.') && /\d/.test(path[at - 1] ?? '') ? ` ${value}` : value;
  });

/** An icon's two shapes: what is tinted, and the lines over it. */
function shapes(name) {
  if (name === '-') return HELICOPTER;
  const found = [];
  const walk = node => {
    for (const child of [node].flat()) {
      if (child?.props?.d) found.push(child.props);
      if (child?.props?.children) walk(child.props.children);
    }
  };
  walk(phosphor[`Pi${name}Duotone`]({}));
  const tone = found.find(path => path.opacity);
  const line = found.find(path => !path.opacity);
  if (!tone || !line || found.length !== 2) throw new Error(`${name}: expected two shapes, got ${found.length}`);
  return [short(tone.d), short(line.d)];
}

const rows = list =>
  list
    .trim()
    .split('\n')
    .map(row => {
      const [, emoji, name, source] = row.match(/^(\S+) (.+) (\S+)$/);
      const [tone, line] = shapes(source);
      return `  {emoji: '${emoji}', name: '${name}', tone: '${tone}', line: '${line}'},`;
    })
    .join('\n');

writeFileSync(
  new URL('../src/icon-shapes.ts', import.meta.url),
  `// Written by design/category-icons.mjs: change the list there, not here.
//
// The shapes are Phosphor Icons' two-tone ones (https://phosphoricons.com), under the MIT licence:
//
// Copyright (c) 2023 Phosphor Icons
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

/** An icon on a grid of 256: the shape that is tinted, and the lines drawn over it. */
export interface IconShape {
  /** The emoji a category is saved with, without its variation selector. */
  emoji: string;
  name: string;
  tone: string;
  line: string;
}

/** The icons a category can have, in the picker's order. */
export const ICON_SHAPES: IconShape[] = [
${rows(LIST)}
];

/** The icons only facts use (Fun stats, Trips). */
export const FACT_SHAPES: IconShape[] = [
${rows(FACTS)}
];
`,
);
