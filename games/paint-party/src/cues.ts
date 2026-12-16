import type { State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'dash' | 'friendDash' | 'win' | 'finish';

/** Seconds that tick: the countdown, and the last few seconds of painting. */
const TICK_FROM: Record<State['phase'], number> = { ready: 3, paint: 5, done: 0 };

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues: Cue[] = [];
  const second = Math.ceil(after.clock);
  const newSecond = before.phase !== after.phase || Math.ceil(before.clock) !== second;
  if (newSecond && second >= 1 && second <= TICK_FROM[after.phase]) cues.push('tick');

  if (after.phase !== before.phase) {
    if (after.phase === 'paint') cues.push('go');
    if (after.phase === 'done') {
      const best = Math.max(0, ...after.players.map((p) => p.tiles));
      const mine = after.players.find((p) => p.id === me)?.tiles;
      cues.push(best > 0 && mine === best ? 'win' : 'finish');
    }
  }

  for (const p of after.players) {
    const was = before.players.find((old) => old.id === p.id);
    if (p.dashing && was && !was.dashing) cues.push(p.id === me ? 'dash' : 'friendDash');
  }
  return cues;
}
