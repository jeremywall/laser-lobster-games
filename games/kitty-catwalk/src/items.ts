import type { Kind } from './parts.ts';

/**
 * Everything the cat can wear. An item's model (`itemModels.ts`) is painted only with the colors
 * listed here, and its `look` flags are what the model shows, so a clue about them is always true
 * of what's on screen.
 */

export const THEMES = [
  'picnic', 'pirate', 'mermaid', 'detective', 'rock', 'candy', 'snow', 'wizard', 'beach', 'hero',
] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_NAMES: Record<ThemeId, { name: string; emoji: string }> = {
  picnic: { name: 'Royal picnic', emoji: '👑🧺' },
  pirate: { name: 'Space pirate', emoji: '🚀🏴‍☠️' },
  mermaid: { name: 'Mermaid party', emoji: '🧜‍♀️🎉' },
  detective: { name: 'Rainy day detective', emoji: '🔎🌧️' },
  rock: { name: 'Rock star', emoji: '🎸🤘' },
  candy: { name: 'Candy kingdom', emoji: '🍭🏰' },
  snow: { name: 'Snow princess', emoji: '❄️👸' },
  wizard: { name: 'Wizard school', emoji: '🧙📚' },
  beach: { name: 'Beach vacation', emoji: '🏖️😎' },
  hero: { name: 'Superhero', emoji: '🦸💥' },
};

export const COLORS = ['pink', 'purple', 'blue', 'green', 'red', 'orange', 'gold', 'silver', 'white', 'black', 'brown'] as const;
export type Color = (typeof COLORS)[number];

/** 'sparkly' glitters, 'stripy' has stripes and 'spotty' has dots. */
export type Look = 'sparkly' | 'stripy' | 'spotty';

export interface Item {
  id: string;
  kind: Kind;
  name: string;
  /** The themes it fits. An item that could pass for a theme must list it. */
  themes: readonly ThemeId[];
  /** Every color on it, the main one first. */
  colors: readonly [Color, ...Color[]];
  look: readonly Look[];
}

const item = (
  kind: Kind, id: string, name: string, themes: ThemeId[], colors: [Color, ...Color[]], look: Look[] = [],
): Item => ({ id, kind, name, themes, colors, look });

export const ITEMS: readonly Item[] = [
  item('shoe', 'buckle-shoes', 'Buckle shoes', ['picnic', 'wizard'], ['purple', 'gold']),
  item('shoe', 'strawberry-shoes', 'Strawberry shoes', ['picnic', 'candy'], ['red', 'green', 'white'], ['spotty']),
  item('shoe', 'picnic-sneakers', 'Picnic-blanket sneakers', ['picnic'], ['blue', 'white']),
  item('shoe', 'crystal-slippers', 'Crystal slippers', ['picnic', 'mermaid', 'snow'], ['pink', 'silver'], ['sparkly']),
  item('shoe', 'pirate-boots', 'Pirate boots', ['pirate', 'rock'], ['black', 'gold']),
  item('shoe', 'moon-boots', 'Moon boots', ['pirate', 'snow'], ['silver', 'blue'], ['stripy']),
  item('shoe', 'rocket-boots', 'Rocket boots', ['pirate', 'hero'], ['red', 'silver', 'orange']),
  item('shoe', 'alien-slippers', 'Alien slippers', ['pirate'], ['green', 'white', 'black']),
  item('shoe', 'flippers', 'Flippers', ['mermaid', 'beach'], ['orange', 'blue']),
  item('shoe', 'shell-shoes', 'Seashell shoes', ['mermaid', 'beach'], ['pink', 'white']),
  item('shoe', 'fish-slippers', 'Fish slippers', ['mermaid', 'beach'], ['blue', 'gold', 'white', 'black'], ['sparkly']),
  item('shoe', 'puddle-boots', 'Puddle boots', ['detective'], ['gold', 'blue']),
  item('shoe', 'gumshoes', 'Gumshoes', ['detective'], ['brown', 'white']),
  item('shoe', 'spats', 'Shoes with spats', ['detective'], ['black', 'white']),
  item('shoe', 'platform-boots', 'Platform boots', ['rock'], ['silver', 'purple'], ['sparkly']),
  item('shoe', 'bolt-sneakers', 'Lightning sneakers', ['rock', 'hero'], ['red', 'gold', 'white']),
  item('shoe', 'studded-boots', 'Studded boots', ['rock'], ['black', 'silver']),
  item('shoe', 'gumdrop-shoes', 'Gumdrop shoes', ['candy'], ['green', 'pink', 'gold']),
  item('shoe', 'candy-cane-boots', 'Candy-cane boots', ['candy'], ['red', 'white'], ['stripy']),
  item('shoe', 'fluffy-boots', 'Fluffy snow boots', ['snow'], ['white', 'blue']),
  item('shoe', 'ice-skates', 'Ice skates', ['snow'], ['blue', 'silver'], ['sparkly']),
  item('shoe', 'curly-shoes', 'Curly-toed shoes', ['wizard'], ['purple', 'green', 'gold']),
  item('shoe', 'dragon-slippers', 'Dragon slippers', ['wizard'], ['red', 'orange', 'white', 'black']),
  item('shoe', 'flip-flops', 'Flip-flops', ['beach'], ['pink', 'white', 'green']),
  item('shoe', 'sandals', 'Sandals', ['beach'], ['brown', 'blue']),
  item('shoe', 'hero-boots', 'Hero boots', ['hero'], ['blue', 'red', 'gold']),
  item('shoe', 'winged-boots', 'Winged boots', ['wizard', 'hero'], ['gold', 'white']),

  item('pants', 'blanket-pants', 'Picnic-blanket pants', ['picnic'], ['red', 'white']),
  item('pants', 'velvet-bloomers', 'Velvet bloomers', ['picnic', 'snow'], ['purple', 'gold']),
  item('pants', 'cake-pants', 'Frosted cake pants', ['picnic', 'candy'], ['pink', 'white', 'red'], ['spotty']),
  item('pants', 'royal-stripes', 'Royal stripes', ['picnic'], ['blue', 'gold'], ['stripy']),
  item('pants', 'ragged-pants', 'Ragged pirate pants', ['pirate'], ['black', 'red'], ['stripy']),
  item('pants', 'astronaut-pants', 'Astronaut pants', ['pirate'], ['white', 'orange']),
  item('pants', 'galaxy-pants', 'Galaxy pants', ['pirate', 'rock', 'wizard'], ['purple', 'silver'], ['sparkly', 'spotty']),
  item('pants', 'robot-pants', 'Robot pants', ['pirate'], ['silver', 'red']),
  item('pants', 'scale-leggings', 'Mermaid-scale leggings', ['mermaid'], ['green', 'blue'], ['sparkly']),
  item('pants', 'seaweed-pants', 'Seaweed pants', ['mermaid'], ['green', 'orange']),
  item('pants', 'bubble-shorts', 'Bubble shorts', ['mermaid', 'beach'], ['blue', 'white'], ['spotty']),
  item('pants', 'shell-shorts', 'Seashell shorts', ['mermaid', 'beach'], ['orange', 'pink']),
  item('pants', 'tweed-pants', 'Tweed pants', ['detective'], ['brown', 'white']),
  item('pants', 'rain-pants', 'Raindrop pants', ['detective'], ['gold', 'blue']),
  item('pants', 'pinstripe-pants', 'Pinstripe pants', ['detective'], ['black', 'silver'], ['stripy']),
  item('pants', 'studded-pants', 'Studded pants', ['rock'], ['black', 'silver', 'red']),
  item('pants', 'flame-pants', 'Flame pants', ['rock', 'hero'], ['red', 'orange', 'gold']),
  item('pants', 'ripped-jeans', 'Ripped jeans', ['rock'], ['blue', 'white']),
  item('pants', 'candy-stripe-pants', 'Candy-stripe pants', ['candy'], ['pink', 'white'], ['stripy']),
  item('pants', 'donut-shorts', 'Donut shorts', ['candy'], ['brown', 'pink', 'white']),
  item('pants', 'snowflake-leggings', 'Snowflake leggings', ['snow'], ['blue', 'white'], ['sparkly']),
  item('pants', 'icicle-shorts', 'Icicle shorts', ['snow'], ['silver', 'blue']),
  item('pants', 'fluffy-pants', 'Fluffy snow pants', ['snow'], ['white', 'purple']),
  item('pants', 'moon-pants', 'Moon and star pants', ['pirate', 'wizard'], ['blue', 'gold'], ['spotty']),
  item('pants', 'dragon-pants', 'Dragon-scale pants', ['wizard'], ['red', 'orange']),
  item('pants', 'uniform-pants', 'School uniform pants', ['wizard'], ['black', 'red', 'gold']),
  item('pants', 'palm-shorts', 'Palm-tree shorts', ['beach'], ['orange', 'green', 'brown']),
  item('pants', 'ring-trunks', 'Swimming-ring trunks', ['beach'], ['red', 'white', 'blue']),
  item('pants', 'hero-tights', 'Hero tights', ['hero'], ['blue', 'red', 'gold']),
  item('pants', 'bolt-pants', 'Lightning pants', ['rock', 'hero'], ['purple', 'gold']),

  item('top', 'royal-robe', 'Royal robe', ['picnic', 'snow'], ['red', 'white', 'black'], ['spotty']),
  item('top', 'ball-gown-top', 'Ball-gown top', ['picnic', 'snow'], ['pink', 'gold'], ['sparkly']),
  item('top', 'fancy-vest', 'Fancy vest', ['picnic'], ['green', 'gold', 'white']),
  item('top', 'picnic-shirt', 'Picnic-blanket shirt', ['picnic'], ['blue', 'white']),
  item('top', 'pirate-coat', 'Pirate coat', ['pirate', 'rock'], ['black', 'gold', 'white']),
  item('top', 'space-suit', 'Space suit', ['pirate'], ['white', 'orange', 'blue']),
  item('top', 'laser-vest', 'Laser vest', ['pirate', 'rock', 'hero'], ['purple', 'silver', 'green'], ['sparkly']),
  item('top', 'deckhand-shirt', 'Deckhand shirt', ['pirate'], ['red', 'black'], ['stripy']),
  item('top', 'shell-top', 'Seashell top', ['mermaid', 'beach'], ['purple', 'pink']),
  item('top', 'scale-vest', 'Mermaid-scale vest', ['mermaid'], ['blue', 'green'], ['sparkly']),
  item('top', 'coral-jacket', 'Coral jacket', ['mermaid', 'beach'], ['orange', 'white']),
  item('top', 'pearl-top', 'Pearl party top', ['picnic', 'mermaid', 'snow'], ['white', 'silver'], ['sparkly']),
  item('top', 'trench-coat', 'Trench coat', ['detective'], ['brown', 'black', 'gold']),
  item('top', 'raincoat', 'Raincoat', ['detective'], ['gold', 'blue']),
  item('top', 'tweed-jacket', 'Tweed jacket and tie', ['detective'], ['green', 'brown', 'white']),
  item('top', 'studded-jacket', 'Studded jacket', ['rock'], ['black', 'silver', 'red']),
  item('top', 'guitar-shirt', 'Guitar shirt', ['rock'], ['red', 'white', 'black']),
  item('top', 'sequin-jacket', 'Sequin jacket', ['rock'], ['silver', 'pink'], ['sparkly']),
  item('top', 'gumdrop-sweater', 'Gumdrop sweater', ['candy'], ['purple', 'pink', 'green', 'gold'], ['spotty']),
  item('top', 'candy-cane-shirt', 'Candy-cane shirt', ['candy'], ['red', 'white', 'green'], ['stripy']),
  item('top', 'gingerbread-vest', 'Gingerbread vest', ['candy'], ['brown', 'white', 'red']),
  item('top', 'snowflake-cape', 'Snowflake cape', ['snow'], ['blue', 'white'], ['sparkly']),
  item('top', 'fluffy-coat', 'Fluffy white coat', ['snow'], ['white', 'silver', 'blue']),
  item('top', 'wizard-robe', 'Starry wizard robe', ['wizard'], ['purple', 'gold'], ['spotty']),
  item('top', 'school-sweater', 'School sweater and scarf', ['wizard'], ['black', 'red', 'gold'], ['stripy']),
  item('top', 'potion-vest', 'Potion vest', ['wizard'], ['green', 'pink', 'brown']),
  item('top', 'tropical-shirt', 'Tropical shirt', ['beach'], ['blue', 'pink', 'white']),
  item('top', 'life-vest', 'Life vest', ['beach'], ['orange', 'silver', 'black']),
  item('top', 'hero-cape', 'Hero suit and cape', ['hero'], ['blue', 'red', 'gold']),
  item('top', 'bolt-suit', 'Lightning suit', ['hero'], ['gold', 'red']),
  item('top', 'paw-suit', 'Paw-power suit', ['hero'], ['green', 'white', 'purple']),

  item('tail', 'satin-bow', 'Satin bow', ['picnic', 'snow'], ['purple', 'gold']),
  item('tail', 'picnic-basket', 'Picnic basket', ['picnic'], ['brown', 'red', 'white']),
  item('tail', 'cupcake', 'Cupcake', ['picnic', 'candy'], ['pink', 'white', 'red']),
  item('tail', 'rose-garland', 'Rose garland', ['picnic'], ['red', 'green']),
  item('tail', 'pirate-flag', 'Pirate flag', ['pirate', 'rock'], ['black', 'white']),
  item('tail', 'rocket', 'Rocket', ['pirate'], ['silver', 'red', 'orange']),
  item('tail', 'ringed-planet', 'Ringed planet', ['pirate'], ['orange', 'gold'], ['stripy']),
  item('tail', 'little-ufo', 'Little flying saucer', ['pirate'], ['silver', 'green', 'pink']),
  item('tail', 'mermaid-fin', 'Mermaid fin', ['mermaid'], ['green', 'blue'], ['sparkly']),
  item('tail', 'starfish', 'Starfish', ['mermaid', 'beach'], ['orange', 'white'], ['spotty']),
  item('tail', 'jellyfish', 'Jellyfish', ['mermaid'], ['purple', 'pink']),
  item('tail', 'tail-shell', 'Big seashell', ['mermaid', 'beach'], ['pink', 'gold']),
  item('tail', 'magnifying-glass', 'Magnifying glass', ['detective'], ['brown', 'gold', 'blue']),
  item('tail', 'umbrella', 'Umbrella', ['detective'], ['black', 'silver', 'red']),
  item('tail', 'rain-cloud', 'Little rain cloud', ['detective'], ['white', 'blue']),
  item('tail', 'guitar', 'Electric guitar', ['rock'], ['red', 'white', 'silver', 'black']),
  item('tail', 'microphone', 'Microphone', ['rock'], ['silver', 'black'], ['sparkly']),
  item('tail', 'music-note', 'Music note', ['rock'], ['purple', 'pink']),
  item('tail', 'lollipop', 'Giant lollipop', ['candy'], ['pink', 'white']),
  item('tail', 'wrapped-candy', 'Wrapped candy', ['candy'], ['green', 'white'], ['stripy']),
  item('tail', 'donut', 'Donut', ['candy'], ['brown', 'pink', 'white', 'gold']),
  item('tail', 'snowflake', 'Snowflake', ['snow'], ['blue', 'silver'], ['sparkly']),
  item('tail', 'snowman', 'Little snowman', ['snow'], ['white', 'orange', 'black', 'red']),
  item('tail', 'mittens', 'Pair of mittens', ['snow'], ['purple', 'white']),
  item('tail', 'broomstick', 'Broomstick', ['wizard'], ['brown', 'gold', 'red']),
  item('tail', 'spell-book', 'Spell book', ['wizard'], ['purple', 'white', 'gold']),
  item('tail', 'potion', 'Bubbling potion', ['wizard'], ['green', 'brown', 'pink']),
  item('tail', 'beach-ball', 'Beach ball', ['beach'], ['red', 'white', 'blue']),
  item('tail', 'ice-cream', 'Ice-cream cone', ['candy', 'beach'], ['brown', 'pink', 'white']),
  item('tail', 'sand-bucket', 'Bucket and spade', ['beach'], ['blue', 'gold', 'red']),
  item('tail', 'lightning-bolt', 'Lightning bolt', ['rock', 'hero'], ['gold', 'purple']),
  item('tail', 'hero-shield', 'Hero shield', ['hero'], ['red', 'silver', 'blue']),
  item('tail', 'pow-burst', 'Pow! burst', ['hero'], ['orange', 'red', 'white']),

  item('head', 'crown', 'Crown', ['picnic', 'snow'], ['gold', 'red'], ['sparkly']),
  item('head', 'sun-hat', 'Garden-party hat', ['picnic', 'beach'], ['white', 'pink', 'green']),
  item('head', 'top-hat', 'Top hat and monocle', ['picnic', 'detective'], ['black', 'gold', 'purple']),
  item('head', 'flower-crown', 'Flower crown', ['picnic', 'beach'], ['pink', 'white', 'green', 'gold']),
  item('head', 'pirate-hat', 'Pirate hat and eyepatch', ['pirate'], ['black', 'white', 'gold']),
  item('head', 'space-helmet', 'Space helmet', ['pirate'], ['white', 'blue', 'orange']),
  item('head', 'antennae', 'Alien antennae', ['pirate'], ['green', 'purple']),
  item('head', 'space-bandana', 'Star bandana and eyepatch', ['pirate', 'rock'], ['red', 'white', 'black'], ['spotty']),
  item('head', 'snorkel', 'Snorkel and mask', ['mermaid', 'beach'], ['blue', 'orange']),
  item('head', 'seaweed-wig', 'Seaweed wig', ['mermaid'], ['green', 'pink']),
  item('head', 'octopus-hat', 'Octopus hat', ['mermaid'], ['purple', 'white', 'black']),
  item('head', 'coral-crown', 'Coral crown', ['mermaid'], ['orange', 'white'], ['sparkly']),
  item('head', 'deerstalker', 'Deerstalker', ['detective'], ['brown', 'white']),
  item('head', 'fedora', 'Fedora and mustache', ['detective'], ['silver', 'black']),
  item('head', 'rain-hat', 'Rain hat', ['detective'], ['gold', 'blue']),
  item('head', 'mohawk', 'Mohawk and shades', ['rock'], ['pink', 'black']),
  item('head', 'headphones', 'Big headphones', ['rock'], ['red', 'silver', 'black']),
  item('head', 'star-glasses', 'Star glasses', ['rock', 'beach'], ['gold', 'purple'], ['sparkly']),
  item('head', 'lollipop-band', 'Lollipop headband', ['candy'], ['red', 'white', 'green']),
  item('head', 'ice-cream-hat', 'Ice-cream hat', ['candy', 'beach'], ['pink', 'brown', 'red']),
  item('head', 'gumdrop-crown', 'Gumdrop crown', ['picnic', 'candy'], ['white', 'pink', 'green', 'gold']),
  item('head', 'ice-tiara', 'Ice tiara', ['picnic', 'snow'], ['silver', 'blue'], ['sparkly']),
  item('head', 'earmuffs', 'Fluffy earmuffs', ['snow'], ['purple', 'white']),
  item('head', 'bobble-hat', 'Bobble hat', ['snow'], ['blue', 'white'], ['stripy']),
  item('head', 'wizard-hat', 'Wizard hat', ['wizard'], ['purple', 'gold'], ['spotty']),
  item('head', 'owl', 'Owl friend', ['wizard'], ['brown', 'white', 'orange', 'black']),
  item('head', 'scholar-cap', 'Scholar’s cap and glasses', ['wizard'], ['black', 'gold']),
  item('head', 'palm-hat', 'Palm-tree hat', ['beach'], ['green', 'brown', 'gold']),
  item('head', 'hero-mask', 'Hero mask', ['hero'], ['red', 'gold']),
  item('head', 'hero-cowl', 'Hero cowl', ['hero'], ['blue', 'gold', 'white']),
  item('head', 'winged-helmet', 'Winged helmet', ['hero'], ['silver', 'white', 'red']),
];

const byId = new Map(ITEMS.map((i) => [i.id, i]));

export function getItem(id: string): Item {
  const found = byId.get(id);
  if (!found) throw new Error(`No item called ${id}`);
  return found;
}

export const fits = (id: string, theme: ThemeId): boolean => getItem(id).themes.includes(theme);
export const itemsFor = (kind: Kind, theme: ThemeId): Item[] => ITEMS.filter((i) => i.kind === kind && i.themes.includes(theme));
export const itemsAgainst = (kind: Kind, theme: ThemeId): Item[] => ITEMS.filter((i) => i.kind === kind && !i.themes.includes(theme));
/** Everything there is of one kind, in the same order every time. */
export const closet = (kind: Kind): Item[] => ITEMS.filter((i) => i.kind === kind);
