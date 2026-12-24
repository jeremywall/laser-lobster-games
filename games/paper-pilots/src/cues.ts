import { isOn } from './office.ts';
import type { Office } from './office.ts';
import type { Happening, State } from './shared.ts';
import type { Surprise } from './surprise.ts';
import { BAND, STICKY, SUPPLIES } from './supplies.ts';
import { CRUMPLES } from './tuning.ts';
import { surpriseText, winners } from './words.ts';

/** Something worth making a noise about. */
export type Cue = 'crumple' | 'tape' | 'splash' | 'dry' | 'sheet' | 'switchOn' | 'switchOff' | 'find' | 'empty' | 'throw' | 'throwFar' | 'nobody' | 'stuck' | 'ping' | 'clip' | 'gotThem' | 'tick' | 'go' | 'boost' | 'hurry' | 'whistle' | 'crash' | 'crashFar' | 'shred' | 'shredFar' | 'print' | 'checkpoint' | 'out' | 'outFar' | 'pick' | 'toggle' | 'bump' | 'bounce' | 'win' | 'lose'
  | 'bat' | 'batFar' | 'gobble' | 'gobbleFar' | 'putt' | 'cat' | 'vacuum' | 'sprinklers' | 'cleaner' | 'dress';

/** The race it's all happening in: which switch is which, and what the surprises are. */
export interface Where { office: Office; surprises: readonly Surprise[] }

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

/** Whether a switch somebody flew through turned its fan on, or off. */
const turnsOn = (h: Happening, office: Office) => { const s = office.switches[h.num ?? 0]; return !!s && isOn(s.fan, 1 << (h.num ?? 0)); };

/** The noise something that happened makes: quieter if it isn't about you. */
export function newsCue(h: Happening, me: string, { office, surprises }: Where): Cue | null {
  const mine = h.who === me;
  switch (h.what) {
    case 'boost': return mine ? 'boost' : null;
    case 'crash': return mine ? 'crash' : 'crashFar';
    case 'shred': return mine ? 'shred' : 'shredFar';
    case 'print': return mine ? 'print' : null;
    case 'out': return mine ? 'out' : 'outFar';
    case 'crumple': case 'tape': case 'splash': case 'dry': case 'sheet': case 'find': case 'empty': case 'nobody': return mine ? h.what : null;
    case 'switch': return mine ? (turnsOn(h, office) ? 'switchOn' : 'switchOff') : null;
    case 'throw': return mine ? 'throw' : 'throwFar';
    case 'hit': return mine ? (h.num === STICKY ? 'stuck' : h.num === BAND ? 'ping' : 'clip') : h.by === me ? 'gotThem' : null;
    case 'bat': return mine ? 'bat' : 'batFar';
    case 'vacuum': return mine ? 'gobble' : 'gobbleFar';
    case 'putt': return mine ? 'putt' : null;
    case 'surprise': return surprises[h.num ?? 0]?.kind ?? null;
  }
}

/** A note about something that happened, or null if it isn't worth one. */
export function noteFor(h: Happening, me: string, nameOf: (id: string) => string, { office, surprises }: Where): string | null {
  const mine = h.who === me;
  switch (h.what) {
    case 'boost': return mine ? '🚀 Perfect throw!' : null;
    case 'crash': return mine ? '🖨️ Down! Printing you again…' : null;
    case 'shred': return mine ? '🎊 Shredded! Printing you again…' : `🎊 ${nameOf(h.who)} got shredded!`;
    case 'out': return mine ? null : h.num === 0 ? `🪟 ${nameOf(h.who)} is out of the window! 20 seconds left!` : `🪟 ${nameOf(h.who)} is out!`;
    case 'crumple': return !mine ? null : h.num === CRUMPLES ? '📄 As crumpled as paper gets! Fly past some tape' : h.num === 1 ? '📄 Crumpled! Fly past some tape to get flat' : '📄 Crumpled again!';
    case 'tape': return mine ? '✨ Taped up flat, good as new!' : null;
    case 'splash': return mine ? `${h.num ? '💦 Soaked!' : '☕ Soggy!'} Fly over something hot to dry off` : null;
    case 'dry': return mine ? '♨️ Dry again!' : null;
    case 'sheet': return mine ? '📄 Hit by a flying sheet!' : null;
    case 'switch': return mine ? (turnsOn(h, office) ? '💨 Fan on for 6 seconds!' : '💨 Fan off for 6 seconds!') : null;
    case 'find': return mine ? `${SUPPLIES[h.num ?? 0]!.emoji} ${SUPPLIES[h.num ?? 0]!.name}: ${SUPPLIES[h.num ?? 0]!.says}!` : null;
    case 'empty': return mine ? '🕸️ Nothing in that drawer!' : null;
    case 'nobody': return mine ? 'Nobody’s near enough to throw it at!' : null;
    case 'hit': {
      const thrower = nameOf(h.by ?? '');
      if (mine) return h.num === STICKY ? `🗒️ ${thrower} stuck a note on you!` : h.num === BAND ? `➰ ${thrower} pinged you with a rubber band!` : `📎 ${thrower} clipped your nose! Pull up!`;
      return h.by === me ? `${SUPPLIES[h.num ?? 0]!.emoji} Got ${nameOf(h.who)}!` : null;
    }
    case 'bat': return mine ? '🐈 Batted by the cat!' : null;
    case 'vacuum': return mine ? '🤖 Gobbled up by the vacuum! Printing you again…' : `🤖 The vacuum got ${nameOf(h.who)}!`;
    case 'putt': return mine ? '⛳ Fore! Whacked by the boss’s putter!' : null;
    case 'surprise': { const s = surprises[h.num ?? 0]; return s ? surpriseText(s, office) : null; }
    case 'print': case 'throw': return null;
  }
}
