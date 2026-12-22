import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'yesterdays-ghost',
  name: 'Yesterday’s Ghost',
  version: pkg.version,
  tagline: 'Grab treasure in a haunted house, and dodge the ghosts of everyone’s earlier runs!',
  emoji: '👻',
  about:
    'A 30-second treasure grab in a haunted house, played again and again in one night. Pick up treasure and carry it back to your own door: up to three pieces at once, but each one slows you down. Then the night rewinds, and everyone’s earlier runs come back as ghosts that do exactly what they did before. A rival’s ghost knocks you down and you drop everything, while your own float right through you. Dash into a living rival to knock a piece loose. The last round is worth double, and the most points wins.',
  tags: ['Party', 'Action'],
  colors: ['#8f7bff', '#1a1440'],
  added: '2026-12-22',
  minPlayers: 2,
  maxPlayers: 8,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  options: [
    { key: 'rounds', label: 'Rounds', choices: [{ value: '5', label: '5 rounds' }, { value: '3', label: '3 rounds' }] },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Dash (the way you’re moving)', keys: 'Space, or click', pad: '✕ (A) or R2 (RT)', touch: 'Dash button' },
  ],
};
