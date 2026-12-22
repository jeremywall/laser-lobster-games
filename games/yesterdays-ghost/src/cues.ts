import type { State } from './shared.ts';

/** Something worth making a noise about. The countdown's ticks and your own dash come from the client. */
export type Cue =
  | 'go' | 'tick' | 'strike' | 'rewind' | 'dash' | 'dashFar' | 'pick' | 'pickFar' | 'score' | 'scoreFar'
  | 'down' | 'downFar' | 'bump' | 'bumpFar' | 'win' | 'finish';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    // The clock strikes at the end of every round.
    if (before.phase === 'play') cues.add('strike');
    if (after.phase === 'rewind') cues.add('rewind');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    const mine = p.id === me;
    if (p.picked > old.picked) cues.add(mine ? 'pick' : 'pickFar');
    if (p.scored > old.scored) cues.add(mine ? 'score' : 'scoreFar');
    if (p.downs > old.downs) cues.add(mine ? 'down' : 'downFar');
    if (p.bumps > old.bumps) cues.add(mine ? 'bump' : 'bumpFar');
    if (!mine && p.dashes > old.dashes) cues.add('dashFar');
  }
  return [...cues];
}
