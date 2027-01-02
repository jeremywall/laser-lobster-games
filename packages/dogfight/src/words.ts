import type { Using } from './controls.ts';
import type { State } from './shared.ts';
import { PLAY_SECONDS } from './tuning.ts';

/** What the screen says. */

/** How to fly shows for this long after the start. */
const HELP_SECONDS = 12;

export const clockText = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function bannerText({ phase, clock }: Pick<State, 'phase' | 'clock'>): string {
  if (phase === 'ready') return clock > 3 ? 'Get ready!' : String(Math.max(1, Math.ceil(clock)));
  if (phase === 'done') return 'Time’s up! Nice flying!';
  return clock > PLAY_SECONDS - 1 ? 'GO!' : '';
}

const HELP: Record<Using, string> = {
  keys: 'WASD or arrows fly. Shift boosts, C brakes, Q and E roll, R loops.',
  pad: 'Left stick flies. ✕ (A) boosts, L2 (LT) brakes, □ (X) and ○ (B) roll, △ (Y) loops.',
  touch: 'Drag on the left to fly. The buttons boost, brake, roll and loop.',
};

export function helpText({ phase, clock }: Pick<State, 'phase' | 'clock'>, using: Using): string {
  return phase === 'ready' || (phase === 'play' && clock > PLAY_SECONDS - HELP_SECONDS) ? HELP[using] : '';
}
