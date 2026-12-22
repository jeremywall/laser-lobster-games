import { vanDistance } from './hotel.ts';
import type { TrapState } from './shared.ts';
import { CLEAN_REACH, TRAP_REACH, VAN_REACH } from './tuning.ts';

/**
 * What the one Use button does right now. The server acts on it and the browser puts it on the
 * button, so the hint always says what will happen.
 */
export type Use =
  | { does: 'clean'; who: string }
  | { does: 'pickUp' | 'open'; trap: number }
  | { does: 'slide' | 'bank' };

/** Slimed, or possessed: the hair dryer sees to both. */
interface Someone { id: string; x: number; z: number; slimed: boolean; possessed: boolean }
/** `ghosts` is how many are inside. */
interface SomeTrap { id: number; x: number; z: number; state: TrapState; ghosts: number; home: boolean; carrier: string | null }

/** `locked` is whether their beam is holding a ghost: then Use won't pick up a trap and drop the ghost. */
export function whatUse(
  me: Someone & { locked: boolean }, others: readonly Someone[], traps: readonly SomeTrap[],
): Use | null {
  const carried = traps.find((t) => t.carrier === me.id);
  if (carried) return carried.ghosts > 0 && vanDistance(me) <= VAN_REACH ? { does: 'bank' } : { does: 'slide' };

  const nearest = <T extends { x: number; z: number }>(list: readonly T[], reach: number): T | undefined => {
    let best: T | undefined;
    let bestFar = reach;
    for (const o of list) {
      const far = Math.hypot(o.x - me.x, o.z - me.z);
      if (far <= bestFar) [best, bestFar] = [o, far];
    }
    return best;
  };
  const friend = nearest(others.filter((p) => p.id !== me.id && (p.slimed || p.possessed)), CLEAN_REACH);
  if (friend) return { does: 'clean', who: friend.id };
  const trap = nearest(traps.filter((t) => t.carrier === null), TRAP_REACH);
  if (!trap) return null;
  // Shut on the floor with room inside: it's been slid into place, so open it.
  if (trap.state === 'closed' && !trap.home) return { does: 'open', trap: trap.id };
  return me.locked ? null : { does: 'pickUp', trap: trap.id };
}
