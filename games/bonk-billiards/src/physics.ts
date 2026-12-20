/**
 * The table's physics, in 2D on the felt: x runs along the table, z across it, and the middle of
 * the table is 0, 0. Balls roll with friction, bounce off the cushions and each other, and drop
 * into the six pockets. The server runs it; bots and the browser's own-shot preview run copies.
 *
 * It's stepped in small steps (`STEP`), so even the fastest ball moves less than a quarter of its
 * radius a step and never passes through another ball or a cushion.
 */
// Change these to tune the table. Units are about a ball's width over 2.5.
/** The felt inside the cushions: length (x) and width (z). */
export const TABLE_W = 20;
export const TABLE_H = 10;
export const BALL_RADIUS = 0.4;
/** Rolling friction, in units a second², and drag, as a share of the speed lost each second. */
export const FRICTION = 2.2;
export const DRAG = 0.25;
/** Slower than this, a ball stops dead. */
export const REST_SPEED = 0.05;
/** How much of its speed into a cushion a ball keeps, and with Bouncy. */
export const CUSHION_BOUNCE = 0.8;
export const BOUNCY_BOUNCE = 1.05;
/** How much of their closing speed two balls keep as they bounce apart. */
export const BALL_BOUNCE = 0.95;
/** How heavy a Heavy ball is, against 1 for the rest. */
export const HEAVY_MASS = 2;
/** Nothing goes faster than this, whatever bounces. */
export const TOP_SPEED = 30;
/** The physics step, in seconds: 10 a tick. */
export const STEP = 0.005;

/** Pocket mouths: a ball whose middle comes this near the pocket's middle drops... */
export const CORNER_POCKET = 0.9;
export const SIDE_POCKET = 0.8;
/** ...unless it's faster than this and not heading straight in: then it rattles out off the jaws. */
export const RATTLE_SPEED = 9;
/** Heading at least this straight at the middle (the cosine of the angle off it) drops at any speed. */
export const STRAIGHT_IN = 0.9;
/** A rattle keeps this much of the speed. */
export const JAW_KEEP = 0.45;
/** The gaps in the cushions at each pocket: along each rail from a corner, and either side of the middle. */
export const CORNER_GAP = 1.3;
export const SIDE_GAP = 0.9;
/** How far past a cushion a ball in a pocket's gap can go before the back of the pocket stops it. */
const BACK = 0.3;
/** Sudden Pockets makes every pocket this much bigger. */
export const SUDDEN_SCALE = 1.25;

/** Magnet: for this long after the shot, balls this near are pulled towards yours this hard. */
export const MAGNET_SECONDS = 1.5;
export const MAGNET_RANGE = 5;
export const MAGNET_PULL = 9;

export interface Ball {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** On the table (not pocketed). */
  live: boolean;
  /** Passes through other balls. */
  ghost: boolean;
  heavy: boolean;
  bouncy: boolean;
  /** Pulling nearby balls in. */
  magnet: boolean;
}

export const newBall = (x: number, z: number): Ball => ({
  x, z, vx: 0, vz: 0, live: true, ghost: false, heavy: false, bouncy: false, magnet: false,
});

export const speedOf = (b: { vx: number; vz: number }) => Math.hypot(b.vx, b.vz);
export const massOf = (b: Ball) => (b.heavy ? HEAVY_MASS : 1);

export interface Pocket {
  x: number;
  z: number;
  /** How near a ball's middle must come to drop. */
  r: number;
  side: boolean;
}

const HW = TABLE_W / 2;
const HH = TABLE_H / 2;

/** The six pockets, at this size (1, or `SUDDEN_SCALE` in Sudden Pockets). */
const pocketCache = new Map<number, Pocket[]>();
export function pockets(scale = 1): Pocket[] {
  const cached = pocketCache.get(scale);
  if (cached) return cached;
  const out: Pocket[] = [];
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) out.push({ x: sx * (HW - 0.1), z: sz * (HH - 0.1), r: CORNER_POCKET * scale, side: false });
    out.push({ x: 0, z: sz * (HH + 0.15), r: SIDE_POCKET * scale, side: true });
  }
  pocketCache.set(scale, out);
  return out;
}

/** The cushion noses: the points at the ends of each cushion, beside the pockets' gaps. */
const noseCache = new Map<number, [number, number][]>();
export function noses(scale = 1): [number, number][] {
  const cached = noseCache.get(scale);
  if (cached) return cached;
  const c = CORNER_GAP * scale;
  const s = SIDE_GAP * scale;
  const out: [number, number][] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      out.push([sx * HW, sz * (HH - c)], [sx * (HW - c), sz * HH], [sx * s, sz * HH]);
    }
  }
  noseCache.set(scale, out);
  return out;
}

/** Whether a ball at `along` on a long rail (x) or a short rail (z) is in front of a pocket's gap. */
function inLongGap(x: number, scale: number): boolean {
  return Math.abs(x) > HW - CORNER_GAP * scale || Math.abs(x) < SIDE_GAP * scale;
}
function inShortGap(z: number, scale: number): boolean {
  return Math.abs(z) > HH - CORNER_GAP * scale;
}

/** What a step reports, for sounds, scoring and credit. */
export interface Hooks {
  /** Ball `striker` (the faster) hit ball `struck`, closing at `hard` units a second. */
  hit?(striker: number, struck: number, hard: number): void;
  cushion?(i: number, hard: number): void;
  pocket?(i: number, pocket: Pocket): void;
  rattle?(i: number, pocket: Pocket): void;
}

/** Slows a ball by rolling friction and drag. */
export function roll(b: Ball, dt: number): void {
  const s = speedOf(b);
  if (s === 0) return;
  const next = s - (FRICTION + DRAG * s) * dt;
  if (next < REST_SPEED) {
    b.vx = b.vz = 0;
    return;
  }
  const k = Math.min(TOP_SPEED, next) / s;
  b.vx *= k;
  b.vz *= k;
}

/** Bounces a ball off a point (a cushion's nose), if it's touching. */
function bounceOffPoint(b: Ball, px: number, pz: number, keep: number): number {
  const dx = b.x - px;
  const dz = b.z - pz;
  const d = Math.hypot(dx, dz);
  if (d >= BALL_RADIUS || d === 0) return 0;
  const nx = dx / d;
  const nz = dz / d;
  b.x = px + nx * BALL_RADIUS;
  b.z = pz + nz * BALL_RADIUS;
  const into = b.vx * nx + b.vz * nz;
  if (into >= 0) return 0;
  b.vx -= (1 + keep) * into * nx;
  b.vz -= (1 + keep) * into * nz;
  return -into;
}

/**
 * Moves one ball for `dt`: friction, then the cushions (with gaps at the pockets), the cushions'
 * noses, and the pockets. Returns the pocket it dropped into, or null.
 */
export function moveBall(b: Ball, i: number, dt: number, scale: number, hooks: Hooks = {}): Pocket | null {
  if (!b.live) return null;
  roll(b, dt);
  if (b.vx === 0 && b.vz === 0) return null;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  const keep = b.bouncy ? BOUNCY_BOUNCE : CUSHION_BOUNCE;
  const r = BALL_RADIUS;
  let hard = 0;
  // The long rails (top and bottom, z) and the short rails (the ends, x).
  const edgeX = HW - r;
  const edgeZ = HH - r;
  if (Math.abs(b.x) > edgeX && !inShortGap(b.z, scale)) {
    const s = Math.sign(b.x);
    b.x = s * edgeX;
    if (b.vx * s > 0) {
      hard = Math.max(hard, Math.abs(b.vx));
      b.vx = -b.vx * keep;
    }
  }
  if (Math.abs(b.z) > edgeZ && !inLongGap(b.x, scale)) {
    const s = Math.sign(b.z);
    b.z = s * edgeZ;
    if (b.vz * s > 0) {
      hard = Math.max(hard, Math.abs(b.vz));
      b.vz = -b.vz * keep;
    }
  }
  for (const [px, pz] of noses(scale)) hard = Math.max(hard, bounceOffPoint(b, px, pz, keep));
  // The backs of the pockets: nothing leaves the table.
  for (const [axis, limit] of [['x', HW + BACK], ['z', HH + BACK]] as const) {
    const v = axis === 'x' ? 'vx' : 'vz';
    if (Math.abs(b[axis]) > limit) {
      const s = Math.sign(b[axis]);
      b[axis] = s * limit;
      if (b[v] * s > 0) {
        hard = Math.max(hard, Math.abs(b[v]));
        b[v] = -b[v] * JAW_KEEP;
      }
    }
  }
  if (hard > 0) hooks.cushion?.(i, hard);
  const s = speedOf(b);
  if (s > TOP_SPEED) {
    b.vx *= TOP_SPEED / s;
    b.vz *= TOP_SPEED / s;
  }

  for (const p of pockets(scale)) {
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d >= p.r) continue;
    const speed = speedOf(b);
    // How straight at the middle it's heading: 1 dead on.
    const straight = d > 1e-6 && speed > 0 ? -(b.vx * dx + b.vz * dz) / (d * speed) : 1;
    if (speed <= RATTLE_SPEED || straight >= STRAIGHT_IN) {
      b.live = false;
      b.x = p.x;
      b.z = p.z;
      b.vx = b.vz = 0;
      hooks.pocket?.(i, p);
      return p;
    }
    // Too fast and off-line: it hits the jaws and comes back out.
    const nx = dx / d;
    const nz = dz / d;
    const into = b.vx * nx + b.vz * nz;
    if (into < 0) {
      b.vx -= 2 * into * nx;
      b.vz -= 2 * into * nz;
    }
    b.vx *= JAW_KEEP;
    b.vz *= JAW_KEEP;
    b.x = p.x + nx * p.r * 1.001;
    b.z = p.z + nz * p.r * 1.001;
    hooks.rattle?.(i, p);
    return null;
  }
  return null;
}

/**
 * Two balls touching bounce apart, sharing momentum by their weights. Returns how hard they hit
 * (their closing speed), or 0 if they didn't. Ghosts and pocketed balls don't touch anything.
 */
export function collide(a: Ball, b: Ball): number {
  if (!a.live || !b.live || a.ghost || b.ghost) return 0;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const reach = BALL_RADIUS * 2;
  if (d >= reach) return 0;
  const nx = d > 1e-9 ? dx / d : 1;
  const nz = d > 1e-9 ? dz / d : 0;
  const ma = massOf(a);
  const mb = massOf(b);
  // Push them apart, the lighter one further.
  const overlap = reach - d;
  a.x -= nx * overlap * (mb / (ma + mb));
  a.z -= nz * overlap * (mb / (ma + mb));
  b.x += nx * overlap * (ma / (ma + mb));
  b.z += nz * overlap * (ma / (ma + mb));
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing <= 0) return 0;
  const j = ((1 + BALL_BOUNCE) * closing) / (1 / ma + 1 / mb);
  a.vx -= (j / ma) * nx;
  a.vz -= (j / ma) * nz;
  b.vx += (j / mb) * nx;
  b.vz += (j / mb) * nz;
  return closing;
}

/** Pulls live, solid balls near a magnet ball towards it. */
export function pull(balls: readonly Ball[], dt: number): void {
  for (const m of balls) {
    if (!m.magnet || !m.live) continue;
    for (const b of balls) {
      if (b === m || !b.live || b.ghost) continue;
      const dx = m.x - b.x;
      const dz = m.z - b.z;
      const d = Math.hypot(dx, dz);
      if (d > MAGNET_RANGE || d < BALL_RADIUS * 2.05) continue;
      b.vx += (dx / d) * MAGNET_PULL * dt;
      b.vz += (dz / d) * MAGNET_PULL * dt;
    }
  }
}

/** One physics step for the whole table: magnets, then each ball, then every pair. */
export function step(balls: readonly Ball[], dt: number, scale: number, hooks: Hooks = {}): void {
  pull(balls, dt);
  balls.forEach((b, i) => moveBall(b, i, dt, scale, hooks));
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i]!;
      const b = balls[j]!;
      const faster = speedOf(a) >= speedOf(b);
      const hard = collide(a, b);
      if (hard > 0) hooks.hit?.(faster ? i : j, faster ? j : i, hard);
    }
  }
}

/** Runs the table for `seconds`, in steps of `dt`. For bots and tests. */
export function run(balls: readonly Ball[], seconds: number, scale = 1, hooks: Hooks = {}, dt = STEP): void {
  for (let t = 0; t < seconds - 1e-9; t += dt) step(balls, dt, scale, hooks);
}

/** How far a ball rolls from `speed` until it stops, on open felt. */
export function rollDistance(speed: number): number {
  const k = FRICTION / DRAG;
  const t = Math.log((speed + k) / k) / DRAG;
  return ((speed + k) * (1 - Math.exp(-DRAG * t))) / DRAG - k * t;
}

/** The speed a ball needs to roll `distance` and stop. */
export function speedFor(distance: number): number {
  let lo = 0;
  let hi = TOP_SPEED;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (rollDistance(mid) < distance) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Whether a spot is on the felt, a ball's width clear of the cushions. */
export function onFelt(x: number, z: number, margin = 0): boolean {
  return Math.abs(x) <= HW - BALL_RADIUS - margin && Math.abs(z) <= HH - BALL_RADIUS - margin;
}

export const nearestPocket = (x: number, z: number, scale = 1): { pocket: Pocket; d: number } => {
  let best = { pocket: pockets(scale)[0]!, d: Infinity };
  for (const p of pockets(scale)) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < best.d) best = { pocket: p, d };
  }
  return best;
};
