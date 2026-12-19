import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'turd-toss',
  name: 'Turd Toss',
  version: pkg.version,
  tagline: 'Apes in the jungle fling poop at each other. Last ape standing wins!',
  emoji: '🐵',
  about:
    'Be a monkey in the jungle and fling poop at the other apes! You can only throw one at a time, so wait for a fresh one. Grab power-ups, and stay inside the shrinking circle, because a big storm is coming.',
  tags: ['Party', 'Action'],
  colors: ['#7bd957', '#14532d'],
  added: '2026-12-15',
  minPlayers: 2,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Archived: only on the beta site.
  testOnly: true,
  controls: [
    { action: 'Walk forward and back', keys: 'W and S, or ↑ and ↓', touch: 'Drag anywhere (a joystick appears under your finger or pointer), up and down' },
    { action: 'Turn', keys: 'A and D, or ← and →', touch: 'The same joystick, side to side' },
    { action: 'Throw', keys: 'Space', touch: '💩 Toss! button' },
  ],
};
