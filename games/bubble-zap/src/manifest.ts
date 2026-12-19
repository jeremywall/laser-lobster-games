import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bubble-zap',
  name: 'Bubble Zap',
  version: pkg.version,
  tagline: 'Zap bubbles before your friends do. Gold ones are worth 3!',
  emoji: '🫧',
  about:
    'Bubbles float up and everyone races to zap them first. Gold bubbles are worth 3, so keep your eyes peeled. Quick to learn and quick to play.',
  tags: ['Party', 'Quick'],
  colors: ['#7fe6ff', '#2a5bd7'],
  added: '2026-12-13',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Archived: only on the beta site.
  testOnly: true,
  controls: [
    { action: 'Pick a bubble', keys: 'Tab' },
    { action: 'Zap a bubble', keys: 'Enter or Space on the picked bubble', touch: 'Tap or click it' },
  ],
};
