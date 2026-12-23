import type { Meal, State, Trick, TroubleKind } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'creak' | 'chomp' | 'turn' | 'grab' | 'slip' | 'pop' | 'popMe' | 'out' | 'pull' | 'shake' | 'giggle' | 'nudged' | 'hop'
  | 'pick' | 'point' | 'roundOver' | 'win' | 'finish' | Trick | 'chill' | 'chilled' | 'drip' | 'pour' | 'rub' | 'squash' | 'poof'
  | 'crunch' | 'munch' | 'yum' | 'jiggle' | 'tumble' | 'fumble' | 'fall' | 'splat' | 'count' | 'pickup';

const BITES: Record<Meal, Cue> = { burrito: 'chomp', taco: 'crunch', sub: 'munch' };
const WARNINGS: Record<TroubleKind, Cue> = { sauce: 'drip', squeeze: 'rub', flip: 'jiggle' };
const STARTS: Record<TroubleKind, Cue> = { sauce: 'pour', squeeze: 'squash', flip: 'tumble' };
/** The eater says how good it is after every this many bites. */
const YUM_EVERY = 3;

/** Everyone with the best score, if anyone's scored. */
export function winners(state: Pick<State, 'players'>): string[] {
  if (state.players.length === 1) return [state.players[0]!.id];
  const best = Math.max(0, ...state.players.map((p) => p.score));
  return best > 0 ? state.players.filter((p) => p.score === best).map((p) => p.id) : [];
}

/** Compares two updates and works out what just happened. Your own hop comes from the browser itself. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();
  const second = Math.ceil(after.clock);
  if ((after.phase === 'ready' || after.phase === 'pick') && second <= 3 && second >= 1 && (before.phase !== after.phase || Math.ceil(before.clock) !== second)) cues.add('tick');
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'scores') cues.add('roundOver');
    if (after.phase === 'done') cues.add(winners(after).includes(me) ? 'win' : 'finish');
  }
  if (after.round !== before.round) return [...cues]; // Everything else was reset.

  if (after.bite && !before.bite) cues.add('creak');
  if (after.bites > before.bites) {
    cues.add(BITES[after.meal]);
    if (after.bites % YUM_EVERY === 0) cues.add('yum');
  }
  if (after.turning !== null && before.turning === null) cues.add('turn');

  const [trouble, was] = [after.trouble, before.trouble];
  if (trouble && !was) cues.add(WARNINGS[trouble.kind]);
  if (trouble && trouble.left === 0 && was && was.left > 0) cues.add(STARTS[trouble.kind]);
  const [drop, wasDrop] = [after.drop, before.drop];
  if (drop && drop.stage !== wasDrop?.stage) cues.add(drop.stage === 'floor' ? 'splat' : drop.stage);
  // Four, three, two, one…
  if (drop?.stage === 'floor' && wasDrop?.stage === 'floor' && drop.left > 0 && Math.ceil(drop.left) !== Math.ceil(wasDrop.left)) cues.add('count');
  // Someone fell for a decoy.
  const splitting = (id: string) => after.players.some((p) => p.id === id && p.doing === 'rice');
  if (before.decoys.some(([n, owner]) => splitting(owner) && after.decoys.every((d) => d[0] !== n))) cues.add('poof');

  for (const p of after.players) {
    const was = before.players.find((o) => o.id === p.id);
    if (!was) continue;
    const mine = p.id === me;
    if (p.mode === 'ghost' && was.mode !== 'ghost') cues.add(mine ? 'popMe' : 'pop');
    if (p.mode === 'hang' && was.mode !== 'hang') cues.add('out');
    if (mine && p.mode === 'floor' && was.mode !== 'floor') cues.add('out');
    if (p.pulls > was.pulls || (was.mode === 'floor' && p.mode === 'in')) cues.add('pull');
    if (p.shakes > was.shakes) cues.add('shake');
    if (p.tricks > was.tricks && p.doing) cues.add(p.doing);
    if (p.chills > was.chills) cues.add(mine ? 'chilled' : 'chill');
    if (p.nudged > was.nudged) cues.add(mine ? 'nudged' : 'giggle');
    if (mine && p.slips > was.slips) cues.add('slip');
    if (mine && ((p.stuck && !was.stuck) || (p.holds && !was.holds))) cues.add('grab');
    if (mine && p.haunted > was.haunted) cues.add('point');
    if (!mine && p.hops > was.hops) cues.add('hop');
  }
  // Someone being haunted giggles along with whoever did it.
  if (cues.has('nudged')) cues.add('giggle');
  return [...cues];
}
