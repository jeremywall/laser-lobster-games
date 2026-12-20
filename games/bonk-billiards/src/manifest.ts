import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-billiards',
  name: 'Bonk Billiards',
  version: pkg.version,
  tagline: 'Pool where you are the ball: everyone shoots at once, and knocks each other in!',
  emoji: '🎱',
  about:
    'A brawl on a pool table. Everyone is their own coloured ball and shoots whenever it’s ready: no cue ball and no turns. Knock other players into the pockets for a point, and keep out of them yourself, or lose one. Bank shots, chain reactions, power-ups, and the pockets grow for the last 30 seconds. Most points after two minutes wins. The graphics suit your device; change them with the Quality button.',
  tags: ['Sports', 'Party'],
  colors: ['#2fbf71', '#5a2d14'],
  added: '2026-12-20',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // For everyone, picked by the host. Read by levelOf in bot.ts.
  options: [
    {
      key: 'bots',
      label: 'Bots',
      choices: [
        { value: 'easy', label: 'Easy' },
        { value: 'normal', label: 'Normal' },
        { value: 'hard', label: 'Hard' },
      ],
    },
  ],
  // Beta only. Read by testPicks in match.ts.
  testOptions: [
    {
      key: 'length',
      label: 'Match length',
      choices: [
        { value: 'normal', label: '2 minutes' },
        { value: 'short', label: '30 seconds' },
      ],
    },
    {
      key: 'power',
      label: 'Power-ups',
      choices: [
        { value: 'normal', label: 'Normal (random)' },
        { value: 'off', label: 'Off' },
        { value: 'heavy', label: 'Always Heavy' },
        { value: 'bouncy', label: 'Always Bouncy' },
        { value: 'magnet', label: 'Always Magnet' },
      ],
    },
    {
      key: 'sudden',
      label: 'Sudden Pockets',
      choices: [
        { value: 'normal', label: 'Normal (last 30 seconds)' },
        { value: 'on', label: 'On from the start' },
      ],
    },
  ],
  controls: [
    {
      action: 'Aim',
      keys: 'Point with the mouse, or A/D or ← → (hold Shift to turn finely)',
      pad: 'Left stick',
      touch: 'Drag back from your ball like a slingshot',
    },
    {
      action: 'Shoot (hold longer to hit harder: the meter fills and stays full; let go to shoot. Let go before your ball is ready and it shoots the moment it is)',
      keys: 'Space or left click (hold)',
      pad: '✕ (A) or R2 (RT) (hold)',
      touch: 'Let go of the slingshot: the drag length is the power',
    },
    { action: 'Cancel a shot being held, or one waiting for your ball', keys: 'Escape, or right click', pad: '○ (B)', touch: 'A second finger (while dragging)' },
    { action: 'Camera: whole table, or behind your ball', keys: 'C', pad: '△ (Y)', touch: 'Camera button, top left' },
    { action: 'Quality: Auto, Low, Medium, High', pad: 'Share (Create; Back or View on Xbox)', touch: '"Quality" button, top left' },
  ],
};
