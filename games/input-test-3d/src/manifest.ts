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
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick or d-pad', touch: 'Left-half thumb stick (appears where it lands)' },
    { action: 'Look', pad: 'Right stick', touch: 'Mouse: click to lock it to the game, then move it (Esc lets go; until then, drag). Touch: drag on the right half, or on 🔥' },
    { action: 'Fire', pad: 'R2 (RT) or R1 (RB)', touch: 'Mouse: left click. Touch: 🔥 (hold)' },
    { action: 'Scope', pad: 'L2 (LT) or L1 (LB)', touch: 'Mouse: right click (hold). Touch: 🔭 (toggles)' },
    { action: 'Jump', keys: 'Space', pad: '✕ (A)', touch: '⤒ (hold to keep jumping)' },
    { action: 'Sprint', keys: 'Shift (hold)', pad: 'L3 (click left stick): on until you click again or stop heading forward' },
    { action: 'Swap weapon', keys: 'Q, or 1 / 2 to pick', pad: '□ (X)', touch: 'Mouse: wheel. Touch: 🔁' },
    { action: 'Get in or out of the car', keys: 'E or F', pad: '△ (Y)', touch: '🚗' },
    { action: '1st or 3rd person', keys: 'V', pad: 'Share (Back or View on Xbox)', touch: '👁' },
    { action: 'Car: steer', keys: 'A and D, or ← and → (eases in)', pad: 'Left stick or d-pad', touch: 'Left thumb, side to side' },
    { action: 'Car: gas', keys: 'W or ↑', pad: 'R2 (RT) by how far, or ✕ (A)', touch: 'Left thumb up' },
    { action: 'Car: brake, then reverse', keys: 'S or ↓', pad: 'L2 (LT) by how far', touch: 'Left thumb down' },
    { action: 'Car: handbrake', keys: 'Space', pad: '○ (B)', touch: '🛑 (hold)' },
    { action: 'Car: look round', pad: 'Right stick', touch: 'Mouse, or drag on the right half' },
  ],
};
