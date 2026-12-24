import type { Happening, State } from './shared.ts';
import { isBig, SNACKS } from './snacks.ts';
import type { SnackId } from './snacks.ts';
import { isRush, winners } from './words.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'rush' | 'whistle' | 'steal' | 'stealFar' | 'home' | 'homeBig' | 'homeFar' | 'bump' | 'ouch' | 'bumpFar' | 'drop' | 'hat' | 'win' | 'lose'
  | `splat-${SnackId}` | 'splatFar' | 'point' | 'alarm' | 'robbing' | 'robbed' | 'saved' | 'glint' | 'squirt' | 'soak' | 'woof' | 'bite' | 'swing' | 'swat' | 'tangle' | 'horn' | 'wave';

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

/** The noises something that happened makes: louder if it's about you. `near` is whether you're close enough to hear the beach. */
export function newsCues(h: Happening, me: string, near: boolean): Cue[] {
  const mine = h.who === me;
  const atMe = h.whom === me || h.mates?.includes(me) === true;
  switch (h.what) {
    case 'steal': case 'catch': return [mine ? 'steal' : 'stealFar'];
    case 'home': return [!mine ? 'homeFar' : isBig(h.kind) ? 'homeBig' : 'home'];
    case 'bump': return [atMe ? 'ouch' : mine ? 'bump' : 'bumpFar'];
    case 'drop': return mine ? ['drop'] : [];
    case 'splat': return mine || near ? [`splat-${SNACKS[h.kind]!.id}`, ...(mine && h.num ? ['point' as const] : [])] : ['splatFar'];
    case 'bonk': return [atMe ? 'ouch' : mine ? 'bump' : 'bumpFar'];
    case 'rob': return atMe ? ['alarm'] : mine ? ['robbing'] : [];
    case 'robbed': return atMe ? ['robbed'] : mine ? ['steal'] : [];
    case 'saved': return atMe ? ['saved'] : [];
    case 'aim': return atMe ? ['glint'] : [];
    case 'soak': return atMe ? ['soak'] : [];
    case 'bite': return atMe ? ['bite'] : [];
    case 'swat': return atMe ? ['swat', 'ouch'] : [];
    case 'tangle': return atMe ? ['tangle'] : [];
    case 'horn': case 'wave': return [h.what];
    case 'squirt': case 'woof': case 'swing': return near ? [h.what] : [];
  }
}
