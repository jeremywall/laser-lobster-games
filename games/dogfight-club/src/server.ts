import type { ServerGame } from '@lobster/game-sdk';
import { createServer } from '@lobster/dogfight/server';
import { dealPups } from './breeds.ts';
import { manifest } from './manifest.ts';
import { world } from './world.ts';

const engine = createServer(manifest, world);

/** The engine's game, and who has which puppy and the seed of the music, so that everyone sees and hears the same ones. */
export const game: ServerGame = {
  manifest,
  create(ctx) {
    const round = engine.create(ctx);
    const pups = dealPups(ctx.players.map((p) => p.id));
    const tune = Math.floor(Math.random() * 2 ** 31);
    return { ...round, view: (playerId) => ({ ...(round.view(playerId) as object), pups, tune }) };
  },
};
