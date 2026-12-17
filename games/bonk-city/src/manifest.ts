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
};
