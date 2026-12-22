import { nudge, onGround, keepInside } from './physics.ts';
import type { Body } from './physics.ts';
import { BACK_CORNER, groundAt, HALF_X, HALF_Z, outside, STARTS } from './purse.ts';
import type { Spot } from './purse.ts';
import type { JunkKind } from './shared.ts';
import { ITEM_HEIGHT, ITEM_RADIUS, JUNK_COUNT, JUNK_COVERS, JUNK_FALL, JUNK_GRAVITY, JUNK_RADIUS, JUNK_STOP } from './tuning.ts';

/** Loose tissues, wrappers and receipts: light things that get pushed about, fly when shoved and land on people. */

export interface Junk extends Body {
  n: number;
  kind: JunkKind;
  /** Who's under it. */
  on: string | null;
  /** Who it just came off. It can't land straight back on them. */
  from: string | null;
}

const JUNK_KINDS: readonly JunkKind[] = ['tissue', 'wrapper', 'receipt'];

export const newJunk = (n: number, kind: JunkKind, at: Spot, yaw: number): Junk => ({
  n, kind, on: null, from: null, x: at.x, y: groundAt(at.x, at.z), z: at.z, vx: 0, vy: 0, vz: 0, yaw, gone: 0,
});

/** Scatters it about the purse, clear of where people start and not all in a heap. */
export function layJunk(first: number, random: () => number): Junk[] {
  const laid: Junk[] = [];
  for (let tries = 0; laid.length < JUNK_COUNT && tries < 400; tries++) {
    const at = { x: (random() * 2 - 1) * (HALF_X - 1), z: (random() * 2 - 1) * (HALF_Z - 0.8) };
    if (outside(at.x, at.z, BACK_CORNER / 3)) continue;
    // Everything nearby gets less fussy, so it always finds room.
    const room = 1.5 - tries / 400;
    if ([...STARTS, ...laid].some((s) => Math.hypot(s.x - at.x, s.z - at.z) < room)) continue;
    laid.push(newJunk(first + laid.length, JUNK_KINDS[laid.length % JUNK_KINDS.length]!, at, random() * Math.PI * 2));
  }
  return laid;
}

/** Slides and falls, on its own. */
export function moveJunk(j: Junk, dt: number): void {
  const grounded = onGround(j);
  const slow = Math.exp(-(grounded ? JUNK_STOP : 0.8) * dt);
  j.vx *= slow;
  j.vz *= slow;
  const [wentX, wentZ] = nudge(j, j.vx * dt, j.vz * dt);
  if (!wentX) j.vx = 0;
  if (!wentZ) j.vz = 0;
  keepInside(j);
  j.yaw += (j.vx - j.vz) * dt * 0.5;
  const ground = groundAt(j.x, j.z);
  if (grounded && j.y - ground < 0.3) {
    j.y = ground;
    j.vy = 0;
    return;
  }
  j.vy = Math.max(-JUNK_FALL, j.vy - JUNK_GRAVITY * dt);
  j.y = Math.max(ground, j.y + j.vy * dt);
  if (j.y > ground) return;
  j.vy = 0;
  j.from = null;
}

/** Someone walking into it on the ground pushes it along in front of them. */
export function pushJunk(j: Junk, p: Body): void {
  const [dx, dz] = [j.x - p.x, j.z - p.z];
  const far = Math.hypot(dx, dz);
  const overlap = ITEM_RADIUS + JUNK_RADIUS - far;
  if (overlap <= 0 || !onGround(p) || !onGround(j) || Math.abs(j.y - p.y) > 0.6) return;
  const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [Math.sin(p.yaw), Math.cos(p.yaw)];
  nudge(j, nx * overlap, nz * overlap);
  keepInside(j);
  j.y = Math.max(j.y, groundAt(j.x, j.z));
  const push = p.vx * nx + p.vz * nz - (j.vx * nx + j.vz * nz);
  if (push <= 0) return;
  j.vx += nx * push * 1.1;
  j.vz += nz * push * 1.1;
}

/** Whether it's coming down on someone's head. */
export const landsOn = (j: Junk, p: Body & { id: string }) =>
  j.from !== p.id && j.vy < 0 && j.y > p.y + 0.2 && j.y < p.y + ITEM_HEIGHT && Math.hypot(j.x - p.x, j.z - p.z) < JUNK_COVERS;
