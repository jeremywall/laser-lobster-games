import { mansions } from './mansions.ts';
import type { State } from './shared.ts';
import { CHANDELIER_LANDS, IDLE } from './things.ts';
import type { ThingKind } from './things.ts';

/** Something worth making a noise about. The countdown's ticks, your own dash, creaks and most giggles come from the client. */
export type Cue =
  | 'go' | 'tick' | 'strike' | 'rewind' | 'dash' | 'dashFar' | 'pick' | 'pickFar' | 'score' | 'scoreFar'
  | 'down' | 'downFar' | 'bump' | 'bumpFar' | 'win' | 'finish'
  // The house: a lever, someone falling, a rope, the chandelier landing, a bookcase, a light switch, a plate and the vault.
  | 'trapdoor' | 'fall' | 'fallFar' | 'rattle' | 'crash' | 'bookcase' | 'lights' | 'plate' | 'open' | 'shut'
  // The clock's tick and tock in the last seconds, floorboards, and ghosts giggling: at someone they've got, or close by.
  | 'clock' | 'creak' | 'creakFar' | 'giggle' | 'giggleFar';

/** What each thing sounds like as it's set off. */
const SET_OFF: Record<ThingKind, Cue> = { trapdoor: 'trapdoor', chandelier: 'rattle', passage: 'bookcase', lights: 'lights' };

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    // The ghosts are off too.
    if (after.phase === 'play' && after.ghosts.length > 0) cues.add('giggle');
    // The clock strikes at the end of every round.
    if (before.phase === 'play') cues.add('strike');
    if (after.phase === 'rewind') cues.add('rewind');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  if (after.phase === 'play' && before.phase === 'play') {
    const [was, now] = [before.house, after.house];
    mansions[after.mansion].things.forEach(({ kind }, i) => {
      const [then, ticks] = [was.things[i]!, now.things[i]!];
      if (ticks !== IDLE && (then === IDLE || ticks < then)) cues.add(SET_OFF[kind]);
      if (kind === 'chandelier' && then !== IDLE && then < CHANDELIER_LANDS && ticks >= CHANDELIER_LANDS) cues.add('crash');
    });
    if (now.vault !== was.vault) cues.add(now.vault ? 'open' : 'shut');
    else if (now.plates.some((held, i) => held && !was.plates[i])) cues.add('plate');
  }
  for (const p of after.players) {
    const old = before.players.find((q) => q.id === p.id);
    if (!old) continue;
    const mine = p.id === me;
    if (p.picked > old.picked) cues.add(mine ? 'pick' : 'pickFar');
    if (p.scored > old.scored) cues.add(mine ? 'score' : 'scoreFar');
    if (p.downs > old.downs) {
      cues.add(mine ? 'down' : 'downFar');
      if (!p.crushed) cues.add(mine ? 'giggle' : 'giggleFar');
    }
    if (p.falls > old.falls) cues.add(mine ? 'fall' : 'fallFar');
    if (p.bumps > old.bumps) cues.add(mine ? 'bump' : 'bumpFar');
    if (!mine && p.dashes > old.dashes) cues.add('dashFar');
  }
  return [...cues];
}
