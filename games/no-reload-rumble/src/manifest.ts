import type { GameManifest } from '@lobster/game-sdk';

export const manifest: GameManifest = {
  id: 'no-reload-rumble',
  name: 'No Reload Rumble',
  tagline: 'Drop in, grab gear, and be the last one standing. Ammo never runs out!',
  emoji: '🎯',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
