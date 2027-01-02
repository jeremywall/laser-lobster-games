import type { ClientGame } from '@lobster/game-sdk';
import { createClient } from '@lobster/dogfight/client';
import type { Action, State } from '@lobster/dogfight/client';
import type { Pups } from './breeds.ts';
import { createLook } from './look.ts';
import { world } from './world.ts';

export const game: ClientGame<State & { pups: Pups }, Action> = {
  mount(ctx) {
    let pups: Pups = {};
    const round = createClient(world, createLook((id) => pups[id] ?? 0)).mount(ctx);
    return {
      ...round,
      update(state) {
        pups = state.pups;
        round.update(state);
      },
    };
  },
};
