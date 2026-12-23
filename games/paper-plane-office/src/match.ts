import { isHot } from './air.ts';
import { BALL, FOLDS } from './folds.ts';
import { cartSpot, CHECKPOINTS, CUP, CUPS, DRAWERS, DRIPS, FINISH, flipsOf, inside, isOut, progressAt, ROOMS, SHREDDERS, SHRED_HIGH, SWITCHES, TAPES, WINDOW_Z } from './office.ts';
import { brush, clamp, newBody, stepPlane, STILL } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import type { Happening, PlaneView, Result, Shot, State } from './shared.ts';
import { sheetsAt } from './sheets.ts';
import { BAND, CLIP, STICKY, SUPPLIES } from './supplies.ts';
import {
  BOOST_SPEED, BOOST_WINDOW, BREAK_SECONDS, CLIP_SECONDS, CRUMPLE_REST, CRUMPLES, CUP_NEAR, DRAWER_HIGH, DRAWER_NEAR, DRAWER_REST, DRIP_NEAR, FIND_FIRST, FIND_LAST, FLOOR, FLUNG_SECONDS,
  HARD_BUMP, HARD_SPEED, LAST_SECONDS, OVER_SECONDS, PICK_SECONDS, PING_SHOVE, PING_TURN, POINTS, PRINT_SECONDS, PRINT_SPEED, RACE_MOST, READY_SECONDS, SAFE_SECONDS, SHEET_KEEP, SHEET_NEAR, SHEET_REST,
  SHEET_SHOVE, SHOT_FAR, SHOT_NEAR, SHOT_SECONDS, SHOT_SPEED, SOGGY_SECONDS, STICKY_SECONDS, SWITCH_NEAR, SWITCH_SECONDS, TAPE_HIGH, TAPE_NEAR, THROW_PITCH, THROW_SPEED, TICK_MS,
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
  /** The supply they're holding, if any. */
  holds: number | null;
  /** Seconds left with a sticky note in their face, and of not being hit again. */
  stuck: number;
  safe: number;
  /** Seconds until another bump crumples them, and until another sheet of paper can hit them. */
  bumped: number;
  slapped: number;
  /** When they last looked in each drawer, in seconds into the race. */
  looked: Map<number, number>;
}

/** What everybody starts a race with. */
const fresh = () => ({ gone: 0, cp: 0, far: 0, out: null, dipped: 0, holds: null, stuck: 0, safe: 0, bumped: 0, slapped: 0, looked: new Map<number, number>() });

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** A tick off a timer. Lots of little steps never come to exactly nothing, so nearly nothing is nothing. */
const down = (left: number) => (left <= DT + 1e-6 ? 0 : left - DT);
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
  /** Seconds until each switch goes back. */
  flips: number[] = SWITCHES.map(() => 0);
  shots: (Shot & { age: number })[] = [];
  news: Happening[] = [];
  results: Result[] | null = null;
  /** Whoever's out of the window, first to last. */
  private outs: string[] = [];
  private told = 0;
  private thrown = 0;
  private readonly random: () => number;

  constructor(ids: string[], races = 3, random: () => number = Math.random) {
    this.races = races;
    this.random = random;
    this.planes = ids.map((id, number) => ({
      // Everyone starts out as something different, going round the ones that fly.
      ...newBody(number % BALL, { x: 0, y: 0, z: 0, yaw: 0 }), id, number, fly: STILL, seen: 0, races: [], ...fresh(),
    }));
    this.lineUp();
  }

  /** Everyone on the mail cart. */
  private lineUp(): void {
    this.results = null;
    this.outs = [];
    this.time = 0;
    this.flips.fill(0);
    this.shots = [];
    this.planes.forEach((p, i) => {
      // Moving along the cart each race, so nobody has the middle all game.
      const at = cartSpot((i + this.race) % this.planes.length, this.planes.length);
      Object.assign(p, newBody(p.fold, at), fresh());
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

  /** Throws what they're holding at the nearest rival ahead, or else the nearest one behind. They keep it if nobody's near enough. */
  throw(id: string): void {
    const p = this.plane(id);
    if (!p || this.phase !== 'race' || p.holds === null || p.out !== null || p.gone > 0) return;
    const to = this.targetOf(p);
    if (!to) {
      this.tell('nobody', id);
      return;
    }
    this.shots.push({ n: ++this.thrown, kind: p.holds, from: id, to: to.id, x: p.x, y: p.y + 0.5, z: p.z, age: 0 });
    this.tell('throw', id, p.holds);
    p.holds = null;
  }

  /** Who they'd hit if they threw something now. */
  targetOf(p: Plane): Plane | null {
    const here = progressAt(p.x, p.y, p.z);
    const rivals = this.planes
      .filter((o) => o !== p && o.out === null && o.gone <= 0 && o.safe <= 0)
      .map((o) => ({ o, far: Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z), ahead: progressAt(o.x, o.y, o.z) >= here }))
      .filter(({ far }) => far < SHOT_FAR)
      .sort((a, b) => Number(b.ahead) - Number(a.ahead) || a.far - b.far);
    return rivals[0]?.o ?? null;
  }

  leave(id: string): void {
    this.planes = this.planes.filter((p) => p.id !== id);
    this.outs = this.outs.filter((o) => o !== id);
    this.shots = this.shots.filter((s) => s.to !== id);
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

  private tell(what: Happening['what'], who: string, num?: number, by?: string): void {
    this.news.push({ n: ++this.told, at: this.madeAt, what, who, ...(num === undefined ? {} : { num }), ...(by === undefined ? {} : { by }) });
  }

  private fly(): void {
    this.time += DT;
    this.flips = this.flips.map(down);
    const flips = flipsOf(this.flips);
    const sheets = sheetsAt(this.time);
    const places = new Map(this.order().map((p, i) => [p.id, i]));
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
      const [from, fast] = [p.z, p.speed];
      const hard = stepPlane(p, p.fly, DT, flips);
      for (const timer of ['stuck', 'safe', 'bumped', 'slapped'] as const) p[timer] = down(p[timer]);
      if (isOut(p)) {
        leaving.push({ p, when: (from - WINDOW_Z) / Math.max(0.01, from - p.z) });
        continue;
      }
      p.far = Math.max(p.far, progressAt(p.x, p.y, p.z));
      while (p.cp + 1 < CHECKPOINTS.length && p.far >= CHECKPOINTS[p.cp + 1]!.along) p.cp++;
      if (SHREDDERS.some((s) => Math.abs(p.x - s.x) < s.half && Math.abs(p.z - s.z) < s.half && p.y < s.high + SHRED_HIGH)) this.crash(p, 'shred');
      else if (p.fold !== BALL && p.y < FLOOR) this.crash(p, 'crash');
      else {
        if (hard >= HARD_BUMP && hard * fast >= HARD_SPEED && p.bumped <= 0) this.crumple(p);
        this.meet(p, sheets, places.get(p.id)! / Math.max(1, this.planes.length - 1));
      }
    }
    this.flyShots();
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

  private crumple(p: Plane): void {
    p.bumped = CRUMPLE_REST;
    if (p.crumple === CRUMPLES) return;
    p.crumple++;
    this.tell('crumple', p.id, p.crumple);
  }

  /** Everything they might be flying through or past. `back` is how far back they are, from 0 (first) to 1 (last). */
  private meet(p: Plane, sheets: readonly { x: number; y: number; z: number }[], back: number): void {
    const near = (o: { x: number; z: number }, far: number) => Math.hypot(p.x - o.x, p.z - o.z) < far;
    if (p.crumple > 0 && p.y < TAPE_HIGH && TAPES.some((t) => near(t, TAPE_NEAR))) {
      p.crumple = 0;
      this.tell('tape', p.id);
    }
    if (DRIPS.some((d) => near(d, DRIP_NEAR)) || CUPS.some((c) => near(c, CUP_NEAR) && p.y > c.y - 0.5 && p.y < c.y + CUP.high + 1.2)) {
      if (p.soggy < SOGGY_SECONDS - 1) this.tell('splash', p.id);
      p.soggy = SOGGY_SECONDS;
    }
    if (p.soggy > 0 && isHot(p.x, p.y, p.z)) {
      p.soggy = 0;
      this.tell('dry', p.id);
    }
    SWITCHES.forEach((s, i) => {
      // Once it's been flown through, it does nothing more until it goes back.
      if (this.flips[i]! > 0 || !near(s, SWITCH_NEAR)) return;
      this.flips[i] = SWITCH_SECONDS;
      this.tell('switch', p.id, i);
    });
    if (p.holds === null && p.y < DRAWER_HIGH) {
      const i = DRAWERS.findIndex((d, n) => near(d, DRAWER_NEAR) && this.time - (p.looked.get(n) ?? -Infinity) > DRAWER_REST);
      if (i !== -1) {
        p.looked.set(i, this.time);
        if (this.random() < FIND_FIRST + (FIND_LAST - FIND_FIRST) * (this.planes.length === 1 ? 1 : back)) {
          p.holds = Math.min(SUPPLIES.length - 1, Math.floor(this.random() * SUPPLIES.length));
          this.tell('find', p.id, p.holds);
        } else this.tell('empty', p.id);
      }
    }
    if (p.slapped <= 0 && sheets.some((s) => near(s, SHEET_NEAR) && Math.abs(p.y - s.y) < SHEET_NEAR)) {
      p.slapped = SHEET_REST;
      p.wz -= SHEET_SHOVE;
      p.speed *= SHEET_KEEP;
      this.tell('sheet', p.id);
    }
  }

  /** Each heads straight for whoever it was thrown at, and is lost if there's a wall in the way. */
  private flyShots(): void {
    this.shots = this.shots.filter((s) => {
      const to = this.plane(s.to);
      s.age += DT;
      if (!to || to.out !== null || to.gone > 0 || s.age > SHOT_SECONDS) return false;
      const far = Math.hypot(to.x - s.x, to.y - s.y, to.z - s.z);
      const step = Math.min(1, (SHOT_SPEED * DT) / Math.max(0.01, far));
      s.x += (to.x - s.x) * step;
      s.y += (to.y - s.y) * step;
      s.z += (to.z - s.z) * step;
      if (!ROOMS.some((r) => inside(r, s.x, s.y, s.z))) return false;
      if (far * (1 - step) > SHOT_NEAR) return true;
      if (to.safe <= 0) this.hit(to, s.kind, s.from);
      return false;
    });
  }

  private hit(p: Plane, kind: number, by: string): void {
    p.safe = SAFE_SECONDS;
    if (kind === STICKY) p.stuck = STICKY_SECONDS;
    if (kind === CLIP) p.heavy = CLIP_SECONDS;
    if (kind === BAND) {
      const side = this.random() < 0.5 ? -1 : 1;
      p.wx -= Math.cos(p.yaw) * side * PING_SHOVE;
      p.wz += Math.sin(p.yaw) * side * PING_SHOVE;
      p.yaw -= side * PING_TURN;
    }
    this.tell('hit', p.id, kind, by);
  }

  private crash(p: Plane, what: 'crash' | 'shred'): void {
    this.tell(what, p.id);
    p.gone = PRINT_SECONDS;
    p.stuck = 0;
    Object.assign(p, { speed: 0, vy: 0, wx: 0, wy: 0, wz: 0, stalled: false, soggy: 0, heavy: 0, y: Math.max(p.y, FLOOR) });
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
        wx: r2(p.wx), wy: r2(p.wy), wz: r2(p.wz), stalled: p.stalled, flung: r2(p.flung), crumple: p.crumple, soggy: r2(p.soggy), heavy: r2(p.heavy), stuck: r2(p.stuck), safe: r2(p.safe), holds: p.holds, gone: r2(Math.max(0, p.gone)), cp: p.cp, far: Math.round(p.far), place: places.get(p.id)!,
        out: p.out === null ? null : r2(p.out), total: sum(p.races), seen: p.seen,
      })),
      flips: this.flips.map(r2),
      shots: this.shots.map(({ n, kind, from, to, x, y, z }) => ({ n, kind, from, to, x: r2(x), y: r2(y), z: r2(z) })),
      news: this.news,
      results: this.results,
    };
  }
}
