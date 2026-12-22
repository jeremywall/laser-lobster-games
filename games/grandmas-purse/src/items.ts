/** The things you can be, and what Grandma can say about them. */

export type ItemKind = 'mint' | 'coin' | 'button' | 'keys' | 'lipstick' | 'gum';
export type Trait = 'round' | 'shiny' | 'jingles' | 'sweet' | 'smells' | 'pink' | 'holes';

export interface Item {
  name: string;
  /** Exactly three. No two items have the same three, so three clues always mean one kind of item. */
  traits: readonly [Trait, Trait, Trait];
  /** How it gets about, for the card before a round. */
  moves: string;
}

/** Most traits are shared by three items and the rest by two, so the first clue never gives it away. */
export const ITEMS: Record<ItemKind, Item> = {
  mint: { name: 'Mint', traits: ['round', 'sweet', 'smells'], moves: 'Light and quick' },
  coin: { name: 'Coin', traits: ['round', 'shiny', 'jingles'], moves: 'Rolls fast, turns wide' },
  button: { name: 'Button', traits: ['round', 'pink', 'holes'], moves: 'Slides, and hops high' },
  keys: { name: 'Keys', traits: ['shiny', 'jingles', 'holes'], moves: 'Heavy and hard to shove' },
  lipstick: { name: 'Lipstick', traits: ['shiny', 'pink', 'smells'], moves: 'Topples along in lurches' },
  gum: { name: 'Gum', traits: ['sweet', 'pink', 'smells'], moves: 'Stops dead and stays put' },
};
export const KINDS = Object.keys(ITEMS) as ItemKind[];

export const TRAITS: Record<Trait, { name: string; clue: string }> = {
  round: { name: 'Round', clue: 'It’s round' },
  shiny: { name: 'Shiny', clue: 'It’s shiny' },
  jingles: { name: 'Jingles', clue: 'It jingles' },
  sweet: { name: 'Sweet', clue: 'It’s sweet' },
  smells: { name: 'Smells nice', clue: 'It smells nice' },
  pink: { name: 'Pink', clue: 'It’s pink' },
  holes: { name: 'Has holes', clue: 'It has holes' },
};

/** Whether an item has every trait in a list of clues. */
export const fits = (kind: ItemKind, clues: readonly Trait[]) => clues.every((c) => ITEMS[kind].traits.includes(c));
