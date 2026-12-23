import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'lawn-time-ago',
  name: 'Lawn Time Ago',
  version: pkg.version,
  tagline: 'Race time-traveling lawn mowers through history. What you mow in one age changes the track in the next!',
  emoji: '🌱',
  about:
    'Suburban dads race through history on ride-on mowers. Each lap is a later age on the same track: dinosaurs, then castles, then today. What gets mowed changes what comes next, and everyone shares one history. Mow the sapling and the shortcut stays open, or leave it and a giant tree blocks the way. Leave the flowers and they become a boost strip. Mow through a hedge, or it grows into a wall. Drift round corners for a boost, bump your friends into the pond, and cut the most grass for bonus points. When the leader finishes a lap, a time storm sweeps everybody into the next age together.',
  tags: ['Racing', 'Action'],
  colors: ['#a5e05b', '#5a3a9a'],
  added: '2026-12-23',
  minPlayers: 1,
  maxPlayers: 8,
  sound: true,
  // New: only on the beta site until it's been played.
  testOnly: true,
  controls: [
    { action: 'Steer', keys: 'A and D, or ← and →', pad: 'Left stick, or d-pad ← and → (full lock)', touch: 'Left-half thumb joystick (appears where you touch), side to side' },
    { action: 'Go', keys: 'W or ↑', pad: 'R2 (RT), by how far it’s squeezed', touch: 'Automatic on touch' },
    { action: 'Brake, then reverse', keys: 'S or ↓', pad: 'L2 (LT), by how far it’s squeezed', touch: 'Brake button' },
    { action: 'Drift (hold while steering, and let go for a boost)', keys: 'Space', pad: '✕ (A) or R1 (RB)', touch: 'Drift button' },
  ],
};
