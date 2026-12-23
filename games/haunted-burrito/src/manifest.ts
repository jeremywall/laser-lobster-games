import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'haunted-burrito',
  name: 'Haunted Burrito',
  version: pkg.version,
  tagline: 'Stay inside the burrito while somebody eats it. Get eaten, and you come back to haunt it!',
  emoji: '🌯',
  about:
    'You’re an ingredient inside a burrito that somebody is eating: a bean, cheese, avocado, jalapeño, tomato, rice, lettuce or a mysterious raisin, each with its own trick. Glowing tooth marks show what the next bite takes, and the whole burrito tips toward the mouth. Scramble away, or hold on tight before your grip gets tired. Slide out of the end and you’ve got two seconds to climb back in. In between, hot sauce pours in, the hands squeeze, or the whole thing’s turned over. It might even be dropped on the floor, and then you’ve got five seconds to climb back in! Partway through, the eater turns it around and starts on the other end. After the burrito comes a taco, and then a sub. Get eaten and you’re a ghost who nudges and chills whoever’s left. Outlast the others to score, and be the last one in the burrito for a bonus.',
  tags: ['Party', 'Action'],
  colors: ['#ffc45c', '#6a3bb0'],
  added: '2026-12-23',
  minPlayers: 2,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'rounds', label: 'Rounds', choices: [{ value: '3', label: '3 rounds (about 5 minutes)' }, { value: '5', label: '5 rounds' }] },
  ],
  controls: [
    { action: 'Pick your ingredient (before each round)', keys: 'A and D, or ← and →', pad: 'Left stick or d-pad, ← and →', touch: 'Tap or click one' },
    { action: 'Say you’re ready (before each round)', keys: 'Space', pad: '✕ (A)', touch: 'Ready! button' },
    { action: 'Move (a ghost floats in any direction)', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push) or d-pad', touch: 'Drag anywhere (a joystick appears where you touch)' },
    { action: 'Hop, climb back in, or hop back in off the floor', keys: 'Space', pad: '✕ (A)', touch: 'Hop button' },
    { action: 'Grab the tortilla, and whoever’s right in front of you (hold)', keys: 'F, or hold the left mouse button', pad: 'R2 (RT) or R1 (RB)', touch: 'Grab button' },
    { action: 'Your ingredient’s trick (then it needs several seconds)', keys: 'E', pad: '□ (X)', touch: 'Trick button (named after the trick, above Hop or beside it)' },
    { action: 'Shake off someone who’s grabbed you', keys: 'Wiggle left and right', pad: 'Wiggle left and right', touch: 'Wiggle the joystick left and right' },
    { action: 'Ghost: nudge', keys: 'F, or the left mouse button', pad: 'R2 (RT) or R1 (RB)', touch: 'Nudge button (the Grab button changes its name)' },
    { action: 'Ghost: chill someone, so their grip tires faster', keys: 'E', pad: '□ (X)', touch: 'Chill button (the Trick button changes its name)' },
  ],
};
