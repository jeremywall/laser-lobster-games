import type { ClientGame, GameManifest } from '@lobster/game-sdk';
import { manifest as bubbleZap } from '@lobster/bubble-zap/manifest';
import { manifest as laserDodge } from '@lobster/laser-dodge/manifest';
import { manifest as lobsterCity } from '@lobster/lobster-city/manifest';

interface GameEntry {
  manifest: GameManifest;
  /** Downloaded only when someone plays it, so the site stays quick. */
  load(): Promise<{ game: ClientGame }>;
}

/** Add new games here and in apps/server/src/games.ts. */
export const games: GameEntry[] = [
  { manifest: lobsterCity, load: () => import('@lobster/lobster-city/client') },
  { manifest: laserDodge, load: () => import('@lobster/laser-dodge/client') },
  { manifest: bubbleZap, load: () => import('@lobster/bubble-zap/client') },
];

export const findGame = (id: string) => games.find((g) => g.manifest.id === id);
