import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'yesterdays-ghost',
  name: 'Yesterday’s Ghost',
  version: pkg.version,
  tagline: 'Grab treasure in a haunted house, and dodge the ghosts of everyone’s earlier runs!',
  emoji: '👻',
  about:
    'A 30-second treasure grab in a haunted house, played again and again in one night. Pick up treasure and carry it back to your own door: up to three pieces at once, but each one slows you down. Then the night rewinds, and everyone’s earlier runs come back as ghosts that do exactly what they did before. A rival’s ghost knocks you down and you drop everything, while your own float right through you. Dash into a living rival to knock a piece loose. The house is full of tricks: levers open trapdoors, ropes drop chandeliers, bookcases hide secret passages and switches put out the lights, and ghosts set them all off again. There are four mansions, picked at random, and bigger ones for bigger games. In the middle is a vault of crowns that only opens while someone, or their ghost, is on each of its two floor plates. The last round is worth double, and the most points wins. Bots fill in when there aren’t many of you.',
  tags: ['Party', 'Action'],
  colors: ['#8f7bff', '#1a1440'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'rounds', label: 'Rounds', choices: [{ value: '5', label: '5 rounds' }, { value: '3', label: '3 rounds' }] },
  ],
  testOptions: [
    {
      key: 'mansion', label: 'Mansion', choices: [
        { value: 'any', label: 'A random one, by how many play' },
        { value: 'creaky', label: 'Creaky Manor (small)' },
        { value: 'cobweb', label: 'Cobweb Lodge (small)' },
        { value: 'batwing', label: 'Batwing Hall (big)' },
        { value: 'midnight', label: 'Midnight Towers (big)' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Dash (the way you’re moving)', keys: 'Space, or click', pad: '✕ (A) or R2 (RT)', touch: 'Dash button' },
    { action: 'Use what you’re next to (a lever, rope, bookcase or light switch)', keys: 'E', pad: '□ (X)', touch: 'Use button' },
  ],
};
