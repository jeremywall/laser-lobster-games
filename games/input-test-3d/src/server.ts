import type { ServerGame } from '@lobster/game-sdk';
import { manifest } from './manifest.ts';

/**
 * Everything happens in the browser, so what you feel is your input and not the network. The
 * server only holds the round open until the host presses End game.
 */
export const game: ServerGame = {
  manifest,
  create() {
    return {
      view: () => ({}),
      onAction: () => {},
    };
  },
};
