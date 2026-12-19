import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'paint-party',
  name: 'Paint Party',
  version: pkg.version,
  tagline: 'Paint the floor your colour. Most floor when time runs out wins!',
  emoji: '🎨',
  about:
    'Everyone runs around a big floor painting tiles their own colour, and you can paint right over your friends. Dash to grab a stripe in a hurry. Whoever covers the most floor in 90 seconds wins.',
  tags: ['Party', 'Action'],
  colors: ['#ff7ad9', '#6a2bd7'],
  added: '2026-12-16',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  controls: [
    { action: 'Run', keys: 'WASD or arrows', pad: 'Left stick (speed follows the push) or d-pad', touch: 'Drag anywhere (a joystick appears under your finger or pointer)' },
    { action: 'Dash', keys: 'Space or Enter', pad: '✕ (A), R1 (RB) or R2 (RT)', touch: 'Dash! button' },
  ],
};
