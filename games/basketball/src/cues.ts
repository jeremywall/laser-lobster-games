import type { GameEvent, State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'tipoff' | 'bounce' | 'squeak' | 'swish' | 'make' | 'clank' | 'dunk' | 'block' | 'steal' | 'swipe'
  | 'fire' | 'roar' | 'buzzer' | 'whistle' | 'pass' | 'catch' | 'jump' | 'spin' | 'win' | 'lose';

const BY_EVENT: Partial<Record<GameEvent['kind'], Cue[]>> = {
  tipoff: ['whistle'],
  swish: ['swish', 'roar'],
  make: ['make', 'roar'],
  dunk: ['dunk', 'roar'],
  clank: ['clank'],
  dunkMiss: ['clank'],
  block: ['block'],
  steal: ['steal'],
  swipe: ['swipe'],
  fire: ['fire'],
  buzzer: ['buzzer'],
  shotClock: ['buzzer'],
  out: ['whistle'],
  overtime: ['whistle'],
  pass: ['pass'],
  catch: ['catch'],
  jump: ['squeak'],
  spin: ['spin', 'squeak'],
};

/** The noises for what happened between two states, for the person whose lobster is `me`. */
export function cuesFor(before: State, after: State, me: string | null): Cue[] {
  const cues: Cue[] = [];
  const seen = before.events.at(-1)?.n ?? 0;
  for (const e of after.events) {
    if (e.n <= seen) continue;
    for (const c of BY_EVENT[e.kind] ?? []) if (!cues.includes(c)) cues.push(c);
  }
  if (after.phase === 'ready' && Math.ceil(after.clock) !== Math.ceil(before.clock) && after.clock > 0.2) cues.push('tick');
  if (after.phase === 'done' && before.phase !== 'done') {
    const team = after.roster.find((r) => r.id === me)?.team;
    if (team !== undefined) cues.push(after.winner === team ? 'win' : 'lose');
  }
  // A loose ball hitting the floor.
  if (before.ball.flight?.kind === 'loose' && !after.ball.flight && !after.ball.holder) cues.push('bounce');
  return cues;
}
