import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };
import { HOLES } from './holes.ts';

export const manifest: GameManifest = {
  id: 'bonk-golf',
  name: 'Bonk Golf',
  version: pkg.version,
  tagline: 'Wild mini golf where everyone putts at once, and the balls bonk!',
  emoji: '⛳',
  about:
    'Nine holes of chaotic 3D mini golf, and everyone plays at the same time: no turns, no waiting. Balls bonk into each other, windmills swat, cannons fire, the green tilts and crabs wander through. The first ball in on each hole gets a stroke off, and the fewest strokes at the end wins. The graphics suit your device; change them with the Quality button.',
  tags: ['Sports', 'Party'],
  colors: ['#5fe08a', '#1b6fa8'],
  added: '2026-12-19',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Beta only. Read in server.ts; see testPicks in match.ts.
  testOptions: [
    {
      key: 'start',
      label: 'Start at hole',
      choices: HOLES.map((h, i) => ({ value: String(i + 1), label: `${i + 1}: ${h.name}` })),
    },
    {
      key: 'holes',
      label: 'Holes',
      choices: [
        { value: 'all', label: 'All of them, from there' },
        { value: 'one', label: 'Just that one' },
      ],
    },
    {
      key: 'timer',
      label: 'Hole timer',
      choices: [
        { value: 'normal', label: '75 seconds' },
        { value: 'short', label: '20 seconds' },
      ],
    },
    {
      key: 'power',
      label: 'Power-ups',
      choices: [
        { value: 'normal', label: 'Normal (random)' },
        { value: 'big', label: 'Always Big Ball' },
        { value: 'sticky', label: 'Always Sticky' },
        { value: 'magnet', label: 'Always Magnet' },
        { value: 'ghost', label: 'Always Ghost' },
      ],
    },
  ],
  controls: [
    { action: 'Aim', keys: 'Move the mouse, or A/D or ← →', pad: 'Left stick (left and right)', touch: 'Drag back from your ball like a slingshot' },
    {
      action: 'Putt (hold to fill the swinging power meter, let go to putt)',
      keys: 'Space or left click (hold)',
      pad: '✕ (A) or R2 (RT) (hold)',
      touch: 'Let go of the slingshot: the drag length is the power',
    },
    { action: 'Look around', keys: 'Hold the right mouse button and drag', pad: 'Right stick', touch: 'Drag with two fingers' },
    { action: 'Overview of the hole, and back', keys: 'C', pad: '△ (Y)', touch: 'Map button' },
    { action: 'Quality: Auto, Low, Medium, High', pad: 'Share (Create; Back or View on Xbox)', touch: '"Quality" button, top left' },
  ],
};
