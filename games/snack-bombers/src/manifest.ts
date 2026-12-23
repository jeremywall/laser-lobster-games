import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'snack-bombers',
  name: 'Snack Bombers',
  version: pkg.version,
  tagline: 'You’re a greedy seagull over a packed beach. Swoop, steal, and get the snacks home, or drop them on somebody’s head!',
  emoji: '🍟',
  about:
    'Everyone’s a seagull, and the beach is full of lunch. You’re always gliding: steer, flap to go up and dive to swoop down. Fly low through a snack and you snatch it by itself, right out of somebody’s hand. Then race it home to your nest on the pier. Fries are 1 point and weigh nothing. A watermelon is 4 and a whole pizza is 5, but they make you slow, low and wobbly. Or drop it on somebody: every person and umbrella you splat is a point, and a gull tumbles and loses their snack. Hot dogs bounce, pizzas fly like frisbees, and a ring on the sand shows where yours will land. You can knock a gull’s snack loose by diving onto them too, or sit in their nest to rob it. Watch out for the kid with the water gun, the jumping dog, and granny and her umbrella. In the last 15 seconds of each round, everything you bring home counts double. The most points over 3 or 5 rounds wins. You can’t crash, and nobody’s ever knocked out.',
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
    { action: 'Drop your snack on somebody (a ring shows where it will land)', keys: 'F', pad: '□ (X)', touch: 'Drop button, which shows what you have (tap or click it)' },
    { action: 'Rob a nest', keys: 'By itself, when you fly into someone else’s with nothing in your beak. Space takes off', pad: 'By itself, when you fly into someone else’s with nothing in your beak. ✕ (A) takes off', touch: 'By itself, when you fly into someone else’s with nothing in your beak. Flap takes off' },
  ],
};
