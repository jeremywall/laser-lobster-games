import { clamp, drift, fly, HANDS_OFF, newPlane, noseOf } from './flight.ts';
import type { Plane, Stick } from './flight.ts';
import { along, angleBetween, gap, Gun, meet, muzzleOf, shotLasts, spotOf, unit } from './guns.ts';
import { stickFrom } from './shared.ts';
import type { News, PlaneView, SentShot, State } from './shared.ts';
import {
  BACK, BUMP, CREDIT_SECONDS, DONE_SECONDS, HEAL, HEALTH, HEAT, HIT_SIZE, OUT_SECONDS, PLAY_SECONDS, READY_SECONDS, SAFE_SECONDS, SHOT, SPARE, TICK_MS, TRUST,
} from './tuning.ts';
import type { Spot, World } from './world.ts';

interface Flier {
  id: string;
  plane: Plane;
  steer: number;
  climb: number;
  /** Buttons down now, and any tapped since the last tick. */
  held: number;
  tapped: number;
  seen: number;
  health: number;
  /** Seconds since somebody hurt it. */
  quiet: number;
  /** Who did, while it still counts. */
  hurtBy: string | null;
  score: number;
  out: number;
  safe: number;
  gun: Gun;
  /** Shots it could send at once now. */
  spare: number;
  /** Where it's been since it last came back, oldest first. */
  trail: { at: number; spot: Spot }[];
}

/** A shot on its way. */
interface Shot {
  n: number;
  by: string;
  from: Spot;
  way: Spot;
  /** Seconds it's been flying, and can. */
  age: number;
  lasts: number;
  /** The time its shooter was looking at when it was fired. */
  saw: number;
}

const SECONDS = { ready: READY_SECONDS, play: PLAY_SECONDS, done: DONE_SECONDS } as const;
/** Enough of everyone's trail to judge the oldest shot that's believed. */
const TRAIL = Math.ceil(TRUST.back / TICK_MS) + 2;
const round = (n: number, by: number): number => Math.round(n * by) / by;
const roundSpot = ([x, y, z]: Spot, by: number): Spot => [round(x, by), round(y, by), round(z, by)];

/** Where the nth of `count` planes starts: spread round a ring, all facing the middle. */
export function startSpot(world: World, n: number, count: number): Plane {
  const a = (n / Math.max(1, count)) * Math.PI * 2;
  const { out, high } = world.start;
  return newPlane(Math.sin(a) * out, high, Math.cos(a) * out, Math.atan2(-Math.sin(a), -Math.cos(a)));
}

/** Where to come back: not near anybody, but no further than it needs to be. */
export function backSpot(world: World, others: readonly Plane[]): Plane {
  const spots = Array.from({ length: BACK.spots }, (_, i) => {
    const plane = startSpot(world, i, BACK.spots);
    return { plane, far: Math.min(...others.map((o) => gap(spotOf(o), spotOf(plane)))) };
  });
  const clear = spots.filter((s) => s.far >= BACK.clear);
  const best = clear.length > 0 ? clear.reduce((a, b) => (b.far < a.far ? b : a)) : spots.reduce((a, b) => (b.far > a.far ? b : a));
  return best.plane;
}

/** Where a trail was at some moment, or null if it's from before the trail began. */
function spotAt(trail: Flier['trail'], at: number): Spot | null {
  const i = trail.findIndex((t) => t.at >= at);
  if (i === -1) return trail.at(-1)?.spot ?? null;
  const b = trail[i]!;
  if (b.at === at) return b.spot;
  const a = trail[i - 1];
  if (!a) return null;
  const t = (at - a.at) / (b.at - a.at);
  return [0, 1, 2].map((k) => a.spot[k]! + (b.spot[k]! - a.spot[k]!) * t) as unknown as Spot;
}

/** One round, as the server has it. */
export class Match {
  phase: State['phase'] = 'ready';
  clock: number = READY_SECONDS;
  finished = false;
  /** When the tick being run was due, in ms since the start. */
  madeAt = 0;
  /** Everyone with the most takedowns, once it's over. */
  winners: string[] = [];
  private fliers: Flier[];
  private shots: Shot[] = [];
  /** What's happened since the last tick began. */
  private news: News[] = [];
  private newsCount = 0;
  private world: World;

  constructor(ids: readonly string[], world: World) {
    this.world = world;
    this.fliers = ids.map((id, i) => ({
      id, plane: startSpot(world, i, ids.length), steer: 0, climb: 0, held: 0, tapped: 0, seen: 0,
      health: HEALTH, quiet: 0, hurtBy: null, score: 0, out: 0, safe: 0, gun: new Gun(), spare: SPARE.shots, trail: [],
    }));
  }

  private find(id: string): Flier | undefined {
    return this.fliers.find((f) => f.id === id);
  }

  plane(id: string): Plane | undefined {
    return this.find(id)?.plane;
  }

  steer(id: string, steer: number, climb: number, held: number, n: number): void {
    const f = this.find(id);
    if (!f) return;
    f.steer = clamp(steer, -1, 1);
    f.climb = clamp(climb, -1, 1);
    f.held = held;
    f.tapped |= held;
    f.seen = Math.max(f.seen, n);
  }

  /**
   * Takes a shot as the player's browser had it, so what they saw is what they hit. Returns whether
   * it went: not too soon after the last, and not when it's too hot.
   */
  shoot(id: string, [x, y, z, dx, dy, dz, saw]: SentShot): boolean {
    const f = this.find(id);
    if (!f || this.phase !== 'play' || f.out > 0 || f.spare < 1 || f.gun.heat >= HEAT.most + HEAT.shot * SPARE.heat) return false;
    f.spare--;
    f.gun.warm();
    f.safe = 0;
    // Anything too far from where the server has the plane goes from there instead.
    const nose = noseOf(f.plane);
    const asked = unit([dx, dy, dz]);
    const way = asked && angleBetween(asked, nose) <= TRUST.turned ? asked : nose;
    const from: Spot = gap([x, y, z], muzzleOf(f.plane)) <= TRUST.far ? [x, y, z] : muzzleOf(f.plane);
    const n = this.tell({ what: 'shot', by: id, from: roundSpot(from, 100), way: roundSpot(way, 10000) });
    this.shots.push({ n, by: id, from, way, age: 0, lasts: shotLasts(this.world, from, way), saw: clamp(saw, this.madeAt - TRUST.back, this.madeAt) });
    return true;
  }

  /** Takes some of a plane's health. `by` is who did it, or null if nobody did. */
  hurt(id: string, amount: number, by: string | null): void {
    const f = this.find(id);
    if (!f || this.phase !== 'play' || f.out > 0 || f.safe > 0) return;
    f.health -= amount;
    if (by) {
      f.hurtBy = by;
      f.quiet = 0;
    }
    if (f.health > 0) return;
    // Somebody who's left doesn't get it.
    const who = f.hurtBy === null || f.quiet > CREDIT_SECONDS ? undefined : this.find(f.hurtBy);
    if (who) who.score++;
    f.health = 0;
    f.out = OUT_SECONDS;
    f.trail = [];
    this.tell({ what: 'down', by: who?.id ?? null, on: id });
  }

  leave(id: string): void {
    this.fliers = this.fliers.filter((f) => f.id !== id);
    this.shots = this.shots.filter((s) => s.by !== id);
  }

  tick(): void {
    if (this.finished) return;
    const dt = TICK_MS / 1000;
    for (const f of this.fliers) this.move(f, dt);
    for (const f of this.fliers) {
      if (f.out > 0) continue;
      f.trail.push({ at: this.madeAt, spot: spotOf(f.plane) });
      if (f.trail.length > TRAIL) f.trail.shift();
    }
    this.shots = this.shots.filter((s) => this.carry(s, dt));
    this.clock -= dt;
    if (this.clock > 1e-6) return;
    if (this.phase === 'done') {
      this.clock = 0;
      this.finished = true;
      return;
    }
    this.phase = this.phase === 'ready' ? 'play' : 'done';
    this.clock = SECONDS[this.phase];
    if (this.phase === 'play') return;
    const most = Math.max(...this.fliers.map((f) => f.score));
    this.winners = this.fliers.filter((f) => f.score === most).map((f) => f.id);
  }

  private move(f: Flier, dt: number): void {
    f.gun.pass(dt);
    // A little quicker than anybody shoots, as no two clocks are quite the same.
    f.spare = Math.min(SPARE.shots, f.spare + (dt / SHOT.each) * 1.05);
    if (f.out > 0) {
      f.out = Math.max(0, f.out - dt);
      if (f.out > 1e-6) drift(f.plane, dt, this.world);
      else this.comeBack(f);
      f.tapped = 0;
      return;
    }
    f.safe = Math.max(0, f.safe - dt);
    f.quiet += dt;
    if (f.quiet > HEAL.after) f.health = Math.min(HEALTH, f.health + HEAL.rate * dt);
    // Before the start and after the end, planes fly themselves.
    const stick: Readonly<Stick> = this.phase === 'play' ? stickFrom(f.steer, f.climb, f.held | f.tapped) : HANDS_OFF;
    f.tapped = 0;
    const { bumps } = f.plane;
    fly(f.plane, stick, dt, this.world);
    if (f.plane.bumps > bumps) this.hurt(f.id, Math.min(f.health - 1, BUMP.most, Math.max(0, f.plane.hit - BUMP.free) * BUMP.each), null);
  }

  private comeBack(f: Flier): void {
    const { bumps } = f.plane;
    f.plane = { ...backSpot(this.world, this.fliers.filter((o) => o !== f && o.out === 0).map((o) => o.plane)), bumps };
    Object.assign(f, { out: 0, safe: SAFE_SECONDS, health: HEALTH, quiet: 0, hurtBy: null, gun: new Gun() });
  }

  /** Flies a shot on, and returns whether it's still going. */
  private carry(s: Shot, dt: number): boolean {
    const next = Math.min(s.lasts, s.age + dt);
    const [a, b] = [along(s.from, s.way, s.age * SHOT.speed), along(s.from, s.way, next * SHOT.speed)];
    for (const f of this.fliers) {
      if (f.id === s.by || f.out > 0 || f.safe > 0) continue;
      // Where its shooter saw this plane, at that moment.
      const [c, d] = [spotAt(f.trail, s.saw + s.age * 1000), spotAt(f.trail, s.saw + next * 1000)];
      if (!c || !d || !meet(a, b, c, d, HIT_SIZE)) continue;
      if (this.phase !== 'play') return false;
      this.tell({ what: 'hit', by: s.by, on: f.id, shot: s.n });
      this.hurt(f.id, SHOT.damage, s.by);
      return false;
    }
    s.age = next;
    return s.age < s.lasts;
  }

  /** Puts something in the next state, and returns its number. */
  private tell(news: News extends infer N ? (N extends News ? Omit<N, 'n'> : never) : never): number {
    const n = ++this.newsCount;
    this.news.push({ n, ...news } as News);
    return n;
  }

  /** Forgets the news, once it's been sent. */
  sent(): void {
    this.news = [];
  }

  view(): State {
    return { phase: this.phase, at: this.madeAt, clock: round(this.clock, 100), planes: this.fliers.map(viewOf), news: this.news, winners: this.winners };
  }
}

function viewOf({ id, plane: p, seen, health, score, out, safe }: Flier): PlaneView {
  return {
    id, seen, x: round(p.x, 100), y: round(p.y, 100), z: round(p.z, 100), yaw: round(p.yaw, 1000), pitch: round(p.pitch, 1000), bank: round(p.bank, 1000),
    turn: round(p.turn, 1000), speed: round(p.speed, 100), boost: round(p.boost, 10), boosting: p.boosting, trick: p.trick, age: round(p.age, 1000),
    rest: round(p.rest, 1000), touch: round(p.touch, 1000), bumps: p.bumps, hit: p.hit, health: Math.ceil(health), score, out: round(out, 100), safe: round(safe, 100),
  };
}
