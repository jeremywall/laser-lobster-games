import type { GameManifest } from '@lobster/game-sdk';

export const manifest: GameManifest = {
  id: 'laser-dodge',
  name: 'Laser Dodge',
  tagline: 'Dodge the lasers and grab power-ups. Get zapped and you haunt the tank!',
  emoji: '🦞',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
};
