/** The things you can be, what Grandma can say about them, and the trick each one does. */

export type ItemKind =
  | 'mint' | 'coin' | 'button' | 'keys' | 'lipstick' | 'gum'
  | 'tissues' | 'coupon' | 'pen' | 'hairpin' | 'glasses' | 'perfume';
export type Trait = 'round' | 'shiny' | 'jingles' | 'sweet' | 'smells' | 'pink' | 'holes' | 'paper' | 'thin' | 'clear' | 'bends';

export interface Item {
  name: string;
  /** "You're a mint!" */
  youre: string;
  /** "She wanted the mint!" */
  wanted: string;
  /** Exactly three. No two items have the same three, so three clues always mean one kind of item. */
  traits: readonly [Trait, Trait, Trait];
  /** How it gets about, for the card before a round. */
  moves: string;
  /** What its trick button does. The icon goes on the button. */
  trick: { name: string; icon: string; does: string };
}

/** Every trait is shared by at least two items, so one clue never gives it away. */
export const ITEMS: Record<ItemKind, Item> = {
  mint: {
    name: 'Mint', youre: 'a mint', wanted: 'the mint', traits: ['round', 'sweet', 'smells'], moves: 'Light and quick',
    trick: { name: 'Fresh blast', icon: '💨', does: 'Blows everyone close by back' },
  },
  coin: {
    name: 'Coin', youre: 'a coin', wanted: 'the coin', traits: ['round', 'shiny', 'jingles'], moves: 'Rolls fast, turns wide',
    trick: { name: 'Speedy roll', icon: '⚡', does: 'Rolls fast and knocks people over' },
  },
  button: {
    name: 'Button', youre: 'a button', wanted: 'the button', traits: ['round', 'pink', 'holes'], moves: 'Slides, and hops high',
    trick: { name: 'Big bounce', icon: '⬆️', does: 'Bounces too high for her hand to catch' },
  },
  keys: {
    name: 'Keys', youre: 'the keys', wanted: 'her keys', traits: ['shiny', 'jingles', 'holes'], moves: 'Heavy and hard to shove',
    trick: { name: 'Loud jingle', icon: '🔔', does: 'Makes everyone close by freeze' },
  },
  lipstick: {
    name: 'Lipstick', youre: 'a lipstick', wanted: 'the lipstick', traits: ['shiny', 'pink', 'smells'], moves: 'Topples along in lurches',
    trick: { name: 'Slippery streak', icon: '💄', does: 'Speeds off, leaving a slippery streak' },
  },
  gum: {
    name: 'Gum', youre: 'a stick of gum', wanted: 'the gum', traits: ['sweet', 'pink', 'smells'], moves: 'Stops dead and stays put',
    trick: { name: 'Sticky', icon: '🧲', does: 'Sticks to a rival and drags them along' },
  },
  tissues: {
    name: 'Tissues', youre: 'a pack of tissues', wanted: 'the tissues', traits: ['paper', 'bends', 'clear'], moves: 'Soft, light and easy to steer',
    trick: { name: 'Hide', icon: '👻', does: 'Pops out a tissue that hides you and stops a shove' },
  },
  coupon: {
    name: 'Coupon', youre: 'a coupon', wanted: 'the coupon', traits: ['paper', 'bends', 'pink'], moves: 'Flutters, and easy to shove',
    trick: { name: 'Float', icon: '🪂', does: 'Hops, then glides down slowly' },
  },
  pen: {
    name: 'Pen', youre: 'a pen', wanted: 'the pen', traits: ['thin', 'clear', 'pink'], moves: 'Glides fast and far',
    trick: { name: 'Ink blot', icon: '💧', does: 'Squirts ink that slows people down' },
  },
  hairpin: {
    name: 'Hairpin', youre: 'a hairpin', wanted: 'the hairpin', traits: ['thin', 'shiny', 'bends'], moves: 'Springs along in little bounds',
    trick: { name: 'Long jump', icon: '🦘', does: 'Springs a long way forward' },
  },
  glasses: {
    name: 'Glasses', youre: 'the reading glasses', wanted: 'her reading glasses', traits: ['round', 'shiny', 'clear'], moves: 'Scuttle, and turn sharply',
    trick: { name: 'Peek', icon: '👀', does: 'Shows where her hand will go next' },
  },
  perfume: {
    name: 'Perfume', youre: 'a bottle of perfume', wanted: 'the perfume', traits: ['round', 'smells', 'clear'], moves: 'Heavy, and waddles along',
    trick: { name: 'Spray', icon: '☁️', does: 'Sprays a cloud that’s hard to see through' },
  },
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
  paper: { name: 'Paper', clue: 'It’s made of paper' },
  thin: { name: 'Long, thin', clue: 'It’s long and thin' },
  clear: { name: 'See-through', clue: 'It’s see-through' },
  bends: { name: 'Bends', clue: 'It bends' },
};

/** Whether an item has every trait in a list of clues. */
export const fits = (kind: ItemKind, clues: readonly Trait[]) => clues.every((c) => ITEMS[kind].traits.includes(c));
/** How many traits two items share. */
export const alike = (a: ItemKind, b: ItemKind) => ITEMS[a].traits.filter((t) => ITEMS[b].traits.includes(t)).length;
