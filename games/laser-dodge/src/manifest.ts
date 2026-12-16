import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'laser-dodge',
  name: 'Laser Dodge',
  version: pkg.version,
  tagline: 'Dodge the lasers and grab power-ups. Get zapped and you haunt everyone else!',
  emoji: '🦞',
  about:
    'Swim around the arena while lasers sweep across it, and grab power-ups to stay alive. Get zapped and you come back as a ghost who fires lasers at everyone else.',
  tags: ['Party', 'Action'],
  colors: ['#c6ff3d', '#0e7f93'],
  added: '2026-12-13',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
};
