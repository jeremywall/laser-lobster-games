import { BALL, FOLDS } from './folds.ts';
import { cartSpot, CHECKPOINTS, FINISH, isOut, progressAt, SHREDDERS, SHRED_HIGH, WINDOW_Z } from './office.ts';
import { brush, clamp, newBody, stepPlane, STILL } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import type { Happening, PlaneView, Result, State } from './shared.ts';
import {
  BOOST_SPEED, BOOST_WINDOW, BREAK_SECONDS, FLOOR, FLUNG_SECONDS, LAST_SECONDS, OVER_SECONDS, PICK_SECONDS, POINTS, PRINT_SECONDS, PRINT_SPEED, RACE_MOST, READY_SECONDS,
  THROW_PITCH, THROW_SPEED, TICK_MS,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** How long each thing that happened stays in the news, in ms. */
const NEWS_MS = 2000;
/** How far down the nose has to be held for the boost. */
const DIPPED = -0.4;

export interface Plane extends Body {
  id: string;
  /** Their number, from the order everyone started in. */
  number: number;
  fly: Fly;
  seen: number;
  gone: number;
  cp: number;
  far: number;
  out: number | null;
  /** Seconds the nose has been held down, before the throw. */
  dipped: number;
  /** Points for each race so far. */
  races: number[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const sum = (list: number[]) => list.reduce((all, n) => all + n, 0);

export class Match {
  phase: State['phase'] = 'pick';
  race = 0;
  readonly races: number;
  /** Seconds left in this phase. */
  clock = PICK_SECONDS;
  /** Seconds this race has been going. */
  time = 0;
  /** When the current tick was due, in ms since the game began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  planes: Plane[] = [];
  news: Happening[] = [];
  results: Result[] | null = null;
  /** Whoever's out of the window, first to last. */
  private outs: string[] = [];
  private told = 0;

  constructor(ids: string[], races = 3) {
    this.races = races;
    this.planes = ids.map((id, number) => ({
      // Everyone starts out as something different, going round the ones that fly.
      ...newBody(number % BALL, { x: 0, y: 0, z: 0, yaw: 0 }), id, number, fly: STILL, seen: 0, gone: 0, cp: 0, far: 0, out: null, dipped: 0, races: [],
    }));
    this.lineUp();
  }

  /** Everyone on the mail cart. */
  private lineUp(): void {
    this.results = null;
    this.outs = [];
    this.time = 0;
    this.planes.forEach((p, i) => {
      // Moving along the cart each race, so nobody has the middle all game.
      const at = cartSpot((i + this.race) % this.planes.length, this.planes.length);
      Object.assign(p, newBody(p.fold, at), { gone: 0, cp: 0, far: 0, out: null, dipped: 0 });
      p.far = progressAt(p.x, p.y, p.z);
    });
  }

  plane(id: string): Plane | undefined {
    return this.planes.find((p) => p.id === id);
  }

  // --- What players do ---

  steer(id: string, fly: Fly, n: number): void {
    const p = this.plane(id);
    if (!p) return;
    p.fly = { steer: clamp(fly.steer, -1, 1), nose: clamp(fly.nose, -1, 1), easy: fly.easy };
    p.seen = n;
  }

  /** Changes someone's fold, until the countdown. */
  choose(id: string, fold: number): void {
    const p = this.plane(id);
    if (p && FOLDS[fold] && this.phase === 'pick') p.fold = fold;
  }

  leave(id: string): void {
    this.planes = this.planes.filter((p) => p.id !== id);
    this.outs = this.outs.filter((o) => o !== id);
    this.results = this.results?.filter((r) => r.id !== id) ?? null;
    // If everyone else was already out, that's the race.
    if (this.phase === 'race' && this.planes.length > 0 && this.planes.every((p) => p.out !== null)) this.clock = Math.min(this.clock, 1.5);
  }

  // --- The score ---

  /** First to last: whoever's out, in order, and then by how far they've got. */
  order(): Plane[] {
    const placeOf = (p: Plane) => (p.out === null ? Infinity : this.outs.indexOf(p.id));
    return [...this.planes].sort((a, b) => (a.out !== null || b.out !== null ? (placeOf(a) < placeOf(b) ? -1 : placeOf(a) > placeOf(b) ? 1 : 0) : b.far - a.far || a.number - b.number));
  }

  /** Whoever has the most points of those still here. More than one is a tie. */
  winnerIds(): string[] {
    const most = Math.max(0, ...this.planes.map((p) => sum(p.races)));
    return most === 0 ? [] : this.planes.filter((p) => sum(p.races) === most).map((p) => p.id);
  }

  // --- A tick ---

  tick(): void {
    if (this.finished) return;
    this.clock = Math.max(0, this.clock - DT);
    this.news = this.news.filter((h) => this.madeAt - h.at < NEWS_MS);
    if (this.phase === 'ready') for (const p of this.planes) p.dipped = p.fly.nose < DIPPED ? p.dipped + DT : 0;
    if (this.phase === 'race') this.fly();
    // Adding up lots of little steps never comes to exactly nothing.
    if (this.clock > 1e-6) return;
    if (this.phase === 'pick') {
      this.lineUp();
      this.begin('ready', READY_SECONDS);
    } else if (this.phase === 'ready') {
      this.begin('race', RACE_MOST);
      this.throwAll();
    } else if (this.phase === 'race') this.score();
    else if (this.phase === 'break') {
      this.race++;
      this.lineUp();
      this.begin('pick', PICK_SECONDS);
    } else this.finished = true;
  }

  private begin(phase: State['phase'], seconds: number): void {
    this.phase = phase;
    this.clock = seconds;
  }

  private throwAll(): void {
    for (const p of this.planes) {
      // Down at the right moment, not just all along.
      const boost = p.dipped > 0 && p.dipped <= BOOST_WINDOW + 1e-6;
      p.speed = THROW_SPEED + (boost ? BOOST_SPEED : 0);
      p.pitch = p.fold === BALL ? 0 : THROW_PITCH;
      p.vy = p.fold === BALL ? 4 : 0;
      p.flung = FLUNG_SECONDS;
      if (boost) this.tell('boost', p.id);
    }
  }

  private score(): void {
    const order = this.order();
    order.forEach((p, i) => p.races.push(POINTS[i] ?? 1));
    this.results = order
      .map((p, place): Result => ({ id: p.id, races: [...p.races], total: sum(p.races), place, out: p.out === null ? null : r2(p.out), share: r2(clamp(p.far / FINISH, 0, 1)) }))
      .sort((a, b) => b.total - a.total || a.place - b.place);
    if (this.race + 1 < this.races) this.begin('break', BREAK_SECONDS);
    else this.begin('over', OVER_SECONDS);
  }

  private tell(what: Happening['what'], who: string, num?: number): void {
    this.news.push({ n: ++this.told, at: this.madeAt, what, who, ...(num === undefined ? {} : { num }) });
  }

  private fly(): void {
    this.time += DT;
    const leaving: { p: Plane; when: number }[] = [];
    for (const p of this.planes) {
      if (p.out !== null) {
        // Off over the city, all by itself.
        p.z -= p.speed * DT;
        p.y += 2 * DT;
        continue;
      }
      if (p.gone > 0) {
        p.gone -= DT;
        if (p.gone <= 1e-6) this.print(p);
        continue;
      }
      const from = p.z;
      stepPlane(p, p.fly, DT);
      if (isOut(p)) {
        leaving.push({ p, when: (from - WINDOW_Z) / Math.max(0.01, from - p.z) });
        continue;
      }
      p.far = Math.max(p.far, progressAt(p.x, p.y, p.z));
      while (p.cp + 1 < CHECKPOINTS.length && p.far >= CHECKPOINTS[p.cp + 1]!.along) p.cp++;
      if (SHREDDERS.some((s) => Math.abs(p.x - s.x) < s.half && Math.abs(p.z - s.z) < s.half && p.y < s.high + SHRED_HIGH)) this.crash(p, 'shred');
      else if (p.fold !== BALL && p.y < FLOOR) this.crash(p, 'crash');
    }
    // Two in the same tick: whoever got there sooner.
    for (const { p, when } of leaving.sort((a, b) => a.when - b.when)) {
      p.out = this.time - DT + when * DT;
      p.far = FINISH;
      Object.assign(p, { yaw: Math.PI, pitch: 0.1, vy: 2, wx: 0, wy: 0, wz: 0, stalled: false, speed: Math.max(p.speed, 12) });
      this.outs.push(p.id);
      this.tell('out', p.id, this.outs.length - 1);
      this.clock = Math.min(this.clock, LAST_SECONDS);
    }
    if (leaving.length > 0 && this.planes.every((p) => p.out !== null)) this.clock = Math.min(this.clock, 1.5);
    const flying = this.planes.filter((p) => p.out === null && p.gone <= 0);
    flying.forEach((a, i) => { for (const b of flying.slice(i + 1)) brush(a, b); });
  }

  private crash(p: Plane, what: 'crash' | 'shred'): void {
    this.tell(what, p.id);
    p.gone = PRINT_SECONDS;
    Object.assign(p, { speed: 0, vy: 0, wx: 0, wy: 0, wz: 0, stalled: false, y: Math.max(p.y, FLOOR) });
  }

  private print(p: Plane): void {
    Object.assign(p, newBody(p.fold, CHECKPOINTS[p.cp]!, PRINT_SPEED, p.fold === BALL ? 0 : THROW_PITCH), { gone: 0 });
    this.tell('print', p.id);
  }

  // --- What browsers see ---

  /** Nothing's secret, so it's the same for everyone. */
  view(): State {
    const places = new Map(this.order().map((p, i) => [p.id, i]));
    return {
      phase: this.phase,
      at: this.madeAt,
      race: this.race,
      races: this.races,
      clock: r2(this.clock),
      time: r2(this.time),
      last: this.outs.length > 0,
      planes: this.planes.map((p): PlaneView => ({
        id: p.id, fold: p.fold, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r3(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))), pitch: r3(p.pitch), speed: r2(p.speed), vy: r2(p.vy),
        wx: r2(p.wx), wy: r2(p.wy), wz: r2(p.wz), stalled: p.stalled, flung: r2(p.flung), gone: r2(Math.max(0, p.gone)), cp: p.cp, far: Math.round(p.far), place: places.get(p.id)!,
        out: p.out === null ? null : r2(p.out), total: sum(p.races), seen: p.seen,
      })),
      news: this.news,
      results: this.results,
    };
  }
}
