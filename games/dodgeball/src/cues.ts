import type { GameEvent, State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'whistle' | 'longWhistle' | 'doubleWhistle' | 'bounce' | 'throw' | 'whoosh' | 'smack' | 'thwump' | 'thunk'
  | 'ooh' | 'roar' | 'cheer' | 'buzzer' | 'win' | 'lose';

const BY_EVENT: Partial<Record<GameEvent['kind'], Cue[]>> = {
  start: ['longWhistle'],
  hit: ['smack'],
  high: ['thunk'],
  catch: ['thwump', 'roar'],
  deflect: ['thunk'],
  line: ['whistle'],
  lineLive: ['whistle'],
  near: ['ooh'],
  stallWarn: ['doubleWhistle'],
  stall: ['whistle'],
  timeUp: ['buzzer'],
  sudden: ['doubleWhistle'],
  round: ['longWhistle'],
  comeback: ['roar'],
};

/** The noises for what happened between two states, for the person whose player is `me`. */
export function cuesFor(before: State, after: State, me: string | null): Cue[] {
  const cues: Cue[] = [];
  const add = (c: Cue) => { if (!cues.includes(c)) cues.push(c); };
  const seen = before.events.at(-1)?.n ?? 0;
  const myTeam = after.roster.find((r) => r.id === me)?.team;
  for (const e of after.events) {
    if (e.n <= seen) continue;
    for (const c of BY_EVENT[e.kind] ?? []) add(c);
    if (e.kind === 'throw') add(e.fast ? 'whoosh' : 'throw');
    // A teammate coming back in: your bench cheers.
    if (e.kind === 'back' && e.team === myTeam) add('cheer');
  }
  if (after.phase === 'ready' && Math.ceil(after.clock) !== Math.ceil(before.clock) && after.clock > 0.2 && after.clock < 3.2) add('tick');
  if (after.phase === 'done' && before.phase !== 'done' && myTeam !== undefined) add(after.winner === myTeam ? 'win' : 'lose');
  return cues;
}
