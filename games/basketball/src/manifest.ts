import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'basketball',
  name: 'Basketball',
  version: pkg.version,
  tagline: 'Fast, bouncy half-court hoops for two teams of lobsters on a court by the beach.',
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
    { key: 'fire', label: 'On fire', choices: [{ value: 'normal', label: 'Normal' }, { value: 'first', label: 'Start the first person on fire' }] },
    {
      key: 'shots', label: 'Shots', choices: [
        { value: 'normal', label: 'Normal' }, { value: 'make', label: 'Always make' }, { value: 'miss', label: 'Always miss' },
      ],
    },
  ],
};
