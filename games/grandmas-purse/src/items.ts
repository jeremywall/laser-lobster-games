/** The things you can be, what Grandma can say about them, and the trick each one does. */

export type ItemKind =
  | 'mint' | 'coin' | 'button' | 'keys' | 'lipstick' | 'gum'
  | 'tissues' | 'coupon' | 'pen' | 'hairpin' | 'glasses' | 'perfume'
  | 'goldfish' | 'grandpa' | 'purse' | 'sandwich' | 'dentures' | 'phone';
export type Trait =
  | 'round' | 'shiny' | 'jingles' | 'sweet' | 'smells' | 'pink' | 'holes' | 'paper' | 'thin' | 'clear' | 'bends'
  | 'alive' | 'stinks' | 'married' | 'old' | 'bites';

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
  /** What Grandma says when she wanted it, and gets it. */
  hooray: string;
}

/** Every trait is shared by at least two items, so one clue never gives it away. */
export const ITEMS: Record<ItemKind, Item> = {
  mint: {
    name: 'Mint', youre: 'a mint', wanted: 'the mint', traits: ['round', 'sweet', 'smells'], moves: 'Light and quick',
    trick: { name: 'Fresh blast', icon: '💨', does: 'Blows everyone close by back' },
    hooray: 'Fresh breath at last!',
  },
  coin: {
    name: 'Coin', youre: 'a coin', wanted: 'the coin', traits: ['round', 'shiny', 'jingles'], moves: 'Rolls fast, turns wide',
    trick: { name: 'Speedy roll', icon: '⚡', does: 'Rolls fast and knocks people over' },
    hooray: 'That’ll do for the parking!',
  },
  button: {
    name: 'Button', youre: 'a button', wanted: 'the button', traits: ['round', 'pink', 'holes'], moves: 'Slides, and hops high',
    trick: { name: 'Big bounce', icon: '⬆️', does: 'Bounces too high for her hand to catch' },
    hooray: 'That’s my cardigan’s button!',
  },
  keys: {
    name: 'Keys', youre: 'the keys', wanted: 'her keys', traits: ['shiny', 'jingles', 'holes'], moves: 'Heavy and hard to shove',
    trick: { name: 'Loud jingle', icon: '🔔', does: 'Makes everyone close by freeze' },
    hooray: 'Now, where did I park?',
  },
  lipstick: {
    name: 'Lipstick', youre: 'a lipstick', wanted: 'the lipstick', traits: ['shiny', 'pink', 'smells'], moves: 'Topples along in lurches',
    trick: { name: 'Slippery streak', icon: '💄', does: 'Speeds off, leaving a slippery streak' },
    hooray: 'Gorgeous, darling!',
  },
  gum: {
    name: 'Gum', youre: 'a stick of gum', wanted: 'the gum', traits: ['sweet', 'pink', 'smells'], moves: 'Stops dead and stays put',
    trick: { name: 'Sticky', icon: '🧲', does: 'Sticks to a rival and drags them along' },
    hooray: 'Don’t tell my dentist!',
  },
  tissues: {
    name: 'Tissues', youre: 'a pack of tissues', wanted: 'the tissues', traits: ['paper', 'bends', 'clear'], moves: 'Soft, light and easy to steer',
    trick: { name: 'Hide', icon: '👻', does: 'Pops out a tissue that hides you and stops a shove' },
    hooray: 'Ah… ah… ACHOO!',
  },
  coupon: {
    name: 'Coupon', youre: 'a coupon', wanted: 'the coupon', traits: ['paper', 'bends', 'pink'], moves: 'Flutters, and easy to shove',
    trick: { name: 'Float', icon: '🪂', does: 'Hops, then glides down slowly' },
    hooray: 'It’s still good, I’m sure!',
  },
  pen: {
    name: 'Pen', youre: 'a pen', wanted: 'the pen', traits: ['thin', 'clear', 'pink'], moves: 'Glides fast and far',
    trick: { name: 'Ink blot', icon: '💧', does: 'Squirts ink that slows people down' },
    hooray: 'Time for my crossword!',
  },
  hairpin: {
    name: 'Hairpin', youre: 'a hairpin', wanted: 'the hairpin', traits: ['thin', 'shiny', 'bends'], moves: 'Springs along in little bounds',
    trick: { name: 'Long jump', icon: '🦘', does: 'Springs a long way forward' },
    hooray: 'That’ll hold it all up!',
  },
  glasses: {
    name: 'Glasses', youre: 'the reading glasses', wanted: 'her reading glasses', traits: ['round', 'shiny', 'clear'], moves: 'Scuttle, and turn sharply',
    trick: { name: 'Peek', icon: '👀', does: 'Shows where her hand will go next' },
    hooray: 'Oh, so that’s what you look like!',
  },
  perfume: {
    name: 'Perfume', youre: 'a bottle of perfume', wanted: 'the perfume', traits: ['round', 'smells', 'clear'], moves: 'Heavy, and waddles along',
    trick: { name: 'Spray', icon: '☁️', does: 'Sprays a cloud that’s hard to see through' },
    hooray: 'Ooh la la!',
  },
  goldfish: {
    name: 'Goldfish', youre: 'a goldfish in a bag', wanted: 'her goldfish', traits: ['alive', 'clear', 'stinks'], moves: 'Sloshes about, and is slow to turn',
    trick: { name: 'Splash', icon: '💦', does: 'Washes everyone back and leaves a slippery puddle' },
    hooray: 'There you are, Bubbles!',
  },
  grandpa: {
    name: 'Tiny Grandpa', youre: 'Tiny Grandpa', wanted: 'Tiny Grandpa', traits: ['alive', 'married', 'old'], moves: 'Walks on two legs, and stops dead',
    trick: { name: 'Shoo!', icon: '👋', does: 'Shakes his cane at anyone who comes close' },
    hooray: 'So that’s where you went, dear!',
  },
  purse: {
    name: 'Smaller purse', youre: 'a smaller purse', wanted: 'her other purse', traits: ['bites', 'pink', 'jingles'], moves: 'Waddles, and is hard to shove',
    trick: { name: 'Gulp', icon: '👄', does: 'Swallows a rival, then spits them out in front' },
    hooray: 'That’s where I put my spare!',
  },
  sandwich: {
    name: 'Old sandwich', youre: 'a sandwich from 1987', wanted: 'her sandwich from 1987', traits: ['alive', 'old', 'stinks'], moves: 'Flops along, dropping crumbs',
    trick: { name: 'Big stink', icon: '🤢', does: 'Leaves a smell that drives everyone out' },
    hooray: 'Mmm, still good!',
  },
  dentures: {
    name: 'Dentures', youre: 'Grandpa’s dentures', wanted: 'Grandpa’s dentures', traits: ['bites', 'married', 'pink'], moves: 'Chatter along in quick bites',
    trick: { name: 'Nip', icon: '🦷', does: 'Chatters off fast, and makes anyone it nips jump' },
    hooray: 'Grandpa’s been mumbling for days!',
  },
  phone: {
    name: 'Old phone', youre: 'a very old phone', wanted: 'her very old phone', traits: ['old', 'jingles', 'holes'], moves: 'Shuffles along, and is hard to shove',
    trick: { name: 'Ring ring!', icon: '☎️', does: 'Shuffles off by itself, so loud that nobody near can shove or do tricks' },
    hooray: 'Hello? HELLO? Who is this?',
  },
};
export const KINDS = Object.keys(ITEMS) as ItemKind[];
/** The ones that creep in as the game goes on (see deal.ts), and the ones it starts with. */
export const WEIRD: readonly ItemKind[] = ['goldfish', 'grandpa', 'purse', 'sandwich', 'dentures', 'phone'];
export const ORDINARY: readonly ItemKind[] = KINDS.filter((k) => !WEIRD.includes(k));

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
  alive: { name: 'Alive', clue: 'It shouldn’t be alive' },
  stinks: { name: 'Stinks', clue: 'It stinks!' },
  // Grandpa's teeth came with him.
  married: { name: 'Married her', clue: 'I married it' },
  old: { name: 'Very old', clue: 'It’s older than me' },
  bites: { name: 'Bites', clue: 'It bites!' },
};

/** Whether an item has every trait in a list of clues. */
export const fits = (kind: ItemKind, clues: readonly Trait[]) => clues.every((c) => ITEMS[kind].traits.includes(c));
/** How many traits two items share. */
export const alike = (a: ItemKind, b: ItemKind) => ITEMS[a].traits.filter((t) => ITEMS[b].traits.includes(t)).length;
