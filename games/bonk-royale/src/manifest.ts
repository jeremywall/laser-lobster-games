import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-royale',
  name: 'Bonk Royale',
  version: pkg.version,
  tagline: 'Drop in, grab gear, and be the last one standing. Ammo never runs out!',
  emoji: '🎯',
  about:
    'A first-person battle royale. Drop in, grab the best gear you can find, and stay inside the shrinking zone. The last lobster standing wins, and your ammo never runs out.',
  tags: ['Shooter', 'Action'],
  colors: ['#ff8a3d', '#5b1d7a'],
  added: '2026-12-14',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
