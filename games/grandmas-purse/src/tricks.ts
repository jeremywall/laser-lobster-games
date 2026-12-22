import type { ItemKind } from './items.ts';
import { onGround, STEADY } from './physics.ts';
import type { Body, Going } from './physics.ts';
import type { Spot } from './purse.ts';
import type { Zone } from './shared.ts';
import {
  BOUNCE_UP, DIZZY_STOP, DRAW_SPEED, FLOAT_SPEED, FLOAT_UP, FREEZE_STOP, INK_SPEED, LEAP_GRIP, LEAP_SPEED, LEAP_UP, PULLED_SPEED, PULLING_SPEED,
  ROLL_GRIP, ROLL_SPEED, STREAK_GRIP,
} from './tuning.ts';

/**
 * How tricks change the way items move. The server and the browser share this, so your own item does its trick
 * straight away. What tricks do to other people is in match.ts.
 */

/** These tricks are over as soon as they land. */
export const isJump = (kind: ItemKind) => kind === 'button' || kind === 'coupon' || kind === 'hairpin';
/** These only work with something to push off. */
export const needsGround = (kind: ItemKind) => kind === 'button' || kind === 'hairpin';

/** The push a trick starts with. `move` is which way they're steering, if they are. */
export function launch(b: Body, kind: ItemKind, move: readonly [number, number]): void {
  if (kind === 'button') b.vy = BOUNCE_UP;
  // From the ground it hops first. In the air it catches itself.
  if (kind === 'coupon') b.vy = onGround(b) ? FLOAT_UP : Math.max(b.vy, 0);
  if (kind === 'hairpin') {
    const push = Math.hypot(...move);
    if (push > 0.2) b.yaw = Math.atan2(move[0], move[1]);
    b.vx = Math.sin(b.yaw) * LEAP_SPEED;
    b.vz = Math.cos(b.yaw) * LEAP_SPEED;
    b.vy = LEAP_UP;
  }
}

export interface Mover {
  id: string;
  kind: ItemKind;
  /** Their trick is on. */
  tricking: boolean;
  dizzy: boolean;
  frozen: boolean;
  /** Gum that has someone stuck to it, and whoever is stuck. */
  pulling: boolean;
  pulled: boolean;
}

/** Whether a spot is in something a rival left behind. */
export const isIn = (zones: readonly Zone[], kind: Zone['kind'], id: string, at: Spot) =>
  zones.some((z) => z.kind === kind && z.by !== id && Math.hypot(at.x - z.x, at.z - z.z) <= z.size);

/** How someone moves right now. */
export function goingFor(p: Mover, b: Body, zones: readonly Zone[]): Going {
  if (p.dizzy) return { ...STEADY, skid: DIZZY_STOP };
  if (p.frozen) return { ...STEADY, skid: FREEZE_STOP };
  const going = { ...STEADY };
  if (p.tricking) {
    if (p.kind === 'coin') Object.assign(going, { speed: ROLL_SPEED, grip: ROLL_GRIP });
    if (p.kind === 'lipstick') going.speed = DRAW_SPEED;
    if (p.kind === 'coupon') Object.assign(going, { speed: FLOAT_SPEED, floats: true });
    if (p.kind === 'hairpin') going.grip = LEAP_GRIP;
  }
  if (p.pulling) going.speed *= PULLING_SPEED;
  if (p.pulled) going.speed *= PULLED_SPEED;
  if (onGround(b)) {
    if (isIn(zones, 'ink', p.id, b)) going.speed *= INK_SPEED;
    if (isIn(zones, 'streak', p.id, b)) going.grip *= STREAK_GRIP;
  }
  return going;
}
