import type { ServerGame } from '@lobster/game-sdk';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { game as laserDodge } from '@lobster/laser-dodge/server';
import { game as lobsterCity } from '@lobster/lobster-city/server';

/** Add new games here and in apps/web/src/games.ts. */
export const games: ServerGame[] = [lobsterCity, laserDodge, bubbleZap];
