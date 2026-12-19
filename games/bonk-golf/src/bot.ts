/**
 * Computer players. They aim along each hole's path (at the furthest point of it they can see
 * clearly, never skipping a gate such as the loop or the cannon), pick a power by distance with
 * some error, time the windmill, the cannon and the crater some of the time, and now and then go
 * for a bonk instead. They always putt in the end, so they finish or get picked up.
 */
import type { Hole, Waypoint } from './holes.ts';
import type { Golfer, Match } from './match.ts';
import { goodAt, hazardShift } from './obstacles.ts';
import { closest, floorAt, SLOPE_PULL, simulate, speedFor, rollTime, STEP_UP, wallSegments } from './physics.ts';
import { MAX_SPEED, clamp } from './shared.ts';

// Change these to tune the bots. Times are in seconds.
/** How long they think before each putt. */
const THINK = [0.7, 1.8];
/** The most they'll wait for a moving obstacle before charging in anyway. */
const MOST_WAIT = 6;
/** How fast they like to reach the cup, so it doesn't stop short. */
const CUP_ARRIVE = 2.2;
/** How much faster than a gate needs they go through it. */
const GATE_MARGIN = 1.5;
/** How often they go for a bonk on a nearby resting ball instead, and how near. */
const BONK_CHANCE = 0.12;
const BONK_REACH = 8;

export interface Skill {
  /** How far off their aim can be, in radians (one standard deviation). */
  aim: number;
  /** How far off their power can be, as a share. */
  power: number;
  /** How likely they are to wait for a moving obstacle rather than charge in. */
  patience: number;
  /** How likely they are to go for a bonk. */
  bonky: number;
}

/** A bot that never misses, always waits and never bonks: for the tests. */
export const PERFECT: Skill = { aim: 0, power: 0, patience: 1, bonky: 0 };

interface Plan {
  yaw: number;
  power: number;
  /** A mover to time it for (-1 is the crater), and how long the ball takes to get there. */
  wait: { index: number; travel: number } | null;
  /** Thinking until then. */
  from: number;
  /** Charging in anyway after then. */
  giveUp: number;
}

export class Bot {
  readonly id: string;
  private skill: Skill;
  private random: () => number;
  private plan: Plan | null = null;

  constructor(id: string, random: () => number = Math.random, skill?: Skill) {
    this.id = id;
    this.random = random;
    this.skill = skill ?? {
      aim: 0.025 + random() * 0.06,
      power: 0.04 + random() * 0.1,
      patience: 0.4 + random() * 0.5,
      bonky: BONK_CHANCE,
    };
  }

  think(match: Match): void {
    const g = match.find(this.id);
    if (!g || !match.canShoot(g)) {
      this.plan = null;
      return;
    }
    const plan = (this.plan ??= this.decide(match, g));
    const ready = match.now >= plan.from;
    match.setAim(this.id, plan.yaw, ready);
    if (!ready) return;
    if (plan.wait && match.now < plan.giveUp && !goodAt(match.hole.movers, match.hole.cup, plan.wait.index, match.t + plan.wait.travel)) {
      return;
    }
    match.shoot(this.id, plan.yaw, plan.power);
    this.plan = null;
  }

  private gauss(): number {
    const u = Math.max(1e-9, this.random());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.random());
  }

  private decide(match: Match, g: Golfer): Plan {
    const hole = match.hole;
    const b = g.ball;
    const from = match.now + THINK[0]! + this.random() * (THINK[1]! - THINK[0]!);
    const shot = this.random() < this.skill.bonky ? this.bonkShot(match, g) : null;
    const aim = shot ?? aimAlong(hole, b, match.t);
    const careful = this.random() < this.skill.patience;
    const yaw = aim.yaw + this.gauss() * this.skill.aim;
    const power = clamp(aim.power * (1 + this.gauss() * this.skill.power), 0.05, 1);
    const wait = careful && aim.wait !== undefined
      ? { index: aim.wait, travel: rollTime(power * MAX_SPEED, aim.distance) }
      : null;
    if (wait && !Number.isFinite(wait.travel)) wait.travel = 1;
    return { yaw, power, wait, from, giveUp: from + MOST_WAIT * this.random() };
  }

  /** A shot at the nearest resting ball, if one is close and in sight. */
  private bonkShot(match: Match, g: Golfer): Aim | null {
    const b = g.ball;
    const target = match.golfers
      .filter((o) => o !== g && !o.done && o.ball.mode === 'roll' && o.ball.still)
      .map((o) => ({ o, far: Math.hypot(o.ball.x - b.x, o.ball.z - b.z) }))
      .filter(({ o, far }) => far < BONK_REACH && clearLine(match.hole, b, o.ball, match.t))
      .sort((p, q) => p.far - q.far)[0];
    if (!target) return null;
    const { x, z } = target.o.ball;
    return { yaw: Math.atan2(x - b.x, z - b.z), power: Math.min(1, speedFor(target.far, 6) / MAX_SPEED), distance: target.far };
  }
}

export interface Aim {
  yaw: number;
  power: number;
  /** How far the ball rolls before the thing it's timed for: for working out when it gets there. */
  distance: number;
  wait?: number;
}

/** Which part of the path the ball is on: the index of the waypoint the nearest stretch starts at. */
export function pathStretch(path: readonly Waypoint[], x: number, z: number): number {
  let best = 0;
  let bestFar = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!;
    const c = path[i + 1]!;
    const p = closest([a.x, a.z], [c.x, c.z], x, z);
    const far = Math.hypot(p.x - x, p.z - z);
    // Ties go to the later stretch, so standing on a waypoint counts as past it.
    if (far <= bestFar + 1e-6) {
      best = i;
      bestFar = far;
    }
  }
  return best;
}

/** Whether a ball can roll straight from a to b: floor all the way, no walls, water, lava, posts or cliffs. */
export function clearLine(hole: Hole, a: { x: number; y: number; z: number }, b: { x: number; z: number }, t: number): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const far = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(far / 0.4));
  let last = a.y;
  for (let i = 1; i <= steps; i++) {
    const x = a.x + (dx * i) / steps;
    const z = a.z + (dz * i) / steps;
    const y = floorAt(hole, x, z, t);
    if (y === null || y > last + STEP_UP * 0.8 || y < last - 0.3) return false;
    last = y;
    for (const h of hole.hazards) {
      if (h.y !== undefined) continue;
      const sway = h.sway ? h.sway.dx : 0;
      const shift = hazardShift(h, t);
      if (x >= Math.min(h.x0 + shift, h.x0 - sway) - 0.4 && x <= Math.max(h.x1 + shift, h.x1 + sway) + 0.4 && z >= h.z0 - 0.4 && z <= h.z1 + 0.4) {
        return false;
      }
    }
    for (const m of hole.movers) {
      if (m.kind === 'bumper' && Math.hypot(x - m.x, z - m.z) < m.r + 0.5) return false;
    }
  }
  for (const [p, q] of wallSegments(hole)) {
    if (crosses([a.x, a.z], [b.x, b.z], p, q, 0.3)) return false;
  }
  // Flippers, both down and up.
  for (const m of hole.movers) {
    if (m.kind !== 'flipper') continue;
    for (const yaw of [m.rest, m.up]) {
      const tip: [number, number] = [m.x + Math.sin(yaw) * m.len, m.z + Math.cos(yaw) * m.len];
      if (crosses([a.x, a.z], [b.x, b.z], [m.x, m.z], tip, 0.45)) return false;
    }
  }
  return true;
}

/** Whether segment a–b comes within `gap` of segment p–q. */
function crosses(a: [number, number], b: [number, number], p: [number, number], q: [number, number], gap: number): boolean {
  const side = (o: [number, number], u: [number, number], v: [number, number]) =>
    (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
  const d1 = side(p, q, a);
  const d2 = side(p, q, b);
  const d3 = side(a, b, p);
  const d4 = side(a, b, q);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const near = (o: [number, number], u: [number, number], v: [number, number]) => {
    const c = closest(u, v, o[0], o[1]);
    return Math.hypot(c.x - o[0], c.z - o[1]) < gap;
  };
  return near(p, a, b) || near(q, a, b) || near(a, p, q) || near(b, p, q);
}

/**
 * The bots' shot, before their errors: at the furthest waypoint ahead they can see clearly, up to
 * the next gate, hard enough to stop there (or to get through a gate, or to drop in the cup).
 * Uphill and downhill change the power. A shot that would splash is tried softer.
 */
export function aimAlong(hole: Hole, b: { x: number; y: number; z: number }, t: number): Aim {
  const path = hole.path;
  const at = pathStretch(path, b.x, b.z);
  let target = at + 1;
  for (let j = at + 1; j < path.length; j++) {
    const w = path[j]!;
    if (Math.hypot(w.x - b.x, w.z - b.z) < 0.6 && j + 1 < path.length) continue;
    if (clearLine(hole, b, w, t)) target = j;
    if (w.through !== undefined && j > at) break;
  }
  const w = path[Math.min(target, path.length - 1)]!;
  const last = target >= path.length - 1;
  const distance = Math.hypot(w.x - b.x, w.z - b.z);
  const arrive = w.through !== undefined ? w.through + GATE_MARGIN : last ? CUP_ARRIVE : 0.5;
  const yaw = Math.atan2(w.x - b.x, w.z - b.z);
  const rise = (floorAt(hole, w.x, w.z, t) ?? b.y) - b.y;
  const flat = speedFor(distance, arrive);
  const speed = Math.sqrt(Math.max(0.25, flat * flat + 2 * SLOPE_PULL * rise));
  let power = Math.min(1, speed / MAX_SPEED);
  // Too hard and it splashes? Try it softer.
  for (let tries = 0; tries < 4 && w.through === undefined; tries++) {
    if (!simulate(hole, b, yaw, power * MAX_SPEED, t, 8).splashed) break;
    power *= 0.8;
  }
  // A cannon swallows the ball before it reaches the middle of the mouth.
  const mover = w.wait !== undefined ? hole.movers[w.wait] : undefined;
  const travel = mover?.kind === 'cannon' ? Math.max(0.1, distance - 0.9) : distance;
  return { yaw, power, distance: travel, wait: w.wait };
}
