import type { GameManifest } from '@lobster/game-sdk';

export const manifest: GameManifest = {
  id: 'kitty-dungeon',
  name: 'Itty Bitty Kitty Dungeon',
  tagline: 'Find the way out of a dark maze. Watch out for the monsters… they’re kittens!',
  emoji: '🐱',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
