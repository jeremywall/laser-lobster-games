import type { ClientGame, GameManifest } from '@lobster/game-sdk';
import { manifest as bubbleZap } from '@lobster/bubble-zap/manifest';
import { manifest as laserDodge } from '@lobster/laser-dodge/manifest';
import { manifest as bonkCity } from '@lobster/bonk-city/manifest';
import { manifest as kittyDungeon } from '@lobster/kitty-dungeon/manifest';
import { manifest as noReloadRumble } from '@lobster/no-reload-rumble/manifest';

interface GameEntry {
  manifest: GameManifest;
  /** Downloaded only when someone plays it, so the site stays quick. */
  load(): Promise<{ game: ClientGame }>;
}

/** Add new games here and in apps/server/src/games.ts. */
export const games: GameEntry[] = [
  { manifest: noReloadRumble, load: () => import('@lobster/no-reload-rumble/client') },
  { manifest: bonkCity, load: () => import('@lobster/bonk-city/client') },
  { manifest: kittyDungeon, load: () => import('@lobster/kitty-dungeon/client') },
  { manifest: laserDodge, load: () => import('@lobster/laser-dodge/client') },
  { manifest: bubbleZap, load: () => import('@lobster/bubble-zap/client') },
];

export const findGame = (id: string) => games.find((g) => g.manifest.id === id);
