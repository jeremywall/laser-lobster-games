import type { State } from './shared.ts';

/** Something worth making a noise about. Footsteps, scraping, creaks and the countdown's ticks come from elsewhere. */
export type Cue =
  | 'go' | 'caught' | 'caughtMe' | 'alarm' | 'drop' | 'win' | 'finish' | 'step' | 'guardStep' | 'tick'
  | 'shove' | 'click' | 'scrape' | 'creak' | 'pick';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add((after.gained[me] ?? 0) >= 3 ? 'win' : 'finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (old && p.caught > old.caught) cues.add(p.id === me ? 'caughtMe' : 'caught');
    if (old && p.shoved > old.shoved) cues.add('shove');
  }
  if (after.phase === 'play' && before.phase === 'play') {
    if (after.light !== before.light) cues.add('click');
    if (after.treasure.carrier !== null && before.treasure.carrier === null) cues.add('alarm');
    if (after.treasure.carrier === null && before.treasure.carrier !== null && !cues.has('caught') && !cues.has('caughtMe')) {
      cues.add('drop');
    }
  }
  return [...cues];
}
