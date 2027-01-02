import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'neon-wreckers',
  name: 'Neon Wreckers',
  version: pkg.version,
  tagline: 'Glowing cars wreck each other under a striped sunset. Boost, ram, launch off ramps, and get the most wrecks in 4 minutes!',
  emoji: '🌆',
  about:
    'A 4-minute car fight for up to 8, everyone for themselves. Build up turbo by drifting, flying off ramps and soaring over the rim of the bowl, then ram the others: the faster you close in, the more it hurts them. Grab weapons from the glowing pads: lasers, mixtape missiles that home in, disco mines, a boombox that shoves everyone away, slippery hairspray and a giant magnet. There are repair kits and turbo refills too. Bots can fill the empty places, and the host picks Easy, Normal or Hard ones. You get one of six cars at random, and they all drive the same. Wrecked cars come back after 3 seconds, and wrecks count double in the last 30. At the end the top three take the stage, and everybody gets a silly title. The game makes up a new synthwave tune every time, and it builds as the fight heats up. The graphics suit your device; change them with the Quality button.',
  tags: ['Action', 'Racing'],
  colors: ['#ff4fa3', '#2a1060'],
  added: '2027-01-02',
  testOnly: true,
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
  controls: [
    { action: 'Steer', keys: 'A and D, or ← and →', pad: 'Left stick, or d-pad ← and → (full lock)', touch: '◀ and ▶ buttons' },
    { action: 'Gas', keys: 'W or ↑', pad: 'R2 (RT), by how far it’s squeezed, or ✕ (A)', touch: 'Automatic on touch' },
    { action: 'Brake, then reverse', keys: 'S or ↓', pad: 'L2 (LT), by how far it’s squeezed, or ○ (B)', touch: 'Brake button' },
    { action: 'Turbo (hold)', keys: 'Shift', pad: 'R1 (RB)', touch: 'Turbo button' },
    { action: 'Drift (hold while steering)', keys: 'Space', pad: '□ (X)', touch: 'Drift button' },
    { action: 'Use your weapon (hold to keep firing)', keys: 'F or Enter', pad: 'L1 (LB)', touch: 'Weapon button, which shows what you have' },
    { action: 'Music: normal, low or off', keys: 'N', pad: 'Click the right stick (R3)', touch: '"Music" button, top left' },
    { action: 'Quality: Auto, Low, Medium, High', pad: 'Share (Create; Back or View on Xbox)', touch: '"Quality" button, top left' },
  ],
};
