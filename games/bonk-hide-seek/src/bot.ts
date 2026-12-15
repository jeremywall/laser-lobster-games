import { isBlocked, line, LINES, ROAD } from './city.ts';
import type { Runner, Match } from './match.ts';
import { angleTo, BIKE_SPEED, clamp } from './physics.ts';
import { TICK_MS } from './shared.ts';

/**
 * A computer player. Hiders run away from the seekers, and seekers chase the nearest hider.
 * Both hop on motorcycles now and then, but not too well, so it's fun and not mean.
 */

const DT = TICK_MS / 1000;
const THINK_EVERY = 0.25;
/** The countdown is over this many seconds into a round, as far as a bot can tell. */
const ROUND_START = 12; // Same as READY_SECONDS in match.ts.
/** Seconds a seeker bot waits after the countdown before its first swing. */
const FIRST_BONK: [number, number] = [1, 3];
/** Seconds between swings. */
const BONK_REST: [number, number] = [1, 2.5];
/** Seconds between a hider bot choosing a new place to run to. */
const HIDE_EVERY: [number, number] = [3, 6];
/** The chance of not looking before stepping into the road. */
const CARELESS = 0.25;
/** A seeker bot sometimes stops to look around, so people can get away. */
const LOOK_REST: [number, number] = [0.5, 1.5];
const LOOK_CHANCE = 0.12;
const WALK_MARGIN = 0.9;
const RIDE_MARGIN = 1.3;

interface Point { x: number; z: number }
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** Walkers go by way of street corners, and riders by the middle of crossings. */
const corners: Point[] = [];
const crossings: Point[] = [];
for (let i = 0; i < LINES; i++) {
  for (let j = 0; j < LINES; j++) {
    crossings.push({ x: line(i), z: line(j) });
    const out = ROAD / 2 + 1.5;
    for (const dx of [-out, out]) {
      for (const dz of [-out, out]) corners.push({ x: line(i) + dx, z: line(j) + dz });
    }
  }
}

export class Bot {
  readonly id: string;
  private random: () => number;
  private now = 0;
  private nextThought = 0;
  private goal: Point | null = null;
  private goalUntil = 0;
  private nextAim = 0;
  /** Where it's heading right now, which may only be on the way. */
  private next: Point | null = null;
  private restUntil = 0;
  private bonkFrom: number;
  private bikeFrom: number;
  private looks = true;
  private looksUntil = 0;
  private checkAt = 2;
  private checkSpot: Point = { x: Infinity, z: 0 };
  private stuckCount = 0;
  private unstickUntil = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.bonkFrom = ROUND_START + this.between(...FIRST_BONK);
    this.bikeFrom = this.between(1, 15);
  }

  private between(min: number, max: number) {
    return min + this.random() * (max - min);
  }

  think(match: Match): void {
    this.now += DT;
    const me = match.players.find((p) => p.id === this.id);
    if (!me || match.phase === 'done') return;
    // Hiders run during the countdown. A seeker waits.
    if (match.phase === 'ready' && me.seeker) return;
    if (!match.isUp(me)) {
      this.goal = this.next = null;
      this.checkSpot = { x: Infinity, z: 0 };
      return;
    }
    if (me.seeker && this.now > this.bonkFrom && match.players.some((p) => match.canBonk(me, p))) {
      match.bonk(this.id);
      this.bonkFrom = this.now + this.between(...BONK_REST);
    }
    if (this.now >= this.nextThought) {
      this.nextThought = this.now + THINK_EVERY;
      this.plan(match, me);
    }
    if (!this.next) return;
    if (me.mode === 'ride') this.ride(match, me, this.next);
    else this.walk(match, me, this.next);
  }

  // --- Deciding where to go ---

  private plan(match: Match, me: Runner): void {
    this.noticeIfStuck(match, me);
    if (me.mode === 'walk' && this.now > this.bikeFrom && match.bikeNear(me)) {
      match.useBike(this.id);
      this.goal = this.next = null;
      this.bikeFrom = this.now + this.between(25, 50);
    }
    // Seekers keep aim on whoever is nearest. Hiders move on every few seconds, or when a seeker closes in.
    const scared = !me.seeker && this.nearest(match, me, true) < 18;
    if (!this.goal || this.now > this.goalUntil || (me.seeker && this.now > this.nextAim) || (scared && this.now > this.nextAim)) {
      this.pickGoal(match, me);
    }
    this.next = this.route(me);
  }

  /** How far the closest seeker (or hider, if `seekers` is false) is. */
  private nearest(match: Match, me: Runner, seekers: boolean): number {
    return Math.min(
      Infinity,
      ...match.players.filter((p) => p !== me && p.seeker === seekers && match.isUp(p)).map((p) => far(p, me)),
    );
  }

  private pickGoal(match: Match, me: Runner): void {
    this.next = null;
    if (me.seeker) {
      const prey = match.hiders().filter((p) => match.isUp(p)).sort((a, b) => far(a, me) - far(b, me))[0];
      this.goal = prey ? { x: prey.x, z: prey.z } : null;
      this.goalUntil = this.now + 2;
      this.nextAim = this.now + 0.75;
      if (this.goal && this.random() < LOOK_CHANCE) this.restUntil = this.now + this.between(...LOOK_REST);
      return;
    }
    const seekers = match.players.filter((p) => p.seeker);
    const away = (p: Point) => Math.min(Infinity, ...seekers.map((s) => far(s, p)));
    // Somewhere not too far, with the seekers as far from it as possible.
    const choices = (me.mode === 'ride' ? crossings : corners)
      .filter((p) => far(p, me) > 8 && far(p, me) < 90)
      .sort((a, b) => away(b) - 0.6 * far(b, me) - (away(a) - 0.6 * far(a, me)))
      .slice(0, 4);
    this.goal = choices[Math.floor(this.random() ** 1.5 * choices.length)] ?? null;
    this.goalUntil = this.now + this.between(...HIDE_EVERY);
    this.nextAim = this.now + 1.5;
  }

  /** Straight there if nothing's in the way, otherwise by way of a corner. */
  private route(me: Runner): Point | null {
    const { goal } = this;
    if (!goal) return null;
    const margin = me.mode === 'ride' ? RIDE_MARGIN : WALK_MARGIN;
    const isClear = (p: Point) => !isBlocked(me.x, me.z, p.x, p.z, me.y + 0.5, margin);
    if (isClear(goal)) return goal;
    if (this.next && this.next !== goal && far(this.next, me) > 2.5 && isClear(this.next)) return this.next;
    const trip = (p: Point) => far(p, me) + Math.abs(goal.x - p.x) + Math.abs(goal.z - p.z);
    const options = (me.mode === 'ride' ? crossings : corners)
      .filter((p) => far(p, me) > 2.5 && far(p, me) < 75)
      .sort((a, b) => trip(a) - trip(b));
    return options.find(isClear) ?? options.sort((a, b) => far(a, me) - far(b, me))[0] ?? goal;
  }

  private noticeIfStuck(match: Match, me: Runner): void {
    if (this.now < this.checkAt) return;
    this.checkAt = this.now + 2;
    if (far(me, this.checkSpot) < 1.5) {
      this.stuckCount++;
      this.unstickUntil = this.now + 0.9;
      this.goal = this.next = null;
      if (me.mode === 'walk') match.jump(this.id);
      else if (this.stuckCount > 2) match.useBike(this.id);
    } else {
      this.stuckCount = 0;
    }
    this.checkSpot = { x: me.x, z: me.z };
  }

  // --- Getting there ---

  private walk(match: Match, me: Runner, to: Point): void {
    const distance = far(me, to) || 1;
    let dx = (to.x - me.x) / distance;
    let dz = (to.z - me.z) / distance;
    if (this.unstickUntil > this.now) [dx, dz] = [dz, -dx]; // Sidestep whatever it is.
    else if (this.restUntil > this.now || this.seesCar(match, me, dx, dz)) [dx, dz] = [0, 0];
    match.steer(this.id, dx, dz, false, 0);
  }

  private ride(match: Match, me: Runner, to: Point): void {
    const turn = angleTo(me.yaw, Math.atan2(to.x - me.x, to.z - me.z));
    if (this.unstickUntil > this.now) {
      match.steer(this.id, Math.sign(turn) || 1, -1, true, 0);
      return;
    }
    // Slow down for corners and sharp turns, so they don't circle forever.
    const wanted = clamp(far(me, to) * 0.9, 5, BIKE_SPEED * 0.65) * (Math.abs(turn) > 0.5 ? 0.35 : 1);
    match.steer(this.id, clamp(-turn * 2.5, -1, 1), clamp((wanted - me.speed) / 3, -1, 1), true, 0);
  }

  /** Is a car about to drive through the spot we're stepping into? */
  private seesCar(match: Match, me: Runner, dx: number, dz: number): boolean {
    if (this.now > this.looksUntil) {
      this.looksUntil = this.now + 5;
      this.looks = this.random() > CARELESS;
    }
    if (!this.looks) return false;
    const isInRoad = (n: number) =>
      Array.from({ length: LINES }, (_, i) => Math.abs(n - line(i))).some((d) => d < ROAD / 2);
    if (isInRoad(me.x) || isInRoad(me.z)) return false; // Already crossing, so keep going.
    const ahead = { x: me.x + dx * 5, z: me.z + dz * 5 };
    return match.traffic.cars.some((car) =>
      [0, 0.5, 1].some((t) => far(ahead, {
        x: car.x + Math.sin(car.yaw) * car.speed * t,
        z: car.z + Math.cos(car.yaw) * car.speed * t,
      }) < 4));
  }
}
