import type { ServerGame } from '@lobster/game-sdk';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { game as laserDodge } from '@lobster/laser-dodge/server';
import { game as bonkCity } from '@lobster/bonk-city/server';
import { game as kittyDungeon } from '@lobster/kitty-dungeon/server';

/** Add new games here and in apps/web/src/games.ts. */
export const games: ServerGame[] = [bonkCity, kittyDungeon, laserDodge, bubbleZap];
