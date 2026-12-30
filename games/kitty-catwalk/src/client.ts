import type { ClientGame } from '@lobster/game-sdk';
import { createContestScreen } from './contestScreen.ts';
import { createMysteryScreen } from './mystery.ts';
import type { Action, ContestState, MysteryState, State } from './shared.ts';
import { createStudio } from './studio.ts';
import './style.css';

type AnyScreen =
  | { mode: 'mystery'; update(state: MysteryState): void; destroy(): void }
  | { mode: 'style'; update(state: ContestState): void; destroy(): void };

export const game: ClientGame<State, Action> = {
  mount(ctx) {
    const studio = createStudio(ctx);
    /** Made when the first state says which mode it is. */
    let screen: AnyScreen | null = null;
    return {
      update(state) {
        screen ??= state.mode === 'style'
          ? { mode: 'style', ...createContestScreen(studio, ctx) }
          : { mode: 'mystery', ...createMysteryScreen(studio, ctx) };
        if (state.mode === 'style' && screen.mode === 'style') screen.update(state);
        if (state.mode === 'mystery' && screen.mode === 'mystery') screen.update(state);
      },
      destroy() {
        screen?.destroy();
        studio.destroy();
      },
    };
  },
};
