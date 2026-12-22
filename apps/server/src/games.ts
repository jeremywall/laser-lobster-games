import type { ServerGame } from '@lobster/game-sdk';
import { game as bubbleZap } from '@lobster/bubble-zap/server';
import { game as laserDodge } from '@lobster/laser-dodge/server';
import { game as bonkCity } from '@lobster/bonk-city/server';
import { game as bonkHideSeek } from '@lobster/bonk-hide-seek/server';
import { game as kittyDungeon } from '@lobster/kitty-dungeon/server';
import { game as turdToss } from '@lobster/turd-toss/server';
import { game as roadRascals } from '@lobster/road-rascals/server';
import { game as bonkRoyale } from '@lobster/bonk-royale/server';
import { game as bonkRoyaleX } from '@lobster/bonk-royale-x/server';
import { game as paintParty } from '@lobster/paint-party/server';
import { game as icebergSumo } from '@lobster/iceberg-sumo/server';
import { game as inputTest } from '@lobster/input-test/server';
import { game as inputTest3d } from '@lobster/input-test-3d/server';
import { game as basketball } from '@lobster/basketball/server';
import { game as dodgeball } from '@lobster/dodgeball/server';
import { game as bonkGolf } from '@lobster/bonk-golf/server';
import { game as dinerRush } from '@lobster/diner-rush/server';
import { game as bonkBilliards } from '@lobster/bonk-billiards/server';
import { game as statueSneak } from '@lobster/statue-sneak/server';
import { game as shadowTag } from '@lobster/shadow-tag/server';
import { game as yesterdaysGhost } from '@lobster/yesterdays-ghost/server';
import { game as booPatrol } from '@lobster/boo-patrol/server';
import { game as grandmasPurse } from '@lobster/grandmas-purse/server';
import { game as reverseZoo } from '@lobster/reverse-zoo/server';
import { game as tinyKaiju } from '@lobster/tiny-kaiju/server';

/** Add new games here and in apps/web/src/games.ts. */
export const games: ServerGame[] = [tinyKaiju, reverseZoo, grandmasPurse, booPatrol, yesterdaysGhost, shadowTag, statueSneak, dodgeball, bonkBilliards, dinerRush, bonkGolf, basketball, inputTest3d, inputTest, icebergSumo, paintParty, roadRascals, turdToss, bonkRoyaleX, bonkRoyale, bonkCity, bonkHideSeek, kittyDungeon, laserDodge, bubbleZap];
