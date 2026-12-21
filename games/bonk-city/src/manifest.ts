import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-city',
  name: 'Bonk City',
  version: pkg.version,
  tagline: 'Ride motorcycles, grab coins, bonk your friends, and watch out for cars!',
  emoji: '🏍️',
  about:
    'Run around a 3D city collecting coins, hop on a motorcycle, and knock your friends over. Look both ways: the cars don’t stop for anyone.',
  tags: ['Racing', 'Action'],
  colors: ['#ffcf3d', '#d6452f'],
  added: '2026-12-13',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Archived: only on the beta site.
  testOnly: true,
  controls: [
    { action: 'Move (relative to the camera)', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Look around', pad: 'Right stick (up looks up)', touch: 'Mouse: drag. Touch: drag anywhere outside the joystick' },
    { action: 'Ride a motorcycle, or hop off', keys: 'E', pad: '□ (X)', touch: 'Ride button' },
    { action: 'Bonk', keys: 'F', pad: 'R2 (RT) or R1 (RB)', touch: 'Mouse: click. Touch: Bonk! button' },
    { action: 'Ride or bonk, whichever makes sense', keys: 'Enter', touch: 'The action button (easy controls)' },
    { action: 'Jump', keys: 'Space', pad: '✕ (A)', touch: 'Jump button' },
    { action: '1st or 3rd person', keys: 'V', pad: '△ (Y)', touch: '"1st/3rd person" button, bottom left' },
    { action: 'Easy controls on or off', touch: '"Easy controls" button, bottom left' },
  ],
};
