import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'statue-sneak',
  name: 'Statue Sneak',
  version: pkg.version,
  tagline: 'Sneak the treasure past the guard, and freeze when the flashlight finds you!',
  emoji: '🗿',
  about:
    'Night at the museum, in a dinosaur hall, an Egyptian room and an art gallery. One player is the guard with a flashlight, and everyone else is a statue that comes alive in the dark. Pick your statue (a knight, a dinosaur, a mummy, a lobster or a classic), sneak to the treasure and carry it back to your pedestal, but any statue caught moving in the light goes straight back home. Shove other statues into the light, and watch out: the guard can switch the flashlight off. Every person gets a turn as the guard, and bots fill in as statues.',
  tags: ['Party', 'Spooky'],
  colors: ['#3b3f8f', '#0d1030'],
  added: '2026-12-21',
  minPlayers: 2,
  maxPlayers: 8,
  // Bots fill in as statues; only people take a turn as the guard (except in the test option below).
  bots: true,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  testOptions: [
    {
      key: 'role', label: 'Your role', choices: [
        { value: 'normal', label: 'Normal' },
        { value: 'statue', label: 'Always a statue' },
        { value: 'guard', label: 'Always the guard' },
      ],
    },
  ],
  controls: [
    { action: 'Move (relative to the camera)', keys: 'WASD or arrows', pad: 'Left stick (speed follows how far you push), or d-pad (full speed, eight directions)', touch: 'Left-half thumb joystick (appears where you touch)' },
    { action: 'Look around (the guard’s flashlight points where you look)', pad: 'Right stick (up looks up)', touch: 'Mouse: drag. Touch: drag anywhere outside the joystick' },
    { action: 'Grab or drop the treasure (statues)', keys: 'E', pad: '□ (X)', touch: 'Grab button' },
    { action: 'Shove the nearest statue (statues)', keys: 'F, or click', pad: 'R2 (RT) or R1 (RB)', touch: 'Shove button' },
    { action: 'Flashlight off or on (the guard)', keys: 'F, or click', pad: 'R2 (RT) or R1 (RB)', touch: 'Light button' },
    { action: 'Pick your statue (between rounds)', keys: 'Q (the next one)', pad: '△ (Y) (the next one)', touch: 'Tap one in the row at the bottom' },
  ],
};
