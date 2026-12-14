import type { GameManifest } from '@lobster/game-sdk';

export const manifest: GameManifest = {
  id: 'bonk-city',
  name: 'Bonk City',
  tagline: 'Ride motorcycles, grab coins, bonk your friends, and watch out for cars!',
  emoji: '🏍️',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
