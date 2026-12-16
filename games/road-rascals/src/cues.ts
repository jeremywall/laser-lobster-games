import type { State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'item' | 'boost' | 'shield' | 'drop' | 'slip' | 'bump' | 'lap' | 'finish' | 'win';

/** Compares two updates and works out what just happened to you. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const was = before.karts.find((k) => k.id === me);
  const now = after.karts.find((k) => k.id === me);
  if (after.phase === 'ready' && Math.ceil(after.clock) !== Math.ceil(before.clock) && after.clock > 0.5) cues.add('tick');
  if (after.phase === 'play' && before.phase === 'ready') cues.add('go');
  if (!was || !now) return [...cues];
  if (now.finished >= 0 && was.finished < 0) cues.add(now.place === 1 ? 'win' : 'finish');
  else if (now.lap > was.lap) cues.add('lap');
  if (after.held && !before.held) cues.add('item');
  if (before.held && !after.held) {
    if (now.boost > was.boost) cues.add('boost');
    else if (now.shield && !was.shield) cues.add('shield');
    else cues.add('drop');
  }
  if (now.slip > 0 && was.slip === 0) cues.add('slip');
  else if (now.bumps > was.bumps) cues.add('bump');
  return [...cues];
}
