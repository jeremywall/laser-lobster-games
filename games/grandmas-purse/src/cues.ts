import type { ItemKind } from './items.ts';
import { handsOf } from './shared.ts';
import type { EventKind, State } from './shared.ts';
import { TOSS_LEFT } from './tuning.ts';

/** How often a very old phone gives a ring by itself, in seconds. */
const RINGS = 4;

/** Something worth making a noise about. The countdown's ticks, and your own hop and trick, come from the client. */
export type Cue =
  | 'go' | 'tick' | 'hop' | 'clue' | 'match' | 'shadow' | 'whoosh' | 'miss' | 'shove' | 'shoveFar' | 'shoved'
  | 'grab' | 'grabFar' | 'wrong' | 'wrongFar' | 'toss' | 'points' | 'win' | 'finish'
  | 'frozen' | 'stuck' | 'rustle' | 'gulp' | 'ringing' | 'jolt' | 'shut' | 'open' | `warn-${EventKind}` | `item-${ItemKind}` | `trick-${ItemKind}` | `far-${ItemKind}`;

/** Compares two updates and works out what just happened. `fits` says whether a new clue is one of your traits. */
export function cuesFor(before: State, after: State, me: string, fits: (clue: string) => boolean): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    // What you are this time.
    const mine = after.players.find((p) => p.id === me);
    if (after.phase === 'ready' && mine) cues.add(`item-${mine.kind}`);
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  if (after.phase === 'play' && after.clues.length > before.clues.length) {
    cues.add('clue');
    if (fits(after.clues.at(-1)!)) cues.add('match');
  }
  const { hand } = after;
  if (hand && (hand.stage !== before.hand?.stage || hand.n !== before.hand.n)) {
    if (hand.stage === 'shadow') cues.add('shadow');
    if (hand.stage === 'drop') cues.add('whoosh');
    if (hand.stage === 'lift') {
      const caught = handsOf(after).filter((h) => h.caught !== null);
      if (caught.length === 0) cues.add('miss');
      for (const h of caught) {
        const mine = h.caught === me;
        cues.add(h.right ? (mine ? 'grab' : 'grabFar') : mine ? 'wrong' : 'wrongFar');
        const kind = after.players.find((p) => p.id === h.caught)?.kind;
        if (kind) cues.add(`item-${kind}`);
      }
    }
  }
  const was = before.hand;
  if (hand?.stage === 'lift' && was?.stage === 'lift' && handsOf(after).some((h) => h.caught && !h.right) && hand.left <= TOSS_LEFT && was.left > TOSS_LEFT) cues.add('toss');
  const { event } = after;
  if (event?.stage === 'warn' && !before.event) cues.add(`warn-${event.kind}`);
  const dark = (state: State) => state.event?.kind === 'dark' && state.event.stage === 'on';
  if (dark(after) !== dark(before)) cues.add(dark(after) ? 'shut' : 'open');
  if (after.phase === 'play' && Math.floor(after.at / 1000 / RINGS) > Math.floor(before.at / 1000 / RINGS) && after.players.some((p) => p.kind === 'phone' && p.status === 'in')) cues.add('ringing');
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    if (p.shoves > old.shoves) cues.add(p.id === me ? 'shove' : 'shoveFar');
    if (p.id === me && p.shoved > old.shoved) cues.add('shoved');
    if (p.id !== me && p.tricks > old.tricks) cues.add(`far-${p.kind}`);
    if (p.id === me && p.frozen && !old.frozen) cues.add('frozen');
    if (p.jolted > old.jolted) cues.add('jolt');
    if (p.holds && !old.holds) cues.add('gulp');
    if (p.pulls && !old.pulls && (p.id === me || p.pulls === me)) cues.add('stuck');
    // Points for a shove or for staying in. Being picked has its own sound.
    if (p.id === me && p.score > old.score && !cues.has('grab') && after.phase !== 'over') cues.add('points');
  }
  const under = (state: State) => state.junk.some((j) => j.on === me);
  if (under(after) && !under(before)) cues.add('rustle');
  return [...cues];
}
