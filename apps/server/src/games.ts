import type { ServerGame } from '@lobster/game-sdk';
import { game as bubbleZap } from '@lobster/bubble-zap/server';

/** Add new games here and in apps/web/src/games.ts. */
export const games: ServerGame[] = [bubbleZap];
