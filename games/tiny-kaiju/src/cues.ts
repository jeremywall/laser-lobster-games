import type { MonsterKind, State } from './shared.ts';
import { isCity, lotsFor } from './town.ts';
import type { TownEvent } from './town.ts';

/** What each monster's power sounds like. The same but quieter for other people's. */
const POWER_CUES = { lizard: 'soda', crab: 'heave', hamster: 'roll', moth: 'gust', frog: 'tongue', dino: 'spin' } as const satisfies Record<MonsterKind, string>;
export type PowerCue = (typeof POWER_CUES)[MonsterKind];
export const powerCue = (kind: MonsterKind): PowerCue => POWER_CUES[kind];

/** Something worth making a noise about. The countdown's ticks, and your own hop, come from the client, and so does your own power. */
export type Cue =
  | 'go' | 'finish' | 'win' | 'crack' | 'pop' | 'topple' | 'land' | 'smash' | 'smashFar' | 'knock' | 'knocked' | 'points'
  | 'quake' | 'crash' | 'honk' | 'meow' | 'shadow' | 'paw' | 'bored' | 'yowl' | 'batted'
  | PowerCue | `${PowerCue}Far` | 'pushed' | 'derail' | 'back' | 'army' | 'dart' | 'toy' | 'steps' | 'open' | 'pause' | 'clear' | 'box' | 'boxFar' | 'fall' | 'climb';

/** Compares two updates, and what happened to the town between them, and works out what to play. */
export function cuesFor(before: State, after: State, town: readonly TownEvent[], me: string): Cue[] {
  const cues = new Set<Cue>();
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('finish');
    if (after.phase === 'over') cues.add(after.winners.includes(me) ? 'win' : 'finish');
  }
  const lots = town.length > 0 ? lotsFor(after.round) : [];
  for (const { type, i } of town) {
    const huge = lots[i]?.kind === 'skyscraper';
    if (type === 'topple') cues.add(huge ? 'quake' : 'topple');
    else if (type === 'land') cues.add(huge ? 'crash' : 'land');
    else if (type !== 'flat') cues.add(type);
    // All the little cars hoot when something comes down in the city.
    else if (isCity(after.round)) cues.add('honk');
  }
  const [was, now] = [before.dad, after.dad];
  if (now && (now.stage !== was?.stage || now.n !== was.n)) cues.add(now.stage === 'look' ? 'open' : now.stage);
  // Only once he's really looked: if he just stopped at the door, his footsteps going away say enough.
  if (!now && was?.stage === 'look' && after.phase === 'play') cues.add('clear');
  if (after.train.derails > before.train.derails) cues.add('derail');
  if (before.train.away && !after.train.away && after.phase === 'play') cues.add('back');
  const isNew = <T extends { n: number }>(list: readonly T[], old: readonly T[]) => list.some((one) => !old.some((o) => o.n === one.n));
  if (after.army.length > 0 && before.army.length === 0) cues.add('army');
  if (after.phase === 'play' && isNew(before.army, after.army)) cues.add('toy');
  if (isNew(after.flying.filter((f) => f.what === 'dart'), before.flying)) cues.add('dart');
  const [cat, wasCat] = [after.cat, before.cat];
  if (cat && !wasCat) cues.add('meow');
  if (cat?.paw && !wasCat?.paw) cues.add('shadow');
  if (cat && wasCat && cat.swipes > wasCat.swipes) cues.add('paw');
  if (cat?.stage === 'leaves' && wasCat?.stage !== 'leaves') cues.add(cat.shooed ? 'yowl' : 'bored');
  for (const p of after.players) {
    const old = before.players.find((o) => o.id === p.id);
    if (!old) continue;
    const mine = p.id === me;
    if (p.smashes > old.smashes) cues.add(mine ? 'smash' : 'smashFar');
    if (p.powers > old.powers) cues.add(mine ? powerCue(p.kind) : `${powerCue(p.kind)}Far`);
    if (p.knocks > old.knocks) cues.add(mine ? 'knocked' : 'knock');
    else if (mine && p.flung > old.flung) cues.add('pushed');
    if (p.caught > old.caught) cues.add(mine ? 'box' : 'boxFar');
    if (mine && p.falls > old.falls) cues.add('fall');
    if (mine && p.batted > old.batted) cues.add('batted');
    if (mine && p.status === 'in' && old.status !== 'in' && after.phase === 'play') cues.add('climb');
    if (mine && p.score > old.score) cues.add('points');
  }
  return [...cues];
}
