import type { GameManifest } from '@lobster/game-sdk';
import pkg from '../package.json' with { type: 'json' };

export const manifest: GameManifest = {
  id: 'bonk-hide-seek',
  name: 'Bonk City Hide & Seek',
  version: pkg.version,
  tagline: 'One seeker, everyone else hides. Get tagged and you join the hunt!',
  emoji: '🙈',
  about:
    'Hide & seek in Bonk City. One seeker counts while everyone else runs and hides, and anyone they tag joins the hunt. Last hiders standing when time runs out win. Watch out for cars!',
  tags: ['Action', 'Racing'],
  colors: ['#8be36a', '#2f7fd6'],
  added: '2026-12-15',
  minPlayers: 1,
  maxPlayers: 8,
  bots: true,
  sound: true,
  // Archived: only on the beta site.
  testOnly: true,
};
