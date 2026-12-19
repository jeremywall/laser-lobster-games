/**
 * The ball physics, run by the server (and by the bots and your own browser, to look ahead).
 * Balls roll with friction and slopes, bounce off walls and each other, ride belts and
 * turntables, fly when thrown, and are pushed about by the moving obstacles.
 *
 * Everything here works on plain values, so the tests can run it without a server.
 */
import type { Hazard, Hole, Mover, Pad, Pt } from './holes.ts';
import {
  CANNON_HOLD, cannonAim, crabAt, erupting, eruptionStarts, flipperAngle, hazardShift, krakenSlams, MUZZLE,
  MUZZLE_HEIGHT, tiltSlope, turntableBar, windmillShut,
} from './obstacles.ts';
import { BALL_RADIUS, clamp } from './shared.ts';
import type { BallMode, EventKind, PowerKind } from './shared.ts';

// Change these to tune how balls move.
/** Rolling slows by this much a second, every second... */
export const FRICTION = 3;
/** ...plus this share of its speed, so fast balls slow quickly at first. */
export const DRAG = 0.35;
/** How hard slopes pull: the rise per unit times this is the pull in units a second². */
export const SLOPE_PULL = 10;
/** A ball can rest on a slope that pulls less than this. Steeper, and it rolls. */
export const GRIP = 1.2;
/** On a slope steeper than GRIP, rolling friction is this share of FRICTION. */
export const STEEP_FRICTION = 0.4;
/** Slower than this, and on a gentle enough slope, a ball stops. */
export const REST_SPEED = 0.12;
export const GRAVITY = 18;
/** How much speed a wall bounce keeps. */
export const WALL_BOUNCE = 0.75;
/** How much speed two balls keep between them when they bonk. */
export const BALL_BOUNCE = 0.92;
/** Walls are this high; a flying ball higher than this above the floor goes over. */
export const WALL_HEIGHT = 0.5;
/** A ball rolls up a step at most this high. Higher is a wall. */
export const STEP_UP = 0.6;
/** Landing from a flight keeps this share of its speed across the ground. */
export const LANDING_KEEP = 0.5;
/** The cup catches a ball whose middle comes this close... */
export const CUP_RADIUS = 0.42;
/** ...going slower than this. Faster, and it skips over. */
export const CUP_SPEED = 7;
/** The windmill's blades knock balls back at this speed. */
export const SWAT = 9;
/** The kraken's slam throws balls up and out at these speeds. */
export const SLAM_UP = 7;
export const SLAM_OUT = 5;
/** An eruption pops balls up and out at these. */
export const ERUPT_UP = 10;
export const ERUPT_OUT = 6;
/** A Magnet ball is pulled towards the cup this hard, within MAGNET_RANGE. */
export const MAGNET_PULL = 6;
export const MAGNET_RANGE = 6;
/** Physics runs in steps this long, so fast balls don't pass through walls. */
export const STEP = 0.01;
/** Flippers and the turntable's bar are this thick. */
const BAR = 0.18;
/** A cannon's mouth swallows a ball whose middle comes this close. */
const MOUTH = 0.9;

export interface LoopRun {
  /** Which mover. */
  index: number;
  /** Seconds in, and how long it takes. */
  time: number;
  lasts: number;
  /** Making it round, or rolling back. */
  ok: boolean;
  /** How far round it gets, 0 to 1 (0.5 is the top). */
  peak: number;
  speed: number;
}

export interface Ball {
  x: number;
  /** The bottom of the ball. */
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  air: boolean;
  mode: BallMode;
  still: boolean;
  /** Seconds in the cannon, or sinking in a splash. */
  timer: number;
  /** Which cannon it's in. */
  cannon: number;
  loopRun: LoopRun | null;
  /** The power-up this shot is using. */
  power: PowerKind | null;
  /** Bounced off something since the shot (for Sticky). */
  bounced: boolean;
  /** How it went in the water, lava or void. */
  splash: 'splash' | 'lava' | 'void' | null;
}

export function newBall(x: number, y: number, z: number): Ball {
  return {
    x, y, z, vx: 0, vy: 0, vz: 0, r: BALL_RADIUS, air: false, mode: 'roll', still: true, timer: 0, cannon: -1,
    loopRun: null, power: null, bounced: false, splash: null,
  };
}

export type Emit = (kind: EventKind, x: number, z: number) => void;

// --- The floor ---

export function padHeight(p: Pad, x: number, z: number, t: number): number {
  return p.y + (p.sx ?? 0) * (x - p.x0) + (p.sz ?? 0) * (z - p.z0) + (p.tilt ? tiltSlope(p, t) * (x - p.tilt.x) : 0);
}

const onPad = (p: Pad, x: number, z: number) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1;

/** The highest pad at (x, z), or null over nothing. */
export function padAt(hole: Hole, x: number, z: number, t: number): { pad: Pad; y: number } | null {
  let best: { pad: Pad; y: number } | null = null;
  for (const pad of hole.pads) {
    if (!onPad(pad, x, z)) continue;
    const y = padHeight(pad, x, z, t);
    if (!best || y > best.y) best = { pad, y };
  }
  return best;
}

export function floorAt(hole: Hole, x: number, z: number, t: number): number | null {
  return padAt(hole, x, z, t)?.y ?? null;
}

/** The pull of the slope at (x, z), in units a second². */
function slopePull(pad: Pad, t: number): [number, number] {
  const sx = (pad.sx ?? 0) + (pad.tilt ? tiltSlope(pad, t) : 0);
  return [-sx * SLOPE_PULL, -(pad.sz ?? 0) * SLOPE_PULL];
}

/** How fast the floor itself moves at (x, z): belts and turntables. */
export function surfaceAt(hole: Hole, x: number, z: number): [number, number] {
  for (const m of hole.movers) {
    if (m.kind === 'conveyor' && x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1) return [m.vx, m.vz];
    if (m.kind === 'turntable') {
      const dx = x - m.x;
      const dz = z - m.z;
      if (dx * dx + dz * dz <= m.r * m.r) return [m.spin * dz, -m.spin * dx];
    }
  }
  return [0, 0];
}

/** The lowest anything goes: below this, a ball has fallen into the void. */
export function voidY(hole: Hole): number {
  return Math.min(...hole.pads.map((p) => p.y)) - 5;
}

/** The hole's floor, from corner to corner, with a margin: past it is out of bounds. */
export function bounds(hole: Hole): [number, number, number, number] {
  return [
    Math.min(...hole.pads.map((p) => p.x0)) - 4, Math.min(...hole.pads.map((p) => p.z0)) - 4,
    Math.max(...hole.pads.map((p) => p.x1)) + 4, Math.max(...hole.pads.map((p) => p.z1)) + 4,
  ];
}

export function hazardRect(h: Hazard, t: number): [number, number, number, number] {
  const shift = hazardShift(h, t);
  return [h.x0 + shift, h.z0, h.x1 + shift, h.z1];
}

/** The water or lava a ball at (x, y, z) is in, if any. */
export function hazardAt(hole: Hole, x: number, y: number, z: number, onFloor: boolean, t: number): Hazard | null {
  for (const h of hole.hazards) {
    const [x0, z0, x1, z1] = hazardRect(h, t);
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    if (h.y === undefined ? onFloor : y <= h.y + 0.05) return h;
  }
  return null;
}

// --- Walls ---

/** Every wall as segments. */
export function wallSegments(hole: Hole): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  for (const w of hole.walls) {
    for (let i = 0; i + 1 < w.pts.length; i++) out.push([w.pts[i]!, w.pts[i + 1]!]);
    if (w.closed && w.pts.length > 2) out.push([w.pts[w.pts.length - 1]!, w.pts[0]!]);
  }
  return out;
}

const segmentCache = new WeakMap<Hole, [Pt, Pt][]>();
function segmentsOf(hole: Hole): [Pt, Pt][] {
  let s = segmentCache.get(hole);
  if (!s) segmentCache.set(hole, (s = wallSegments(hole)));
  return s;
}

/** The closest point to (x, z) on the segment a–b, and how far along it is (0 to 1). */
export function closest(a: Pt, b: Pt, x: number, z: number): { x: number; z: number; s: number } {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = dx * dx + dz * dz;
  const s = length > 0 ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / length, 0, 1) : 0;
  return { x: a[0] + dx * s, z: a[1] + dz * s, s };
}

/**
 * Pushes the ball out of anything within `reach` of (cx, cz), which moves at (mvx, mvz), and
 * bounces it off. Returns how hard it hit, or 0 if it didn't.
 */
function hit(b: Ball, cx: number, cz: number, reach: number, bounce: number, mvx = 0, mvz = 0): number {
  const dx = b.x - cx;
  const dz = b.z - cz;
  const far = Math.hypot(dx, dz);
  if (far >= reach) return 0;
  const [nx, nz] = far > 1e-6 ? [dx / far, dz / far] : [0, -1];
  b.x = cx + nx * (reach + 1e-4);
  b.z = cz + nz * (reach + 1e-4);
  // Bounce off it as it's seen from the thing that moves.
  const rvx = b.vx - mvx;
  const rvz = b.vz - mvz;
  const into = rvx * nx + rvz * nz;
  if (into >= 0) return 0.001;
  b.vx -= (1 + bounce) * into * nx;
  b.vz -= (1 + bounce) * into * nz;
  b.still = false;
  return -into;
}

/** After a bounce: a Sticky ball stops dead the first time. */
function bounced(b: Ball, hole: Hole) {
  if (b.power === 'sticky' && !b.bounced && !b.air) {
    [b.vx, b.vz] = surfaceAt(hole, b.x, b.z);
  }
  b.bounced = true;
}

// --- One step ---

/**
 * Moves one ball on by `dt` seconds, from hole time `t`. `emit` hears about bounces, splashes
 * and the like. Doesn't touch other balls: see `bonkBalls`.
 */
export function stepBall(b: Ball, hole: Hole, t: number, dt: number, emit: Emit): void {
  const t1 = t + dt;
  if (b.mode === 'in' || b.mode === 'splash') return;
  if (b.mode === 'cannon') return stepCannon(b, hole, t1, dt, emit);
  if (b.mode === 'loop') return stepLoop(b, hole, dt, emit);
  const ghost = b.power === 'ghost';
  const x0 = b.x;
  const z0 = b.z;
  let grip = false;

  if (b.air) {
    b.vy -= GRAVITY * dt;
    const nx = b.x + b.vx * dt;
    const nz = b.z + b.vz * dt;
    const ny = b.y + b.vy * dt;
    const floor = floorAt(hole, nx, nz, t1);
    if (floor !== null && floor > ny + STEP_UP && floor > b.y) {
      // Flew into the face of a ledge.
      b.vx *= -0.4;
      b.vz *= -0.4;
      b.y = ny;
      emit('wall', b.x, b.z);
    } else {
      b.x = nx;
      b.z = nz;
      b.y = ny;
      if (floor !== null && b.y <= floor && b.vy <= 0) {
        b.y = floor;
        b.air = false;
        b.vy = 0;
        b.vx *= LANDING_KEEP;
        b.vz *= LANDING_KEEP;
      }
    }
  } else {
    const under = padAt(hole, b.x, b.z, t);
    if (!under || under.y < b.y - 0.2) {
      // Rolled off an edge.
      b.air = true;
      b.vy = 0;
      b.still = false;
    } else {
      b.y = under.y;
      const [sx, sz] = surfaceAt(hole, b.x, b.z);
      let [ax, az] = slopePull(under.pad, t);
      if (b.power === 'magnet') {
        const dx = hole.cup.x - b.x;
        const dz = hole.cup.z - b.z;
        const far = Math.hypot(dx, dz);
        if (far < MAGNET_RANGE && far > 0.01) {
          ax += (dx / far) * MAGNET_PULL;
          az += (dz / far) * MAGNET_PULL;
        }
      }
      let rx = b.vx - sx;
      let rz = b.vz - sz;
      const speed = Math.hypot(rx, rz);
      const pull = Math.hypot(ax, az);
      grip = pull < GRIP;
      if (speed < REST_SPEED && grip) {
        // At rest, riding along with the floor.
        rx = rz = 0;
        b.still = true;
      } else {
        // On a slope too steep to rest on, it rolls more freely, so it really does roll back down.
        const slow = Math.min(speed, ((grip ? FRICTION : FRICTION * STEEP_FRICTION) + DRAG * speed) * dt);
        if (speed > 0) {
          rx -= (rx / speed) * slow;
          rz -= (rz / speed) * slow;
        }
        rx += ax * dt;
        rz += az * dt;
        b.still = false;
      }
      b.vx = sx + rx;
      b.vz = sz + rz;
      const nx = b.x + b.vx * dt;
      const nz = b.z + b.vz * dt;
      const ahead = floorAt(hole, nx, nz, t1);
      if (ahead !== null && ahead > b.y + STEP_UP) {
        // Rolled into a ledge too high to climb.
        b.vx *= -WALL_BOUNCE;
        b.vz *= -WALL_BOUNCE;
        emit('wall', b.x, b.z);
        bounced(b, hole);
      } else {
        b.x = nx;
        b.z = nz;
        if (ahead !== null && ahead >= b.y - 0.2) b.y = ahead;
      }
    }
  }

  // Walls: a flying ball goes over them once it's high enough.
  for (const [a, c] of segmentsOf(hole)) {
    const p = closest(a, c, b.x, b.z);
    const reach = b.r;
    if (Math.abs(p.x - b.x) > reach || Math.abs(p.z - b.z) > reach) continue;
    if (b.air) {
      const base = floorAt(hole, p.x, p.z, t1);
      if (base === null || b.y > base + WALL_HEIGHT) continue;
    }
    const hard = hit(b, p.x, p.z, reach, WALL_BOUNCE);
    if (hard > 0) {
      if (hard > 1.5) emit('wall', b.x, b.z);
      bounced(b, hole);
    }
  }

  moveByMovers(b, hole, t, t1, dt, ghost, emit);
  if (b.mode !== 'roll') return;
  // Pinned against a wall by a belt, it's going nowhere: that counts as resting too.
  if (!b.air && grip && Math.hypot(b.x - x0, b.z - z0) < REST_SPEED * dt) b.still = true;

  // The cup, and the crater round it.
  const { cup } = hole;
  const cdx = b.x - cup.x;
  const cdz = b.z - cup.z;
  const cupFar = Math.hypot(cdx, cdz);
  if (cup.erupt && cupFar < cup.erupt.radius) {
    const floor = floorAt(hole, cup.x, cup.z, t1) ?? 0;
    if (Math.abs(b.y - floor) < 1.5 && eruptionStarts(cup, t, t1)) {
      const [nx, nz] = cupFar > 0.05 ? [cdx / cupFar, cdz / cupFar] : [0, -1];
      b.air = true;
      b.vy = ERUPT_UP;
      b.vx = nx * ERUPT_OUT;
      b.vz = nz * ERUPT_OUT;
      b.still = false;
    } else if (!b.air && erupting(cup, t1) && cupFar > 0.05) {
      b.vx += (cdx / cupFar) * 12 * dt;
      b.vz += (cdz / cupFar) * 12 * dt;
      b.still = false;
    }
  }
  if (!b.air && cupFar < CUP_RADIUS && !erupting(cup, t1)) {
    const [sx, sz] = surfaceAt(hole, b.x, b.z);
    if (Math.hypot(b.vx - sx, b.vz - sz) < CUP_SPEED) {
      b.mode = 'in';
      b.x = cup.x;
      b.z = cup.z;
      b.vx = b.vy = b.vz = 0;
      b.still = true;
      emit('cup', b.x, b.z);
      return;
    }
  }

  // Water, lava and the void.
  const hazard = hazardAt(hole, b.x, b.y, b.z, !b.air, t1);
  const [bx0, bz0, bx1, bz1] = bounds(hole);
  const gone = b.y < voidY(hole) || b.x < bx0 || b.x > bx1 || b.z < bz0 || b.z > bz1;
  if (hazard || gone) {
    b.mode = 'splash';
    b.splash = hazard ? (hazard.kind === 'lava' ? 'lava' : 'splash') : 'void';
    b.timer = 0;
    b.vx = b.vz = 0;
    b.vy = hazard ? 0 : b.vy;
    b.still = false;
    emit(b.splash, b.x, b.z);
  }
}

function moveByMovers(b: Ball, hole: Hole, t: number, t1: number, dt: number, ghost: boolean, emit: Emit) {
  hole.movers.forEach((m, index) => {
    if (b.mode !== 'roll') return;
    switch (m.kind) {
      case 'bumper': {
        if (b.air && b.y > (floorAt(hole, m.x, m.z, t1) ?? 0) + 1) return;
        if (hit(b, m.x, m.z, m.r + b.r, 0.9) > 0) {
          // Springy: fired away at least this fast.
          const dx = b.x - m.x;
          const dz = b.z - m.z;
          const far = Math.hypot(dx, dz) || 1;
          const out = (b.vx * dx + b.vz * dz) / far;
          if (out < m.kick) {
            b.vx += (dx / far) * (m.kick - out);
            b.vz += (dz / far) * (m.kick - out);
          }
          emit('boing', b.x, b.z);
          bounced(b, hole);
        }
        return;
      }
      case 'crab': {
        if (ghost || b.air) return;
        const [cx, cz] = crabAt(m, t1);
        const [px, pz] = crabAt(m, t);
        if (hit(b, cx, cz, m.r + b.r, 0.8, (cx - px) / dt, (cz - pz) / dt) > 0.5) {
          emit('wall', b.x, b.z);
          bounced(b, hole);
        }
        return;
      }
      case 'flipper': {
        if (ghost || b.air) return;
        const a0 = flipperAngle(m, t);
        const a1 = flipperAngle(m, t1);
        const tip: Pt = [m.x + Math.sin(a1) * m.len, m.z + Math.cos(a1) * m.len];
        const p = closest([m.x, m.z], tip, b.x, b.z);
        const spin = (a1 - a0) / dt;
        const along = p.s * m.len;
        // The point of the flipper it touches moves round the pivot.
        const mvx = Math.cos(a1) * along * spin;
        const mvz = -Math.sin(a1) * along * spin;
        const hard = hit(b, p.x, p.z, BAR + b.r, 0.6, mvx, mvz);
        if (hard > 0.5) {
          emit(Math.abs(spin) > 1 ? 'boing' : 'wall', b.x, b.z);
          bounced(b, hole);
        }
        return;
      }
      case 'turntable': {
        if (ghost || b.air) return;
        const [a, c] = turntableBar(m, t1);
        const p = closest(a, c, b.x, b.z);
        const dx = p.x - m.x;
        const dz = p.z - m.z;
        if (hit(b, p.x, p.z, BAR + b.r, 0.6, m.spin * dz, -m.spin * dx) > 0.5) {
          emit('wall', b.x, b.z);
          bounced(b, hole);
        }
        return;
      }
      case 'windmill': {
        if (ghost || !windmillShut(m, t1)) return;
        const dz = b.z - m.z;
        if (Math.abs(b.x - m.x) > m.width / 2 || Math.abs(dz) > 0.35 + b.r || Math.abs(b.y - m.y) > 1.2) return;
        b.z = m.z - 0.36 - b.r;
        b.vx *= 0.3;
        b.vz = -SWAT;
        b.still = false;
        emit('swat', b.x, b.z);
        bounced(b, hole);
        return;
      }
      case 'kraken': {
        if (ghost) return;
        const spot = krakenSlams(m, t, t1);
        if (!spot) return;
        const dx = b.x - spot[0];
        const dz = b.z - spot[1];
        const far = Math.hypot(dx, dz);
        if (far > m.radius) return;
        const [nx, nz] = far > 0.05 ? [dx / far, dz / far] : [1, 0];
        b.air = true;
        b.vy = SLAM_UP;
        b.vx = nx * SLAM_OUT;
        b.vz = nz * SLAM_OUT;
        b.still = false;
        emit('slam', b.x, b.z);
        return;
      }
      case 'jump': {
        if (b.air || b.x < m.x0 || b.x > m.x1 || b.z < m.z0 || b.z > m.z1) return;
        b.air = true;
        b.vy = m.lift;
        b.vz = Math.max(b.vz, m.push);
        b.still = false;
        emit('jump', b.x, b.z);
        return;
      }
      case 'cannon': {
        if (b.air || Math.hypot(b.x - m.x, b.z - m.z) > MOUTH) return;
        b.mode = 'cannon';
        b.cannon = index;
        b.timer = 0;
        b.x = m.x;
        b.z = m.z;
        b.vx = b.vy = b.vz = 0;
        b.still = false;
        return;
      }
      case 'loop': {
        if (b.air || b.vz <= 0 || Math.abs(b.x - m.x) > m.width / 2) return;
        const before = b.z - b.vz * dt;
        if (!(before < m.z && b.z >= m.z)) return;
        const speed = Math.hypot(b.vx, b.vz);
        const ok = speed >= m.minSpeed;
        const around = Math.PI * 2 * m.r;
        const peak = ok ? 1 : Math.min(0.45, (speed / m.minSpeed) ** 2 * 0.45);
        b.mode = 'loop';
        b.loopRun = { index, time: 0, lasts: ok ? around / (speed * 0.85) : Math.max(0.5, (around * peak * 2) / speed), ok, peak, speed };
        b.x = m.x;
        b.z = m.z;
        b.vx = b.vy = b.vz = 0;
        b.still = false;
        emit('loop', b.x, b.z);
        return;
      }
      case 'conveyor':
        return;
    }
  });
}

function stepCannon(b: Ball, hole: Hole, t1: number, dt: number, emit: Emit) {
  const m = hole.movers[b.cannon];
  b.timer += dt;
  if (!m || m.kind !== 'cannon' || b.timer < CANNON_HOLD) return;
  const aim = cannonAim(m, t1);
  const floor = floorAt(hole, m.x, m.z, t1) ?? 0;
  b.mode = 'roll';
  b.air = true;
  b.x = m.x + Math.sin(aim) * MUZZLE;
  b.z = m.z + Math.cos(aim) * MUZZLE;
  b.y = floor + MUZZLE_HEIGHT;
  b.vx = Math.sin(aim) * m.speed;
  b.vz = Math.cos(aim) * m.speed;
  b.vy = m.lift;
  b.cannon = -1;
  emit('cannon', b.x, b.z);
}

function stepLoop(b: Ball, hole: Hole, dt: number, emit: Emit) {
  const run = b.loopRun;
  const m = run && hole.movers[run.index];
  if (!run || !m || m.kind !== 'loop') {
    b.mode = 'roll';
    return;
  }
  run.time += dt;
  if (run.time < run.lasts) return;
  b.mode = 'roll';
  b.loopRun = null;
  if (run.ok) {
    b.z = m.z + 0.3;
    b.vz = run.speed * 0.75;
  } else {
    b.z = m.z - 0.3;
    b.vz = -run.speed * 0.6;
    emit('wall', b.x, b.z);
  }
}

/** How far round a loop the ball is (0 to 1), for drawing. Rolling back, it comes down again. */
export function loopProgress(run: LoopRun): number {
  const u = clamp(run.time / run.lasts, 0, 1);
  return run.ok ? u : run.peak * (1 - Math.abs(1 - u * 2));
}

/**
 * Bonks balls that touch: real knock-back, sharing the push by their weights (a Big Ball weighs
 * 4). Ghost balls pass through. Calls `bonk` with the faster ball first.
 */
export function bonkBalls(balls: Ball[], hole: Hole, bonk: (a: number, b: number, hard: number) => void): void {
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]!;
    if (a.mode !== 'roll' || a.power === 'ghost') continue;
    for (let j = i + 1; j < balls.length; j++) {
      const c = balls[j]!;
      if (c.mode !== 'roll' || c.power === 'ghost') continue;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const reach = a.r + c.r;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach || Math.abs(c.y - a.y) > reach) continue;
      const far = Math.hypot(dx, dz);
      if (far >= reach) continue;
      const [nx, nz] = far > 1e-6 ? [dx / far, dz / far] : [1, 0];
      const ma = a.power === 'big' ? 4 : 1;
      const mc = c.power === 'big' ? 4 : 1;
      // Push them apart, the light one more.
      const overlap = reach - far;
      a.x -= nx * overlap * (mc / (ma + mc));
      a.z -= nz * overlap * (mc / (ma + mc));
      c.x += nx * overlap * (ma / (ma + mc));
      c.z += nz * overlap * (ma / (ma + mc));
      const closing = (a.vx - c.vx) * nx + (a.vz - c.vz) * nz;
      if (closing <= 0) continue;
      const push = ((1 + BALL_BOUNCE) * closing) / (ma + mc);
      a.vx -= push * mc * nx;
      a.vz -= push * mc * nz;
      c.vx += push * ma * nx;
      c.vz += push * ma * nz;
      a.still = c.still = false;
      bounced(a, hole);
      bounced(c, hole);
      const fastA = Math.hypot(a.vx, a.vz) + push * mc >= Math.hypot(c.vx, c.vz) - push * ma;
      bonk(fastA ? i : j, fastA ? j : i, closing);
    }
  }
}

// --- Looking ahead ---

/** How far a ball leaving at `speed` rolls on flat ground before it stops. */
export function rollDistance(speed: number): number {
  return speed / DRAG - (FRICTION / (DRAG * DRAG)) * Math.log(1 + (DRAG * speed) / FRICTION);
}

/** How fast a ball leaving at `speed` is still going after `distance` on flat ground (0 if it stopped first). */
export function speedAfter(speed: number, distance: number): number {
  if (rollDistance(speed) <= distance) return 0;
  let lo = 0;
  let hi = speed;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (rollDistance(speed) - rollDistance(mid) > distance) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The speed to leave at, to still be going at `arrive` after `distance` on flat ground. */
export function speedFor(distance: number, arrive = 0): number {
  let lo = 0;
  let hi = 200;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (rollDistance(mid) - rollDistance(arrive) < distance) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** How long a ball leaving at `speed` takes to roll `distance` on flat ground (Infinity if it stops first). */
export function rollTime(speed: number, distance: number): number {
  let x = 0;
  let v = speed;
  let time = 0;
  while (x < distance) {
    if (v <= 0.01 || time > 30) return Infinity;
    x += v * 0.01;
    v -= (FRICTION + DRAG * v) * 0.01;
    time += 0.01;
  }
  return time;
}

/** Plays a shot out with nothing else on the hole, up to `limit` seconds. For bots and tests. */
export function simulate(
  hole: Hole, from: { x: number; y: number; z: number }, yaw: number, speed: number, t: number, limit = 12,
  power: PowerKind | null = null,
): { ball: Ball; time: number; splashed: boolean } {
  const b = newBall(from.x, from.y, from.z);
  b.power = power;
  if (power === 'big') b.r = BALL_RADIUS * 2;
  b.vx = Math.sin(yaw) * speed;
  b.vz = Math.cos(yaw) * speed;
  b.still = false;
  let time = 0;
  let splashed = false;
  const emit: Emit = (kind) => { if (kind === 'splash' || kind === 'lava' || kind === 'void') splashed = true; };
  while (time < limit) {
    stepBall(b, hole, t + time, STEP, emit);
    time += STEP;
    if (splashed || b.mode === 'in') break;
    if (b.mode === 'roll' && b.still && !b.air && time > 0.1) break;
  }
  return { ball: b, time, splashed };
}

export type { Mover };
