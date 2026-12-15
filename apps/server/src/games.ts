import type { ServerGame } from '@lobster/game-sdk';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { game as laserDodge } from '@lobster/laser-dodge/server';
import { game as bonkCity } from '@lobster/bonk-city/server';
import { game as bonkHideSeek } from '@lobster/bonk-hide-seek/server';
import { game as kittyDungeon } from '@lobster/kitty-dungeon/server';
import { game as turdToss } from '@lobster/turd-toss/server';
import { game as shellRacers } from '@lobster/shell-racers/server';
import { game as noReloadRumble } from '@lobster/no-reload-rumble/server';

/** Add new games here and in apps/web/src/games.ts. */
export const games: ServerGame[] = [shellRacers, turdToss, noReloadRumble, bonkCity, bonkHideSeek, kittyDungeon, laserDodge, bubbleZap];
