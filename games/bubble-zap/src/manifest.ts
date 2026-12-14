import type { GameManifest } from '@lobster/game-sdk';

export const manifest: GameManifest = {
  id: 'bubble-zap',
  name: 'Bubble Zap',
  tagline: 'Zap bubbles before your friends do. Gold ones are worth 3!',
  emoji: '🫧',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
