import type { Match, Person } from './match.ts';
import { angleTo, clamp } from './physics.ts';
import type { UnitView } from './shared.ts';
import { cellAt, COLUMNS, groundAt, HALF_X, HALF_Z, isRoad, ROWS } from './town.ts';
import type { Spot } from './town.ts';
import {
  AIM_SECONDS, ARMY_AFTER, ARMY_BACK, ARMY_ROUND, DART_PUSH, DART_SECONDS, DART_SLIP, DART_SPEED, FIRE_EVERY, FIRE_REACH, HEIGHT, HELI_HEIGHT, HELI_SPEED,
  LEADER_WEIGHT, PARACHUTE_HEIGHT, PARACHUTE_SECONDS, RADIUS, TANK_SPEED, TANKS, TANKS_CROWD, TOY_POINTS,
} from './tuning.ts';

/**
 * The toy army on the server: little green tanks that drive round the roads, and a helicopter. They come down by parachute, fire foam
 * darts at people, and go for whoever's in the lead a little more often. One smash finishes any of them.
 */

export interface Unit extends Spot {
  n: number;
  kind: 'tank' | 'heli';
  y: number;
  yaw: number;
  aim: number;
  /** Seconds until it's down. */
  landing: number;
  /** The road square a tank's driving to, and the one it came from. */
  to: { column: number; row: number };
  from: { column: number; row: number } | null;
  /** Who it's after, and when it fires at them. */
  target: string | null;
  firesAt: number | null;
  nextFire: number;
}

export interface Dart {
  n: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  left: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export class Army {
  units: Unit[] = [];
  darts: Dart[] = [];
  /** When each one that's still to come, comes. */
  coming: { kind: Unit['kind']; at: number }[] = [];
  private n = 0;
  private readonly random: () => number;

  constructor(random: () => number) {
    this.random = random;
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  /** At "go". */
  start(match: Match): void {
    this.clear();
    if (match.round < ARMY_ROUND) return;
    const tanks = TANKS + (match.round - ARMY_ROUND) + (match.players.length >= TANKS_CROWD ? 1 : 0);
    // One after another, not all at once.
    this.coming = Array.from({ length: tanks + 1 }, (_, i) => ({ kind: i === tanks ? 'heli' : 'tank', at: match.now + ARMY_AFTER + i * 0.7 }));
  }

  clear(): void {
    this.units = [];
    this.darts = [];
    this.coming = [];
  }

  /** While Dad's looking: they all stop where they are, their darts drop, and nobody fires the moment he's gone. */
  freeze(match: Match): void {
    this.darts = [];
    for (const u of this.units) {
      u.firesAt = null;
      u.nextFire = Math.max(u.nextFire, match.now + 1);
    }
  }

  private land(match: Match, kind: Unit['kind']): void {
    const roads: { column: number; row: number }[] = [];
    for (let row = 0; row < ROWS; row++) for (let column = 0; column < COLUMNS; column++) if (isRoad(match.round, column, row)) roads.push({ column, row });
    // Not on top of anybody.
    const clear = roads.filter((r) => match.onTop().every((p) => Math.hypot(p.x - cellAt(r.column, r.row).x, p.z - cellAt(r.column, r.row).z) > 2.5)
      && this.units.every((u) => u.to.column !== r.column || u.to.row !== r.row));
    const list = clear.length > 0 ? clear : roads;
    const to = list[Math.floor(this.random() * list.length)]!;
    const yaw = this.random() * Math.PI * 2;
    this.units.push({
      n: ++this.n, kind, ...cellAt(to.column, to.row), y: PARACHUTE_HEIGHT, yaw, aim: yaw, landing: PARACHUTE_SECONDS, to, from: null, target: null, firesAt: null,
      nextFire: match.now + PARACHUTE_SECONDS + this.between(FIRE_EVERY) / 2,
    });
  }

  tick(match: Match, dt: number): void {
    for (const next of this.coming.filter((c) => match.now >= c.at)) this.land(match, next.kind);
    this.coming = this.coming.filter((c) => match.now < c.at);
    for (const u of this.units) {
      const floor = u.kind === 'heli' ? HELI_HEIGHT : 0;
      if (u.landing > 0) {
        u.landing = Math.max(0, u.landing - dt);
        u.y = floor + (PARACHUTE_HEIGHT - floor) * (u.landing / PARACHUTE_SECONDS);
        continue;
      }
      u.y = floor;
      this.shoot(match, u, dt);
      // They stand still to aim.
      if (u.firesAt !== null) continue;
      if (u.kind === 'tank') this.drive(match, u, dt);
      else this.fly(match, u, dt);
    }
    this.fling(match, dt);
  }

  // --- Getting about ---

  private drive(match: Match, u: Unit, dt: number): void {
    const to = cellAt(u.to.column, u.to.row);
    const [dx, dz] = [to.x - u.x, to.z - u.z];
    const far = Math.hypot(dx, dz);
    if (far < 0.12) {
      const ways = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        .map(([c, r]) => ({ column: u.to.column + c, row: u.to.row + r }))
        .filter((next) => isRoad(match.round, next.column, next.row));
      // It only turns back at a dead end.
      const on = ways.filter((next) => next.column !== u.from?.column || next.row !== u.from.row);
      const list = on.length > 0 ? on : ways;
      u.from = u.to;
      if (list.length > 0) u.to = list[Math.floor(this.random() * list.length)]!;
      return;
    }
    const turn = angleTo(u.yaw, Math.atan2(dx, dz));
    u.yaw += clamp(turn, -4 * dt, 4 * dt);
    u.aim += clamp(angleTo(u.aim, u.yaw), -3 * dt, 3 * dt);
    if (Math.abs(turn) > 0.3) return;
    const by = Math.min(far, TANK_SPEED * dt);
    u.x += (dx / far) * by;
    u.z += (dz / far) * by;
  }

  /** The helicopter hangs about a little way off whoever it's after. */
  private fly(match: Match, u: Unit, dt: number): void {
    const prey = match.find(u.target);
    if (!prey || prey.status !== 'in') {
      u.target = this.choose(match, u, Infinity)?.id ?? null;
      return;
    }
    const [dx, dz] = [prey.x - u.x, prey.z - u.z];
    const far = Math.hypot(dx, dz);
    u.yaw += clamp(angleTo(u.yaw, Math.atan2(dx, dz)), -2.5 * dt, 2.5 * dt);
    u.aim = u.yaw;
    if (far < 2.8) return;
    u.x = clamp(u.x + (dx / far) * HELI_SPEED * dt, -HALF_X + 0.5, HALF_X - 0.5);
    u.z = clamp(u.z + (dz / far) * HELI_SPEED * dt, -HALF_Z + 0.5, HALF_Z - 0.5);
  }

  // --- Firing ---

  /** Whether nothing's standing in between. */
  private sees(match: Match, u: Unit, p: Person): boolean {
    const far = Math.hypot(p.x - u.x, p.z - u.z);
    const from = u.y + 0.5;
    for (let along = 0.4; along < far; along += 0.3) {
      const t = along / far;
      if (groundAt(match.town, u.x + (p.x - u.x) * t, u.z + (p.z - u.z) * t) > from + (p.y + 0.7 - from) * t) return false;
    }
    return true;
  }

  /** Someone to go for, at random, but whoever's in the lead is a bit more likely. */
  private choose(match: Match, u: Unit, reach: number): Person | null {
    const best = Math.max(1, ...match.players.map((p) => p.score));
    const list = match.onTop()
      .filter((p) => !match.isDown(p) && !match.isSafe(p) && (reach === Infinity || (Math.hypot(p.x - u.x, p.z - u.z) < reach && this.sees(match, u, p))))
      .map((p) => ({ p, weight: p.score === best ? LEADER_WEIGHT : 1 }));
    let roll = this.random() * list.reduce((sum, one) => sum + one.weight, 0);
    for (const one of list) {
      roll -= one.weight;
      if (roll <= 0) return one.p;
    }
    return list.at(-1)?.p ?? null;
  }

  private shoot(match: Match, u: Unit, dt: number): void {
    if (u.firesAt === null) {
      if (match.now < u.nextFire) return;
      const prey = this.choose(match, u, FIRE_REACH);
      // Have another look in a moment.
      if (!prey) {
        u.nextFire = match.now + 0.4;
        return;
      }
      u.target = prey.id;
      u.firesAt = match.now + AIM_SECONDS;
    }
    const prey = match.find(u.target);
    if (!prey || prey.status !== 'in') {
      u.firesAt = null;
      return;
    }
    // It stops following them just before it fires, so stepping aside works.
    if (match.now < u.firesAt - 0.25) u.aim += clamp(angleTo(u.aim, Math.atan2(prey.x - u.x, prey.z - u.z)), -7 * dt, 7 * dt);
    if (match.now < u.firesAt) return;
    u.firesAt = null;
    u.nextFire = match.now + this.between(FIRE_EVERY);
    const from = u.y + 0.5;
    const far = Math.max(1.5, Math.hypot(prey.x - u.x, prey.z - u.z));
    this.darts.push({
      n: ++this.n, x: u.x + Math.sin(u.aim) * 0.5, y: from, z: u.z + Math.cos(u.aim) * 0.5, vx: Math.sin(u.aim) * DART_SPEED, vz: Math.cos(u.aim) * DART_SPEED,
      vy: clamp(((prey.y + 0.7 - from) / far) * DART_SPEED, -DART_SPEED, DART_SPEED), yaw: u.aim, left: DART_SECONDS,
    });
  }

  private fling(match: Match, dt: number): void {
    this.darts = this.darts.filter((d) => {
      d.left -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const hit = match.onTop().find((p) => Math.hypot(p.x - d.x, p.z - d.z) < RADIUS + 0.2 && d.y > p.y - 0.1 && d.y < p.y + HEIGHT + 0.1);
      if (hit) match.push(hit, null, d.vx / DART_SPEED, d.vz / DART_SPEED, DART_PUSH, DART_SLIP);
      return !hit && d.left > 0 && groundAt(match.town, d.x, d.z) < d.y;
    });
  }

  // --- Being smashed ---

  /** Every one of them that `hits` says yes to is finished, for a point each. Another takes its place after a while. */
  smash(match: Match, by: string, hits: (u: Unit) => boolean): number {
    const gone = this.units.filter(hits);
    if (gone.length === 0) return 0;
    this.units = this.units.filter((u) => !gone.includes(u));
    for (const u of gone) this.coming.push({ kind: u.kind, at: match.now + ARMY_BACK });
    match.award(by, TOY_POINTS * gone.length);
    const p = match.find(by);
    if (p) p.tally.toys += gone.length;
    return gone.length;
  }

  view(now: number): UnitView[] {
    return this.units.map((u) => ({
      n: u.n, kind: u.kind, x: round(u.x), y: round(u.y), z: round(u.z), yaw: round(angleTo(0, u.yaw)), aim: round(angleTo(0, u.aim)),
      landing: u.landing > 0, aiming: u.firesAt !== null && u.firesAt > now,
    }));
  }
}
