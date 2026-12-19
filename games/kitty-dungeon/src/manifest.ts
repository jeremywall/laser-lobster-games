import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'kitty-dungeon',
  name: 'Itty Bitty Kitty Dungeon',
  version: pkg.version,
  tagline: 'Find the way out of a dark maze. Watch out for the monsters… they’re kittens!',
  emoji: '🐱',
  about:
    'Everyone explores the same dark maze by lantern light. Something roars around the corner… but it’s only a kitten! The first one out wins.',
  tags: ['Adventure', 'Spooky'],
  colors: ['#7a5cff', '#1c1240'],
  added: '2026-12-14',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  controls: [
    { action: 'Walk forward and back', keys: '↑ and ↓, or W and S', pad: 'Left stick up and down, or d-pad ↑ and ↓', touch: 'Drag anywhere (a joystick appears under your finger or pointer), up and down' },
    { action: 'Turn', keys: '← and →, or A and D', pad: 'Left stick or right stick side to side, or d-pad ← and →', touch: 'The same joystick, side to side (gentle near the middle)' },
    { action: 'Make your lantern glow', keys: 'Space or Enter', pad: '✕ (A)', touch: 'Glow! button' },
  ],
};
