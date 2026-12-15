import type { State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'throw' | 'splatMe' | 'splatFriend' | 'coconut' | 'out' | 'power' | 'friendPower'
  | 'storm' | 'thunder' | 'ready' | 'roundOver' | 'win' | 'finish';

/** Compares two updates and works out what just happened. */
export function cuesFor(before: State, after: State, me: string): Cue[] {
  const cues = new Set<Cue>();

  if (after.phase === 'ready') {
    const second = Math.ceil(after.clock);
    if (second <= 3 && second >= 1 && (before.phase !== 'ready' || Math.ceil(before.clock) !== second)) {
      cues.add('tick');
    }
  }
  if (after.phase !== before.phase) {
    if (after.phase === 'play') cues.add('go');
    if (after.phase === 'roundOver') cues.add('roundOver');
    if (after.phase === 'done') {
      const best = Math.max(...after.apes.map((a) => a.score));
      const mine = after.apes.find((a) => a.id === me)?.score;
      cues.add(best > 0 && mine === best ? 'win' : 'finish');
    }
  }
  if (after.round !== before.round) return [...cues]; // Everything else was reset.

  if (after.phase === 'play' && before.storm < 1 && after.storm >= 1) cues.add('storm');
  if (after.phase === 'play' && after.storm >= 1 && Math.floor(after.clock / 12) > Math.floor(before.clock / 12)) {
    cues.add('thunder');
  }

  for (const poop of after.poops) {
    if (!before.poops.some((p) => p.id === poop.id)) cues.add('throw');
  }

  for (const a of after.apes) {
    const old = before.apes.find((other) => other.id === a.id);
    if (!old) continue;
    if (old.alive && !a.alive) cues.add('out');
    else if (a.hearts < old.hearts) cues.add(a.id === me ? 'splatMe' : 'splatFriend');
    if (old.powers.includes('shield') && !a.powers.includes('shield') && a.alive) cues.add('coconut');
    if (a.alive && old.reload > 0 && a.reload === 0 && a.id === me) cues.add('ready');
  }

  // A power-up that vanished right next to someone was picked up, not timed out.
  if (after.phase === 'play') {
    for (const item of before.pickups) {
      if (after.pickups.some((other) => other.id === item.id)) continue;
      const [nearest] = after.apes
        .filter((a) => a.alive)
        .map((a) => ({ id: a.id, distance: Math.hypot(a.x - item.x, a.z - item.z) }))
        .sort((a, b) => a.distance - b.distance);
      if (nearest && nearest.distance < 4.5) cues.add(nearest.id === me ? 'power' : 'friendPower');
    }
  }
  return [...cues];
}
