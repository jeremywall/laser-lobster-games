import type { Happening, State } from './shared.ts';
import { isBig } from './snacks.ts';
import { isRush, winners } from './words.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'rush' | 'whistle' | 'steal' | 'stealFar' | 'home' | 'homeBig' | 'homeFar' | 'bump' | 'ouch' | 'bumpFar' | 'drop' | 'hat' | 'win' | 'lose';

/** Compares two updates and works out what the clock just did. */
export function clockCues(before: State, after: State, me: string): Cue[] {
  const cues: Cue[] = [];
  const second = Math.ceil(after.clock) !== Math.ceil(before.clock);
  if (after.phase === 'ready' && (second || before.phase !== 'ready') && after.clock > 0.05) cues.push('tick');
  if (after.phase === 'play' && before.phase !== 'play') cues.push('go');
  if (after.phase === 'play' && second && after.clock > 0 && after.clock <= 5) cues.push('tick');
  if (isRush(after) && !isRush(before)) cues.push('rush');
  if (after.phase === 'break' && before.phase === 'play') cues.push('whistle');
  if (after.phase === 'over' && before.phase !== 'over') cues.push(winners(after.gulls).includes(me) ? 'win' : 'lose');
  return cues;
}

/** The noise something that happened makes: louder if it's about you. */
export function newsCue(h: Happening, me: string): Cue | null {
  switch (h.what) {
    case 'steal': case 'catch': return h.who === me ? 'steal' : 'stealFar';
    case 'home': return h.who !== me ? 'homeFar' : isBig(h.kind) ? 'homeBig' : 'home';
    case 'bump': return h.whom === me ? 'ouch' : h.who === me ? 'bump' : 'bumpFar';
    case 'drop': return h.who === me ? 'drop' : null;
  }
}
