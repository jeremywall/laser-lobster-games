import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'input-test-3d',
  name: 'Input Test 3D',
  version: pkg.version,
  tagline: 'The test ground in 3D: look round in first or third person, shoot, jump, climb crates and drive, and see every input you press.',
  emoji: '🎮',
  about:
    'Not really a game: a sandbox for trying out 3D controls on the beta site. Look round in first or third person, spray targets with the machine gun, pick them off through the sniper scope, jump up a stack of crates, then jump in the car and drive. A panel shows every key, mouse movement, touch and game controller input as it happens. There is no winner; the host ends it.',
  tags: ['Sandbox'],
  colors: ['#7cc8ff', '#1e3550'],
  added: '2026-12-17',
  minPlayers: 1,
  maxPlayers: 1,
  testOnly: true,
};
