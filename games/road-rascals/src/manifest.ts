import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'road-rascals',
  name: 'Road Rascals',
  version: pkg.version,
  tagline: 'Race wacky vehicles (bathtubs, hot dogs, rubber ducks…) round the track, grab item boxes, and slip up your friends!',
  emoji: '🏎️',
  about:
    'Wacky racing for up to 8: everyone gets a random silly vehicle, like a bathtub, a hot dog or a rocket on wheels. Three laps round a twisty track, with your place shown live. Drive through item boxes for a speed boost, a slippery banana to drop behind you, or a shield. Stay on the road, because the grass is slow.',
  tags: ['Racing', 'Action'],
  colors: ['#4fd1c5', '#1d4e89'],
  added: '2026-12-15',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
