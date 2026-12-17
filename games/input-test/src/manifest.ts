import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'input-test',
  name: 'Input Test 2D',
  version: pkg.version,
  tagline: 'A test ground: run around with a machine gun and a sniper rifle, hop in a car, and see every key, click, touch and controller button you press.',
  emoji: '🕹️',
  about:
    'Not really a game: a sandbox for trying out controls on the beta site. Walk around, spray targets with the machine gun, pick them off with the scoped sniper rifle, then jump in the car and drive. A panel shows every key, mouse button, touch and game controller input as it happens. There is no winner; the host ends it.',
  tags: ['Sandbox'],
  colors: ['#9ae66e', '#2b4a1e'],
  added: '2026-12-17',
  minPlayers: 1,
  maxPlayers: 1,
  testOnly: true,
};
