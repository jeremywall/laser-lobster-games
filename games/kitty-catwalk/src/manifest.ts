import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'kitty-catwalk',
  name: 'Kitty Catwalk',
  version: pkg.version,
  tagline: 'Dress one fabulous cat together, without seeing what the others pick!',
  emoji: '😻',
  about:
    'A fashion show for one very stylish cat, and everyone is on the same team. Each round has a silly theme, such as a royal picnic, and each player dresses different parts of the same cat: a paw, the tail, the pants, the hat. Nobody sees what the others pick! The cat has a secret outfit in mind, and one short clue is all you get. Then the lights go up, and out struts your cat in everything you chose, odd shoes and all. You score 3 points for each thing that matches the secret outfit and 1 for anything else that fits the theme. After five rounds the team gets a star rating to beat next time. Play alone and you dress the whole cat yourself.',
  tags: ['Party', 'Quick'],
  colors: ['#ff8fcb', '#5b1a78'],
  added: '2026-12-30',
  minPlayers: 1,
  maxPlayers: 8,
  coop: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  controls: [
    { action: 'Look through the items', keys: 'Arrows or WASD', pad: 'D-pad or left stick', touch: 'Just look: they’re all on screen' },
    { action: 'Try an item on', keys: 'Enter or Space', pad: '✕ (A)', touch: 'Tap or click its picture' },
    { action: 'Go to another of your parts', keys: 'Q and E, or up to the row of parts, then left and right', pad: 'L1 (LB) and R1 (RB), or up to the row of parts', touch: 'Tap or click the part' },
    { action: 'Say you’re done', keys: 'Down to Done!, then Enter or Space', pad: 'Down to Done!, then ✕ (A)', touch: 'Done! button' },
  ],
};
