import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-hide-seek',
  name: 'Bonk City Hide & Seek',
  version: pkg.version,
  tagline: 'One seeker, everyone else hides. Get tagged and you join the hunt!',
  emoji: '🙈',
  about:
    'Hide & seek in Bonk City. One seeker counts while everyone else runs and hides, and anyone they tag joins the hunt. Last hiders standing when time runs out win. Watch out for cars!',
  tags: ['Action', 'Racing'],
  colors: ['#8be36a', '#2f7fd6'],
  added: '2026-12-15',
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
    { action: 'Tag (seekers)', keys: 'F', pad: 'R2 (RT) or R1 (RB)', touch: 'Mouse: click. Touch: Tag! button' },
    { action: 'Ride or tag, whichever makes sense', keys: 'Enter', touch: 'The action button (easy controls)' },
    { action: 'Jump', keys: 'Space', pad: '✕ (A)', touch: 'Jump button' },
    { action: '1st or 3rd person', keys: 'V', pad: '△ (Y)', touch: '"1st/3rd person" button, bottom left' },
    { action: 'Easy controls on or off', touch: '"Easy controls" button, bottom left' },
  ],
};
