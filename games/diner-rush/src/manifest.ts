import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'diner-rush',
  name: 'Diner Rush',
  version: pkg.version,
  tagline: 'Cook burgers, fries and shakes together before the customers give up!',
  emoji: '🍔',
  about:
    'Everyone works the same diner kitchen against the clock. Grab ingredients, chop them, cook them (without burning them!), plate them up and send them out the window before each ticket runs out. Tips for speed, stars for the team. Three kitchens, from easy to wild.',
  tags: ['Party', 'Action'],
  colors: ['#ff5a5f', '#2a9d8f'],
  added: '2026-12-20',
  minPlayers: 1,
  maxPlayers: 4,
  bots: true,
  sound: true,
  // Beta only for now: only on the beta site.
  testOnly: true,
  options: [
    {
      key: 'kitchen',
      label: 'Kitchen',
      choices: [
        { value: 'corner', label: 'Corner Diner (easy)' },
        { value: 'split', label: 'Split Counter' },
        { value: 'spread', label: 'Spread Out (hard)' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'Arrows or WASD', pad: 'Left stick or d-pad', touch: 'Drag anywhere (a joystick appears under your finger or pointer)' },
    { action: 'Pick up / put down', keys: 'Space or J', pad: '✕ (A) or R1 (RB)', touch: 'Grab button' },
    { action: 'Use: chop, wash, spray (hold)', keys: 'Enter or K (hold)', pad: '□ (X) or R2 (RT) (hold)', touch: 'Use button (hold)' },
  ],
};
