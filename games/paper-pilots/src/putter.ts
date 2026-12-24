import type { Office } from './office.ts';
import { PUTTER_HIGH, PUTTER_LONG, PUTTER_SECONDS, PUTTER_SWING } from './tuning.ts';

/**
 * The boss's clock: a golf putter for a pendulum, swinging across the way through. Like the flying sheets, where it is depends only
 * on how long the race has been going.
 */
export interface Putter {
  /** Where it hangs from. */
  pivot: { x: number; y: number; z: number };
  head: { x: number; y: number; z: number };
  /** How far over it is, in radians, and which way it swings: across the way, at 1 or -1 times how fast it's going. */
  lean: number;
  way: { x: number; z: number };
}

export function putterAt(office: Office, time: number): Putter | null {
  const { plan, place } = office.sectionOf('boss');
  if (!plan.putter) return null;
  const pivot = place.spot(plan.putter);
  const across = place.way(1, 0);
  const turn = (time / PUTTER_SECONDS) * Math.PI * 2;
  const lean = Math.sin(turn) * PUTTER_SWING;
  const out = Math.sin(lean) * PUTTER_LONG;
  const fast = Math.cos(turn);
  return { pivot: { ...pivot, y: PUTTER_HIGH }, head: { x: pivot.x + across.x * out, y: PUTTER_HIGH - Math.cos(lean) * PUTTER_LONG, z: pivot.z + across.z * out }, lean, way: { x: across.x * fast, z: across.z * fast } };
}
