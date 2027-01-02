import type { ClientGame } from '@lobster/game-sdk';
import { createClient } from '@lobster/dogfight/client';
import type { Action, Look, State } from '@lobster/dogfight/client';
import type { Pups } from './breeds.ts';
import { createLook } from './look.ts';
import { createSpeakers } from './speakers.ts';
import type { Speakers } from './speakers.ts';
import { world } from './world.ts';

export const game: ClientGame<State & { pups: Pups; tune: number }, Action> = {
  mount(ctx) {
    let pups: Pups = {};
    let speakers: Speakers | null = null;
    const breedOf = (id: string) => pups[id] ?? 0;
    const look = createLook(breedOf);
    /** Whatever's drawn is heard as well. */
    const heard: Look = {
      ...look,
      create(scene, modest) {
        const drawing = look.create(scene, modest);
        return {
          draw(frame) {
            drawing.draw(frame);
            speakers?.draw(frame);
          },
          show(event) {
            drawing.show(event);
            speakers?.show(event);
          },
        };
      },
    };
    const round = createClient(world, heard).mount({ ...ctx, stats: (text) => ctx.stats(text && speakers ? `${text} · ${speakers.stats()}` : text) });
    // After the engine, which throws if this device can't do 3D.
    speakers = createSpeakers(ctx, breedOf);
    return {
      update(state) {
        pups = state.pups;
        round.update(state);
        speakers?.hear(state);
      },
      destroy() {
        round.destroy();
        speakers?.stop();
      },
    };
  },
};
