import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'snack-bombers',
  name: 'Snack Bombers',
  version: pkg.version,
  tagline: 'You’re a greedy seagull over a packed beach. Swoop, steal, and get the snacks home to your nest!',
  emoji: '🍟',
  about:
    'Everyone’s a seagull, and the beach is full of lunch. You’re always gliding: steer, flap to go up and dive to swoop down. Fly low through a snack and you snatch it by itself, right out of somebody’s hand. Then race it home to your nest on the pier. Fries are 1 point and weigh nothing. A watermelon is 4 and a whole pizza is 5, but they make you slow, low and wobbly. Dive onto another gull from above and they tumble and drop their snack, and anyone can grab it. In the last 15 seconds of each round, everything you bring home counts double. The most points over 3 or 5 rounds wins. You can’t crash, and nobody’s ever knocked out.',
  tags: ['Action', 'Party'],
  colors: ['#ffd35c', '#1c8fc4'],
  added: '2026-12-23',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'rounds', label: 'Rounds', choices: [{ value: '3', label: '3 rounds (about 6 minutes)' }, { value: '5', label: '5 rounds (about 9 minutes)' }] },
  ],
  controls: [
    { action: 'Pick your hat (before the first round)', keys: 'F (the next one)', pad: '□ (X) (the next one)', touch: 'Tap or click one' },
    { action: 'Turn', keys: 'A and D, or ← and →', pad: 'Left stick, or d-pad ← and →', touch: 'Left-half thumb joystick (appears where you touch), side to side' },
    { action: 'Speed up, or slow down for a tighter turn', keys: 'W and S, or ↑ and ↓', pad: 'Left stick, or d-pad ↑ and ↓', touch: 'Thumb joystick, up and down' },
    { action: 'Flap up (hold to keep climbing)', keys: 'Space', pad: '✕ (A)', touch: 'Flap button' },
    { action: 'Dive (hold)', keys: 'Shift', pad: 'R2 (RT)', touch: 'Dive button' },
    { action: 'Steal a snack', keys: 'By itself, when you fly low through one', pad: 'By itself, when you fly low through one', touch: 'By itself, when you fly low through one' },
    { action: 'Drop your snack', keys: 'F', pad: '□ (X)', touch: 'Drop button, which shows what you have (tap or click it)' },
  ],
};
