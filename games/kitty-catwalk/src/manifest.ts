import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'kitty-catwalk',
  name: 'Kitty Catwalk',
  version: pkg.version,
  tagline: 'Dress up fabulous cats for a silly theme, as one team or in a style contest!',
  emoji: '😻',
  about:
    'A fashion show for very stylish cats, with a silly theme each round, such as royal picnic, candy kingdom or rainy day detective. In Mystery Makeover everyone is on the same team, and each player dresses different parts of the same cat: a paw, the tail, the pants, the hat. Nobody sees what the others pick! The cat has a secret outfit in mind, and one short clue is all you get. You score 3 points for each thing that matches it and 1 for anything else that fits the theme, for a star rating to beat next time, and silly titles such as Fashion Cat-astrophe. In a Style Contest, for 3 or more, you dress a whole cat of your own, fur and all. Every cat struts down the runway without saying whose it is, then you vote for your favorite, but not your own. The most votes after five rounds wins, and everyone ends with a silly title of their own.',
  tags: ['Party', 'Quick'],
  colors: ['#ff8fcb', '#5b1a78'],
  added: '2026-12-30',
  minPlayers: 1,
  maxPlayers: 8,
  coop: true,
  sound: true,
  options: [
    {
      key: 'mode', label: 'Mode', choices: [
        { value: 'mystery', label: 'Mystery Makeover' },
        // With 2 there'd be only one cat to vote for.
        { value: 'style', label: 'Style Contest', minPlayers: 3 },
      ],
    },
  ],
  // New: only on the beta site until it's been played.
  testOnly: true,
  controls: [
    { action: 'Look through the items', keys: 'Arrows or WASD', pad: 'D-pad or left stick', touch: 'Just look: they’re all on screen' },
    { action: 'Try an item on', keys: 'Enter or Space', pad: '✕ (A)', touch: 'Tap or click its picture' },
    { action: 'Go to another part', keys: 'Q and E, or up to the row of parts, then left and right', pad: 'L1 (LB) and R1 (RB), or up to the row of parts', touch: 'Tap or click the part' },
    { action: 'Say you’re done', keys: 'Down to Done!, then Enter or Space', pad: 'Down to Done!, then ✕ (A)', touch: 'Done! button' },
    { action: 'Style Contest: go to the next empty part', keys: 'Down to Next, then Enter or Space', pad: 'Down to Next, then ✕ (A)', touch: 'Next button' },
    { action: 'Style Contest: change your cat’s fur', keys: 'Q or E to 🎨, then choose like an item', pad: 'L1 (LB) or R1 (RB) to 🎨, then choose like an item', touch: 'Tap or click 🎨, then a picture' },
    { action: 'Style Contest: vote for a cat', keys: 'Arrows or WASD, then Enter or Space', pad: 'D-pad or left stick, then ✕ (A)', touch: 'Tap or click its picture' },
  ],
};
