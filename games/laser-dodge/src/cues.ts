import { RADIUS } from './shared.ts';
import type { State } from './shared.ts';

/** Something worth making a noise about. */
export type Cue =
  | 'tick' | 'go' | 'warn' | 'laser' | 'sweep' | 'zapMe' | 'zapFriend'
  | 'power' | 'friendPower' | 'shield' | 'bump' | 'roundOver' | 'win' | 'finish';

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
    if (after.phase === 'dodge') cues.add('go');
    if (after.phase === 'roundOver') cues.add('roundOver');
    if (after.phase === 'done') {
      const best = Math.max(...after.players.map((p) => p.score));
      const mine = after.players.find((p) => p.id === me)?.score;
      cues.add(best > 0 && mine === best ? 'win' : 'finish');
    }
  }
  if (after.round !== before.round) return [...cues]; // Everything else was reset.

  for (const laser of after.lasers) {
    const old = before.lasers.find((l) => l.id === laser.id);
    if (!old) cues.add('warn');
    else if (old.warning && !laser.warning) cues.add(laser.kind === 'line' ? 'laser' : 'sweep');
  }

  for (const p of after.players) {
    const old = before.players.find((other) => other.id === p.id);
    if (!old) continue;
    if (old.alive && !p.alive) cues.add(p.id === me ? 'zapMe' : 'zapFriend');
    if (p.alive && old.powers.includes('shield') && !p.powers.includes('shield')) cues.add('shield');
    if (p.knocked && !old.knocked) cues.add('bump');
  }

  // A power-up that vanished right next to someone was picked up, not timed out.
  if (after.phase === 'dodge') {
    for (const item of before.pickups) {
      if (after.pickups.some((other) => other.id === item.id)) continue;
      const [nearest] = after.players
        .filter((p) => p.alive)
        .map((p) => ({ id: p.id, distance: Math.hypot(p.x - item.x, p.y - item.y) }))
        .sort((a, b) => a.distance - b.distance);
      if (nearest && nearest.distance < RADIUS * 2 + 1) {
        cues.add(nearest.id === me ? 'power' : 'friendPower');
      }
    }
  }
  return [...cues];
}
