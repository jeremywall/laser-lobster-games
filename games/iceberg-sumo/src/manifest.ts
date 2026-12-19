import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'iceberg-sumo',
  name: 'Iceberg Sumo',
  version: pkg.version,
  tagline: 'Slide around a shrinking iceberg and shove everyone else into the sea.',
  emoji: '🧊',
  about:
    'Everyone slips and slides on an iceberg that melts smaller and smaller. Hold the button to charge up a shove, then let go to lunge and bump friends into the water. Last lobster on the ice wins the round, and the first to win 3 rounds wins the game.',
  tags: ['Action', 'Party'],
  colors: ['#bdf2ff', '#1d5d9b'],
  added: '2026-12-16',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Archived: only on the beta site.
  testOnly: true,
  controls: [
    { action: 'Slide', keys: 'WASD or arrows', touch: 'Drag anywhere (a joystick appears under your finger or pointer)' },
    { action: 'Charge a shove, then let go to shove', keys: 'Space or Enter (hold, then let go)', touch: 'Shove! button (hold, then let go)' },
  ],
};
