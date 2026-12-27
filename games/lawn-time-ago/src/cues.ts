import type { BoostKind } from './boxes.ts';
import type { ItemKind } from './items.ts';
import { chargeLevel } from './physics.ts';
import type { State } from './shared.ts';
import { winners } from './words.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'bump' | 'splash' | 'splashFar' | 'snip' | 'charged' | 'boost' | 'storm' | 'arrive' | 'finish' | 'win' | 'lose'
  | 'pick' | 'page' | 'grab' | 'spray' | 'ouch' | 'gotcha' | 'pop' | BoostKind | ItemKind;

/** Compares two updates and works out what just happened to you. Drifting and boosting come from the browser itself (`driftCues`). */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const was = before.mowers.find((m) => m.id === me);
  const now = after.mowers.find((m) => m.id === me);
  const second = Math.ceil(after.clock) !== Math.ceil(before.clock);
  // The banner's 3, 2, 1: the last second is GO.
  if (after.phase === 'ready' && second && after.clock > 0.5) cues.add('tick');
  // The same after a storm, where each number is a whole second.
  if (after.phase === 'set' && (second || before.phase !== 'set')) cues.add('tick');
  if (after.phase === 'play' && (before.phase === 'ready' || before.phase === 'set')) cues.add('go');
  if (after.phase === 'storm' && before.phase !== 'storm') cues.add('storm');
  if (after.lastChance > 0 && after.lastChance <= 5 && Math.ceil(after.lastChance) !== Math.ceil(before.lastChance) && now && now.finished < 0) cues.add('tick');
  after.spots.forEach((by, i) => { if (by === me && before.spots[i] !== me) cues.add('snip'); });
  if (after.phase === 'done' && before.phase !== 'done') {
    cues.add(winners(after).some((r) => r.id === me) ? 'win' : 'lose');
  }
  if (after.age === before.age && after.mowers.some((m) => m.id !== me && m.dunk > 0 && !before.mowers.find((o) => o.id === m.id)?.dunk)) cues.add('splashFar');
  if (after.race === before.race && after.mowers.some((m) => m.by === me && m.hits > (before.mowers.find((o) => o.id === m.id)?.hits ?? m.hits))) cues.add('gotcha');
  if (!was || !now || after.race !== before.race) return [...cues];
  if (now.held && !was.held) cues.add('grab');
  if (was.held && !now.held) cues.add(was.held);
  if (now.boxes > was.boxes && now.prize) cues.add('pop').add(now.prize);
  if (now.spray && !was.spray) cues.add('spray');
  if (now.hits > was.hits) cues.add('ouch');
  // Your turn to set off. Whoever's first has the "go" for that.
  if (after.phase === 'play' && now.hold === 0 && was.hold > 0) cues.add('arrive');
  if (now.finished >= 0 && was.finished < 0) cues.add('finish');
  if (now.dunk > 0 && was.dunk === 0) cues.add('splash');
  else if (now.bumps > was.bumps) cues.add('bump');
  return [...cues];
}

export interface Slide { drift: number; charge: number; boost: number }

/** What your own mower's drifting should sound like, from one frame to the next. */
export function driftCues(before: Slide, after: Slide): Cue[] {
  if (after.boost > before.boost + 0.2) return ['boost'];
  return after.drift !== 0 && chargeLevel(after.charge) > chargeLevel(before.charge) ? ['charged'] : [];
}
