import type { Happening, State } from './shared.ts';
import { winners } from './words.ts';

/** Something worth making a noise about. */
export type Cue = 'tick' | 'go' | 'boost' | 'hurry' | 'whistle' | 'crash' | 'crashFar' | 'shred' | 'shredFar' | 'print' | 'checkpoint' | 'out' | 'outFar' | 'pick' | 'toggle' | 'bump' | 'bounce' | 'win' | 'lose';

/** Compares two updates and works out what the clock just did, and whether you passed a checkpoint. */
export function clockCues(before: State, after: State, me: string): Cue[] {
  const cues: Cue[] = [];
  const second = Math.ceil(after.clock) !== Math.ceil(before.clock);
  if (after.phase === 'ready' && (second || before.phase !== 'ready') && after.clock > 0.05) cues.push('tick');
  if (after.phase === 'race' && before.phase !== 'race') cues.push('go');
  if (after.phase === 'race' && after.last && !before.last) cues.push('hurry');
  else if (after.phase === 'race' && after.last && second && after.clock > 0 && after.clock <= 5) cues.push('tick');
  if (after.phase === 'break' && before.phase === 'race') cues.push('whistle');
  if (after.phase === 'over' && before.phase !== 'over') cues.push(winners(after.results ?? []).includes(me) ? 'win' : 'lose');
  const cp = (s: State) => s.planes.find((p) => p.id === me)?.cp ?? 0;
  if (after.phase === 'race' && before.phase === 'race' && cp(after) > cp(before)) cues.push('checkpoint');
  return cues;
}

/** The noise something that happened makes: quieter if it isn't about you. */
export function newsCue(h: Happening, me: string): Cue | null {
  const mine = h.who === me;
  switch (h.what) {
    case 'boost': return mine ? 'boost' : null;
    case 'crash': return mine ? 'crash' : 'crashFar';
    case 'shred': return mine ? 'shred' : 'shredFar';
    case 'print': return mine ? 'print' : null;
    case 'out': return mine ? 'out' : 'outFar';
  }
}

/** A note about something that happened, or null if it isn't worth one. */
export function noteFor(h: Happening, me: string, nameOf: (id: string) => string): string | null {
  const mine = h.who === me;
  switch (h.what) {
    case 'boost': return mine ? '🚀 Perfect throw!' : null;
    case 'crash': return mine ? '🖨️ Down! Printing you again…' : null;
    case 'shred': return mine ? '🎊 Shredded! Printing you again…' : `🎊 ${nameOf(h.who)} got shredded!`;
    case 'out': return mine ? null : h.num === 0 ? `🪟 ${nameOf(h.who)} is out of the window! 20 seconds left!` : `🪟 ${nameOf(h.who)} is out!`;
    case 'print': return null;
  }
}
