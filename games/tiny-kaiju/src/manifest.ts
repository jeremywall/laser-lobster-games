import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'tiny-kaiju',
  name: 'Tiny Kaiju',
  version: pkg.version,
  tagline: 'Smash up the model town in the basement, and freeze like a toy when Dad looks in!',
  emoji: '🦖',
  about:
    'You’re giant monsters, but only about knee-high to a real person. Pick a lizard, a crab or a hamster and smash up the model town on the big table in the basement. Every building comes apart floor by floor, and whoever brings it down gets the biggest share of the points. Fell the water tower or the church steeple the right way and it flattens whatever it lands on. Knock your rivals over, into a building or right off the table. But listen for footsteps on the stairs! When Dad opens the door, freeze and look like a toy. Anyone he sees moving goes in the toy box and loses 3 points. There are three rounds of 90 seconds, each in a new village, and the most points wins.',
  tags: ['Party', 'Action'],
  colors: ['#ffb84d', '#2f7d6b'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Hop', keys: 'Space', pad: '✕ (A)', touch: 'Hop button' },
    { action: 'Smash (the way you’re facing)', keys: 'F, or click', pad: 'R2 (RT) or R1 (RB)', touch: 'Smash button' },
    { action: 'Pick your monster (before the first round)', keys: 'A and D, or left and right arrows', pad: 'Left stick or d-pad, left and right', touch: 'Tap or click one' },
  ],
};
