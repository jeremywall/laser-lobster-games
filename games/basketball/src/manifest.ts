import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'basketball',
  name: 'Basketball',
  version: pkg.version,
  tagline: 'Fast, bouncy half-court hoops, Red against Blue, on a court by the beach.',
  emoji: '🏀',
  about:
    'Arcade basketball in 3D: Red against Blue, 2v2, 3v3 or 4v4, with bots filling every spot nobody takes. Hold shoot and let go when the meter peaks; dunk when you drive at the hoop. Steal, block and spin past defenders, and three makes in a row sets you on fire. Three minutes on the clock, and the team with more points wins.',
  tags: ['Sports', 'Action'],
  colors: ['#ff9f43', '#1e6091'],
  added: '2026-12-19',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  options: [
    {
      key: 'teamSize', label: 'Team size', choices: [
        { value: '2', label: '2v2', players: 4 },
        { value: '3', label: '3v3', players: 6 },
        { value: '4', label: '4v4', players: 8 },
      ],
    },
  ],
  testOptions: [
    { key: 'length', label: 'Game length', choices: [{ value: 'normal', label: '3 min (normal)' }, { value: 'short', label: '30 s' }] },
    { key: 'fire', label: 'On fire', choices: [{ value: 'normal', label: 'Normal' }, { value: 'first', label: 'Keep the first person on fire' }] },
    {
      key: 'shots', label: 'Shots', choices: [
        { value: 'normal', label: 'Normal' }, { value: 'make', label: 'Always make' }, { value: 'miss', label: 'Always miss' },
      ],
    },
  ],
  controls: [
    { action: 'Move', keys: 'WASD or arrows', pad: 'Left stick, or d-pad', touch: 'Drag on the left half: a joystick appears where you touch' },
    { action: 'Sprint (a bar that refills)', keys: 'Shift (hold)', pad: 'L2 (LT) (hold), or click L3: on until you stop moving', touch: 'Tap the joystick twice and hold it' },
    { action: 'With the ball: shoot (hold, let go at the meter\'s top)', keys: 'Space or J', pad: '✕ (A) or R2 (RT)', touch: 'Shoot button' },
    { action: 'With the ball: pass (to the teammate you face, else the nearest)', keys: 'K or E', pad: '○ (B) or R1 (RB)', touch: 'Pass button' },
    { action: 'With the ball: spin move', keys: 'L', pad: '□ (X)', touch: 'A quick flick on the joystick' },
    { action: 'On defence: steal (a swipe of the hand)', keys: 'K or E', pad: '○ (B) or R1 (RB)', touch: 'Steal button' },
    { action: 'On defence: jump and block', keys: 'Space or J', pad: '✕ (A)', touch: 'Jump button' },
    { action: 'On defence: switch to the bot teammate nearest the ball', keys: 'Q', pad: 'L1 (LB)' },
    { action: 'Look around a bit', keys: 'Mouse: where the pointer is on the game', pad: 'Right stick' },
    { action: 'Quality: Auto, Low, Medium, High', touch: '"Quality" button, top left (bottom middle on touch)' },
  ],
};
