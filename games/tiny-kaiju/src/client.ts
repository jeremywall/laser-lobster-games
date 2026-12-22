import type { ClientGame } from '@lobster/game-sdk';
import type { Action, State } from './shared.ts';

export const game: ClientGame<State, Action> = {
  mount({ root }) {
    root.textContent = 'Not drawn yet';
    return { update() {}, destroy() { root.textContent = ''; } };
  },
};
