import type { State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'shove' | 'friendShove' | 'bump' | 'splashMe' | 'splash'
  | 'roundWin' | 'roundOver' | 'win' | 'finish';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();

  if (after.phase === 'ready') {
    const second = Math.ceil(after.clock);
    if (second <= 3 && second >= 1 && (before.phase !== 'ready' || Math.ceil(before.clock) !== second)) {
      cues.add('tick');
    }
  }
  if (after.phase !== before.phase) {
    if (after.phase === 'sumo') cues.add('go');
    if (after.phase === 'roundOver') cues.add(after.roundWinner === me ? 'roundWin' : 'roundOver');
    if (after.phase === 'done') {
      const best = Math.max(...after.players.map((p) => p.score));
      const mine = after.players.find((p) => p.id === me)?.score;
      cues.add(best > 0 && mine === best ? 'win' : 'finish');
    }
  }
  if (after.round !== before.round) return [...cues]; // Everything else was reset.

  if (after.bumps > before.bumps) cues.add('bump');
  for (const p of after.players) {
    const old = before.players.find((other) => other.id === p.id);
    if (!old) continue;
    if (p.shoving && !old.shoving) cues.add(p.id === me ? 'shove' : 'friendShove');
    if (old.alive && !p.alive) cues.add(p.id === me ? 'splashMe' : 'splash');
  }
  return [...cues];
}
