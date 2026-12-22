import type { State } from './shared.ts';
import type { TownEvent } from './town.ts';

/** Something worth making a noise about. The countdown's ticks, and your own hop, come from the client. */
export type Cue =
  | 'go' | 'finish' | 'win' | 'crack' | 'pop' | 'topple' | 'land' | 'smash' | 'smashFar' | 'knock' | 'knocked' | 'points'
  | 'steps' | 'open' | 'pause' | 'clear' | 'box' | 'boxFar' | 'fall' | 'climb';

/** Compares two updates, and what happened to the town between them, and works out what to play. */
export function cuesFor(before: State, after: State, town: readonly TownEvent[], me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  for (const event of town) if (event.type !== 'flat') cues.add(event.type);
  const [was, now] = [before.dad, after.dad];
  if (now && (now.stage !== was?.stage || now.n !== was.n)) cues.add(now.stage === 'look' ? 'open' : now.stage);
  // Only once he's really looked: if he just stopped at the door, his footsteps going away say enough.
  if (!now && was?.stage === 'look' && after.phase === 'play') cues.add('clear');
  for (const p of after.players) {
    const old = before.players.find((o) => o.id === p.id);
    if (!old) continue;
    const mine = p.id === me;
    if (p.smashes > old.smashes) cues.add(mine ? 'smash' : 'smashFar');
    if (p.knocks > old.knocks) cues.add(mine ? 'knocked' : 'knock');
    if (p.caught > old.caught) cues.add(mine ? 'box' : 'boxFar');
    if (mine && p.falls > old.falls) cues.add('fall');
    if (mine && p.status === 'in' && old.status !== 'in' && after.phase === 'play') cues.add('climb');
    if (mine && p.score > old.score) cues.add('points');
  }
  return [...cues];
}
