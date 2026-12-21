import { angleTo, blocked, clamp, HALL_X, HALL_Z, inBeam, pushOut, RADIUS, roomAt, rooms, solids } from './hall.ts';
import type { Room } from './hall.ts';
import type { Match, Person } from './match.ts';
import { walkTo } from './paths.ts';
import type { Point } from './paths.ts';
import { TICK_MS } from './shared.ts';

/**
 * A computer guard, only for the "Always a statue" test option: in a normal game bots never
 * guard. It strolls between the treasure, the hiding spots and the other halls, sweeping the
 * flashlight from side to side, and turns toward a moving statue it could fairly notice. When the
 * alarm sounds it hurries to where the treasure was. Now and then it switches the light off for a
 * moment. It's meant to be beatable: it strolls slowly,
 * turns no faster than a person would, and doesn't always notice.
 */

const DT = TICK_MS / 1000;
/** How often it looks for statues and picks its way, in seconds. */
const THINK_EVERY = 0.15;
/** How fast it strolls, as a share of full walking speed. */
const STROLL = 0.55;
/** How fast it goes when the alarm sounds. */
const HURRY = 0.9;
/** How far the light sweeps each side of where it's heading, and while it stops for a look round, in radians. */
const SWEEP = 0.7;
const LOOK_ROUND = 1.7;
/** How fast it sweeps (radians of a sine wave a second), and the fastest it can turn, in radians a second. */
const SWEEP_RATE = 1.6;
const TURN = 2.4;
/** How close a moving statue has to be to be heard, in meters, with nothing solid in between. */
export const NOTICE_NEAR = 9;
/** The chance, each time it looks, that it notices a statue it could. */
const NOTICE_CHANCE = 0.4;
/** How long it keeps looking where it last noticed a statue, in seconds. */
const STARE = 1.2;
/** How long it stops at each spot, in seconds (a random time in between). */
const PAUSE: [number, number] = [1, 2.5];
/** How long the light stays on between switching it off, and how long it's off, in seconds. */
const LIGHT_ON: [number, number] = [12, 25];
const LIGHT_OFF: [number, number] = [1, 2];
/** The chance its next spot is by the treasure (wherever it is), and otherwise that it's in the same hall as the stand. */
const TREASURE_CHANCE = 0.5;
const SAME_HALL_CHANCE = 0.6;

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where statues could hide in each hall: behind everything big, seen from the hall's treasure stand. */
export const hidingSpots: Record<Room['id'], Point[]> = { gallery: [], dinosaurs: [], egypt: [] };
for (const s of solids) {
  if (s.kind === 'stand' || s.kind === 'wall') continue;
  const x = (s.x0 + s.x1) / 2;
  const z = (s.z0 + s.z1) / 2;
  const { id, stand } = roomAt(x, z);
  const away = Math.atan2(x - stand.x, z - stand.z);
  const out = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2 + RADIUS + 0.3;
  const spot = { x: x + Math.sin(away) * out, z: z + Math.cos(away) * out };
  const clear = Math.abs(spot.x) < HALL_X - RADIUS && Math.abs(spot.z) < HALL_Z - RADIUS
    && !solids.some((o) => far(spot, { x: clamp(spot.x, o.x0, o.x1), z: clamp(spot.z, o.z0, o.z1) }) < RADIUS + 0.1);
  if (clear) hidingSpots[id].push(spot);
}

export class GuardBot {
  readonly id: string;
  private random: () => number;
  private now = 0;
  private round = 0;
  private nextThought = 0;
  private goal: Point | null = null;
  private pausedUntil = 0;
  private dir: [number, number] = [0, 0];
  /** Which way it's facing, before the sweep. */
  private heading = 0;
  private sweep = 0;
  private noticed: Point | null = null;
  private stareUntil = 0;
  private switchAt = 0;
  private lastSpot: Point = { x: Infinity, z: 0 };
  private stuckFor = 0;
  /** Whether the treasure was being carried when it last looked, to hear the alarm, and hurrying to it. */
  private carried = false;
  private hurrying = false;

  constructor(id: string, random: () => number) {
    this.id = id;
    this.random = random;
  }

  /** Called every tick, before the match moves. */
  think(match: Match): void {
    this.now += DT;
    const me = match.find(this.id);
    if (!me || match.phase !== 'play') return;
    if (this.round !== match.round) this.begin(match, me);
    if (this.now >= this.nextThought) {
      this.nextThought = this.now + THINK_EVERY;
      this.listen(match);
      this.look(match, me);
      this.stroll(match, me);
    }
    this.workLight(match);

    const staring = this.noticed !== null && this.now < this.stareUntil;
    let want: number;
    if (staring) {
      want = Math.atan2(this.noticed!.x - me.x, this.noticed!.z - me.z);
    } else {
      this.sweep += SWEEP_RATE * DT;
      want = this.heading + Math.sin(this.sweep) * (this.now < this.pausedUntil ? LOOK_ROUND : SWEEP);
    }
    const aim = me.aim + clamp(angleTo(me.aim, want), -TURN * DT, TURN * DT);
    // It stands still to look at a statue.
    const [x, z] = staring ? [0, 0] : this.dir;
    match.steer(this.id, x, z, aim, 0);
  }

  private begin(match: Match, me: Person): void {
    this.round = match.round;
    this.goal = null;
    this.dir = [0, 0];
    this.heading = me.aim;
    this.sweep = 0;
    this.noticed = null;
    this.carried = false;
    this.hurrying = false;
    this.pausedUntil = this.now + this.between(PAUSE);
    this.switchAt = this.now + this.between(LIGHT_ON);
  }

  /** The alarm sounds for everyone when the treasure is grabbed: off to where it was, not to who has it. */
  private listen(match: Match): void {
    const carried = match.treasure.carrier !== null;
    if (carried && !this.carried) {
      this.goal = { x: match.treasure.x, z: match.treasure.z };
      this.hurrying = true;
      this.pausedUntil = 0;
    }
    this.carried = carried;
  }

  /** Turns to the nearest moving statue close by, or in the lit beam. One just sent home is left alone. */
  private look(match: Match, me: Person): void {
    let best: Person | undefined;
    for (const p of match.players) {
      if (p === me || p.safeUntil > match.now || !match.isMoving(p) || !this.couldNotice(match, me, p)) continue;
      if (!best || far(me, p) < far(me, best)) best = p;
    }
    if (!best || this.random() >= NOTICE_CHANCE) return;
    this.noticed = { x: best.x, z: best.z };
    this.stareUntil = this.now + STARE;
  }

  private couldNotice(match: Match, me: Person, p: Person): boolean {
    if (far(me, p) <= NOTICE_NEAR && !blocked(me.x, me.z, p.x, p.z)) return true;
    return match.light && inBeam(me, p.x, p.z);
  }

  /** Walks to the next spot, stops there for a look round, then picks another. */
  private stroll(match: Match, me: Person): void {
    const moved = far(me, this.lastSpot);
    this.lastSpot = { x: me.x, z: me.z };
    if (this.now < this.stareUntil || this.now < this.pausedUntil) {
      this.dir = [0, 0];
      this.stuckFor = 0;
      return;
    }
    this.stuckFor = (this.dir[0] || this.dir[1]) && moved < 0.1 ? this.stuckFor + THINK_EVERY : 0;
    if (this.goal && far(me, this.goal) < 0.7) {
      this.goal = null;
      this.hurrying = false;
      this.dir = [0, 0];
      this.pausedUntil = this.now + this.between(PAUSE);
      return;
    }
    // Somebody is standing in the way: go somewhere else.
    if (!this.goal || this.stuckFor > 1) {
      this.goal = this.nextSpot(match);
      this.hurrying = false;
      this.stuckFor = 0;
    }
    const { next } = walkTo(me, this.goal);
    const length = far(me, next);
    if (length < 0.05) return;
    const pace = this.hurrying ? HURRY : STROLL;
    this.dir = [((next.x - me.x) / length) * pace, ((next.z - me.z) / length) * pace];
    this.heading = Math.atan2(this.dir[0], this.dir[1]);
  }

  private nextSpot(match: Match): Point {
    const { treasure } = match;
    if (this.random() < TREASURE_CHANCE) {
      const side = this.random() * Math.PI * 2;
      // Everyone knows where the treasure is until somebody carries it off.
      const { x, z } = treasure.carrier === null ? treasure : match.room.stand;
      const spot = { x: x + Math.sin(side) * 2.6, z: z + Math.cos(side) * 2.6 };
      pushOut(spot);
      return spot;
    }
    const others = rooms.filter((r) => r !== match.room);
    const hall = this.random() < SAME_HALL_CHANCE ? match.room : this.pick(others);
    return this.pick(hidingSpots[hall.id]);
  }

  /** Off for a moment now and then, but not while it's looking at a statue. */
  private workLight(match: Match): void {
    if (this.now < this.switchAt || (match.light && this.now < this.stareUntil)) return;
    match.switchLight(this.id);
    this.switchAt = this.now + this.between(match.light ? LIGHT_ON : LIGHT_OFF);
  }

  private pick<T>(list: T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }

  private between([from, to]: [number, number]): number {
    return from + this.random() * (to - from);
  }
}
