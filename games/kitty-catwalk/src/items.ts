import type { Kind } from './parts.ts';

/**
 * Everything the cat can wear. An item's model (`itemModels.ts`) is painted only with the colors
 * listed here, and its `look` flags are what the model shows, so a clue about them is always true
 * of what's on screen.
 */

export const THEMES = ['picnic', 'pirate', 'mermaid'] as const;
export type ThemeId = (typeof THEMES)[number];

export const THEME_NAMES: Record<ThemeId, { name: string; emoji: string }> = {
  picnic: { name: 'Royal picnic', emoji: '👑🧺' },
  pirate: { name: 'Space pirate', emoji: '🚀🏴‍☠️' },
  mermaid: { name: 'Mermaid party', emoji: '🧜‍♀️🎉' },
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
  item('shoe', 'buckle-shoes', 'Buckle shoes', ['picnic'], ['purple', 'gold']),
  item('shoe', 'strawberry-shoes', 'Strawberry shoes', ['picnic'], ['red', 'green', 'white'], ['spotty']),
  item('shoe', 'picnic-sneakers', 'Picnic-blanket sneakers', ['picnic'], ['blue', 'white']),
  item('shoe', 'crystal-slippers', 'Crystal slippers', ['picnic', 'mermaid'], ['pink', 'silver'], ['sparkly']),
  item('shoe', 'pirate-boots', 'Pirate boots', ['pirate'], ['black', 'gold']),
  item('shoe', 'moon-boots', 'Moon boots', ['pirate'], ['silver', 'blue'], ['stripy']),
  item('shoe', 'rocket-boots', 'Rocket boots', ['pirate'], ['red', 'silver', 'orange']),
  item('shoe', 'alien-slippers', 'Alien slippers', ['pirate'], ['green', 'white', 'black']),
  item('shoe', 'flippers', 'Flippers', ['mermaid'], ['orange', 'blue']),
  item('shoe', 'shell-shoes', 'Seashell shoes', ['mermaid'], ['pink', 'white']),
  item('shoe', 'fish-slippers', 'Fish slippers', ['mermaid'], ['blue', 'gold', 'white', 'black'], ['sparkly']),

  item('pants', 'blanket-pants', 'Picnic-blanket pants', ['picnic'], ['red', 'white']),
  item('pants', 'velvet-bloomers', 'Velvet bloomers', ['picnic'], ['purple', 'gold']),
  item('pants', 'cake-pants', 'Frosted cake pants', ['picnic'], ['pink', 'white', 'red'], ['spotty']),
  item('pants', 'royal-stripes', 'Royal stripes', ['picnic'], ['blue', 'gold'], ['stripy']),
  item('pants', 'ragged-pants', 'Ragged pirate pants', ['pirate'], ['black', 'red'], ['stripy']),
  item('pants', 'astronaut-pants', 'Astronaut pants', ['pirate'], ['white', 'orange']),
  item('pants', 'galaxy-pants', 'Galaxy pants', ['pirate'], ['purple', 'silver'], ['sparkly', 'spotty']),
  item('pants', 'robot-pants', 'Robot pants', ['pirate'], ['silver', 'red']),
  item('pants', 'scale-leggings', 'Mermaid-scale leggings', ['mermaid'], ['green', 'blue'], ['sparkly']),
  item('pants', 'seaweed-pants', 'Seaweed pants', ['mermaid'], ['green', 'orange']),
  item('pants', 'bubble-shorts', 'Bubble shorts', ['mermaid'], ['blue', 'white'], ['spotty']),
  item('pants', 'shell-shorts', 'Seashell shorts', ['mermaid'], ['orange', 'pink']),

  item('top', 'royal-robe', 'Royal robe', ['picnic'], ['red', 'white', 'black'], ['spotty']),
  item('top', 'ball-gown-top', 'Ball-gown top', ['picnic'], ['pink', 'gold'], ['sparkly']),
  item('top', 'fancy-vest', 'Fancy vest', ['picnic'], ['green', 'gold', 'white']),
  item('top', 'picnic-shirt', 'Picnic-blanket shirt', ['picnic'], ['blue', 'white']),
  item('top', 'pirate-coat', 'Pirate coat', ['pirate'], ['black', 'gold', 'white']),
  item('top', 'space-suit', 'Space suit', ['pirate'], ['white', 'orange', 'blue']),
  item('top', 'laser-vest', 'Laser vest', ['pirate'], ['purple', 'silver', 'green'], ['sparkly']),
  item('top', 'deckhand-shirt', 'Deckhand shirt', ['pirate'], ['red', 'black'], ['stripy']),
  item('top', 'shell-top', 'Seashell top', ['mermaid'], ['purple', 'pink']),
  item('top', 'scale-vest', 'Mermaid-scale vest', ['mermaid'], ['blue', 'green'], ['sparkly']),
  item('top', 'coral-jacket', 'Coral jacket', ['mermaid'], ['orange', 'white']),
  item('top', 'pearl-top', 'Pearl party top', ['picnic', 'mermaid'], ['white', 'silver'], ['sparkly']),

  item('tail', 'satin-bow', 'Satin bow', ['picnic'], ['purple', 'gold']),
  item('tail', 'picnic-basket', 'Picnic basket', ['picnic'], ['brown', 'red', 'white']),
  item('tail', 'cupcake', 'Cupcake', ['picnic'], ['pink', 'white', 'red']),
  item('tail', 'rose-garland', 'Rose garland', ['picnic'], ['red', 'green']),
  item('tail', 'pirate-flag', 'Pirate flag', ['pirate'], ['black', 'white']),
  item('tail', 'rocket', 'Rocket', ['pirate'], ['silver', 'red', 'orange']),
  item('tail', 'ringed-planet', 'Ringed planet', ['pirate'], ['orange', 'gold'], ['stripy']),
  item('tail', 'little-ufo', 'Little flying saucer', ['pirate'], ['silver', 'green', 'pink']),
  item('tail', 'mermaid-fin', 'Mermaid fin', ['mermaid'], ['green', 'blue'], ['sparkly']),
  item('tail', 'starfish', 'Starfish', ['mermaid'], ['orange', 'white'], ['spotty']),
  item('tail', 'jellyfish', 'Jellyfish', ['mermaid'], ['purple', 'pink']),
  item('tail', 'tail-shell', 'Big seashell', ['mermaid'], ['pink', 'gold']),

  item('head', 'crown', 'Crown', ['picnic'], ['gold', 'red'], ['sparkly']),
  item('head', 'sun-hat', 'Garden-party hat', ['picnic'], ['white', 'pink', 'green']),
  item('head', 'top-hat', 'Top hat and monocle', ['picnic'], ['black', 'gold', 'purple']),
  item('head', 'flower-crown', 'Flower crown', ['picnic'], ['pink', 'white', 'green', 'gold']),
  item('head', 'pirate-hat', 'Pirate hat and eyepatch', ['pirate'], ['black', 'white', 'gold']),
  item('head', 'space-helmet', 'Space helmet', ['pirate'], ['white', 'blue', 'orange']),
  item('head', 'antennae', 'Alien antennae', ['pirate'], ['green', 'purple']),
  item('head', 'space-bandana', 'Star bandana and eyepatch', ['pirate'], ['red', 'white', 'black'], ['spotty']),
  item('head', 'snorkel', 'Snorkel and mask', ['mermaid'], ['blue', 'orange']),
  item('head', 'seaweed-wig', 'Seaweed wig', ['mermaid'], ['green', 'pink']),
  item('head', 'octopus-hat', 'Octopus hat', ['mermaid'], ['purple', 'white', 'black']),
  item('head', 'coral-crown', 'Coral crown', ['mermaid'], ['orange', 'white'], ['sparkly']),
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
