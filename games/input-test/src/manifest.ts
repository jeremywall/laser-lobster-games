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
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick or d-pad', touch: 'Left-half thumb stick (appears where it lands)' },
    { action: 'Aim', pad: 'Right stick', touch: 'Mouse: point. Touch: right-half thumb stick' },
    { action: 'Fire', keys: 'Space', pad: 'R2 (RT) or R1 (RB)', touch: 'Mouse: left click. Touch: push the right stick past the red ring' },
    { action: 'Scope', keys: 'Shift (hold)', pad: 'L2 (LT) or L1 (LB)', touch: 'Mouse: right click (hold). Touch: 🔭 (toggles)' },
    { action: 'Swap weapon', keys: 'Q, or 1 / 2 to pick', pad: '□ (X)', touch: 'Mouse: wheel. Touch: 🔁' },
    { action: 'Get in or out of the car', keys: 'E or F', pad: '△ (Y)', touch: '🚗' },
    { action: 'Car: steer', keys: 'A and D, or ← and → (eases in)', pad: 'Left stick or d-pad', touch: 'Left thumb, side to side' },
    { action: 'Car: gas', keys: 'W or ↑', pad: 'R2 (RT) by how far, or ✕ (A)', touch: 'Left thumb up' },
    { action: 'Car: brake, then reverse', keys: 'S or ↓', pad: 'L2 (LT) by how far', touch: 'Left thumb down' },
    { action: 'Car: handbrake', keys: 'Space', pad: '○ (B)', touch: '🛑 (hold)' },
  ],
};
