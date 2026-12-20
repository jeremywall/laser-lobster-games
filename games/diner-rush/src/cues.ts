import { facingTile, FOODS, kitchen, starsFor } from './shared.ts';
import type { State } from './shared.ts';

/** Something worth making a noise about, once. */
export type Cue =
  | 'tick' | 'go' | 'bell' | 'served' | 'missed' | 'fire' | 'out' | 'pickup' | 'drop' | 'great' | 'good' | 'flop';

/** A sound that keeps going while something is happening. */
export type Loop = 'chop' | 'sizzle' | 'bubble' | 'blend' | 'wash' | 'spray' | 'alarm';

/** Seconds that tick: the countdown, and the last few seconds of the shift. */
const TICK_FROM: Record<State['phase'], number> = { ready: 3, shift: 5, done: 0 };

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues: Cue[] = [];
  const second = Math.ceil(after.clock);
  const newSecond = before.phase !== after.phase || Math.ceil(before.clock) !== second;
  if (newSecond && second >= 1 && second <= TICK_FROM[after.phase]) cues.push('tick');

  if (after.phase !== before.phase) {
    if (after.phase === 'shift') cues.push('go');
    if (after.phase === 'done') {
      const stars = starsFor(after.money, after.goals);
      cues.push(stars === 3 ? 'great' : stars > 0 ? 'good' : 'flop');
    }
  }
  const oldTickets = new Set(before.tickets.map((t) => t.id));
  if (after.tickets.some((t) => !oldTickets.has(t.id))) cues.push('bell');
  if (after.served > before.served) cues.push('served');
  if (after.missed > before.missed) cues.push('missed');

  const fires = (s: State) => new Set(s.tiles.filter((t) => t.fire).map((t) => t.i));
  const was = fires(before);
  const now = fires(after);
  if ([...now].some((i) => !was.has(i))) cues.push('fire');
  if ([...was].some((i) => !now.has(i)) && after.phase === 'shift') cues.push('out');

  const mine = (s: State) => s.cooks.find((c) => c.id === me)?.held ?? null;
  const had = mine(before);
  const has = mine(after);
  if (after.served === before.served) {
    if (!had && has) cues.push('pickup');
    else if (had && !has) cues.push('drop');
  }
  return cues;
}

/** What's going on in the kitchen right now, for the sounds that keep going. */
export function loopsFor(state: State): Set<Loop> {
  const loops = new Set<Loop>();
  if (state.phase !== 'shift') return loops;
  const k = kitchen(state.kitchen);
  const at = new Map(state.tiles.map((t) => [t.i, t]));
  for (const t of state.tiles) {
    const kind = k.kinds[t.i];
    if (t.fire) loops.add('alarm');
    const item = t.item;
    if (item?.k !== 'food' || FOODS[item.f].cook !== kind) continue;
    if (kind === 'grill' || kind === 'griddle') loops.add('sizzle');
    if (kind === 'fryer') loops.add('bubble');
    if (kind === 'blender' && item.s !== 'cooked') loops.add('blend');
  }
  for (const c of state.cooks) {
    if (!c.using) continue;
    const t = facingTile(k, c.x, c.y, c.facing);
    if (t === null) continue;
    const tile = at.get(t);
    const kind = k.kinds[t];
    if (tile?.fire) {
      if (c.held?.k === 'ext') loops.add('spray');
    } else if (kind === 'board' && tile?.item?.k === 'food' && FOODS[tile.item.f].chop && tile.item.s === 'raw') {
      loops.add('chop');
    } else if (kind === 'sink' && tile?.n) {
      loops.add('wash');
    }
  }
  return loops;
}
