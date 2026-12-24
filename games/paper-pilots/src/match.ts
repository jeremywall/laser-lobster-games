import { isHot } from './air.ts';
import { newTally, pickAwards } from './awards.ts';
import type { Award, Tally } from './awards.ts';
import { BALL, FOLDS } from './folds.ts';
import { AREAS, cartSpot, CUP, flipsOf, inside, officeFor, pickOrders, SHRED_HIGH, TANK_HIGH } from './office.ts';
import type { Air, Office, Order } from './office.ts';
import { isPaper, PAPERS } from './papers.ts';
import { brush, clamp, newBody, stepPlane, STILL } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import { putterAt } from './putter.ts';
import type { Putter } from './putter.ts';
import type { Happening, PlaneView, Result, Shot, State } from './shared.ts';
import { sheetsAt, sheetWay } from './sheets.ts';
import { BAND, CLIP, STICKY, SUPPLIES } from './supplies.ts';
import { batsIn, catAt, gustsAt, stageOf, SURPRISES, vacuumAt } from './surprise.ts';
import type { Surprise, SurpriseKind } from './surprise.ts';
import {
  BOOST_SPEED, BOOST_WINDOW, BREAK_SECONDS, CAT_KEEP, CAT_NEAR, CAT_SHOVE, CAT_TALL, CLIP_SECONDS, CRUMPLE_REST, CRUMPLES, CUP_NEAR, DRAWER_HIGH, DRAWER_NEAR, DRAWER_REST, DRIP_NEAR, FIND_FIRST, FIND_LAST, FLOOR,
  FLUNG_SECONDS, HARD_BUMP, HARD_SPEED, LAST_SECONDS, OVER_SECONDS, PICK_SECONDS, PING_SHOVE, PING_TURN, POINTS, PRINT_SECONDS, PRINT_SPEED, PUTTER_KEEP, PUTTER_KNOCK, PUTTER_NEAR, PUTTER_REST, PUTTER_SHAFT, RACE_MOST,
  READY_SECONDS, SAFE_SECONDS, SECOND_SURPRISE, SHEET_KEEP, SHEET_NEAR, SHEET_REST, SHEET_SHOVE, SHOT_FAR, SHOT_NEAR, SHOT_SECONDS, SHOT_SPEED, SOGGY_SECONDS, STICKY_SECONDS, SURPRISE_EARLY, SWITCH_NEAR,
  SWITCH_SECONDS, TANK_NEAR, TAPE_HIGH, TAPE_NEAR, THROW_PITCH, THROW_SPEED, TICK_MS, VACUUM_HIGH, VACUUM_NEAR,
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
  /** What it's made of: an index into PAPERS. */
  paper: number;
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
  /** And until the putter can. */
  putted: number;
  /** Whether they're in a duct, for counting trips. */
  ducted: boolean;
  /** When they last looked in each drawer, in seconds into the race. */
  looked: Map<number, number>;
  /** For the awards. */
  tally: Tally;
}

/** What the beta's test options ask for. */
export interface Picks {
  /** Which area comes first and which last: numbers into AREAS. */
  first?: number;
  last?: number;
  /** One that happens in the first area of every race, or none at all. */
  surprise?: SurpriseKind | 'never';
}
export function testPicks(options: Record<string, string>): Picks {
  const area = (key: string) => { const i = (AREAS as readonly string[]).indexOf(options[key] ?? ''); return i === -1 ? undefined : i; };
  const surprise = options.surprise === 'never' ? 'never' : SURPRISES.find((s) => s === options.surprise);
  return { first: area('first'), last: area('last'), surprise };
}
/** Puts the areas somebody asked for at the ends. If they asked for the same one at both, it's first. */
function orderWith(order: Order, { first, last }: Picks): Order {
  let middle = order.filter((n) => n !== first && n !== last);
  if (last !== undefined && last !== first) middle = [...middle, last];
  return first === undefined ? middle : [first, ...middle];
}

/** What everybody starts a race with. */
const fresh = () => ({ gone: 0, cp: 0, far: 0, out: null, dipped: 0, holds: null, stuck: 0, safe: 0, bumped: 0, slapped: 0, putted: 0, ducted: false, looked: new Map<number, number>() });

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
/** A tick off a timer. Lots of little steps never come to exactly nothing, so nearly nothing is nothing. */
const down = (left: number) => (left <= DT + 1e-6 ? 0 : left - DT);
const sum = (list: number[]) => list.reduce((all, n) => all + n, 0);

/** What's flying about this tick. */
interface About { sheets: readonly { x: number; y: number; z: number }[]; putter: Putter | null; gusts: Air[] }

/** How far a plane is from the putter's shaft. */
function shaftFar({ pivot, head }: Putter, p: Plane): number {
  const [dx, dy, dz] = [head.x - pivot.x, head.y - pivot.y, head.z - pivot.z];
  const t = clamp(((p.x - pivot.x) * dx + (p.y - pivot.y) * dy + (p.z - pivot.z) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(pivot.x + dx * t - p.x, pivot.y + dy * t - p.y, pivot.z + dz * t - p.z);
}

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
  flips: number[] = AREAS.map(() => 0);
  shots: (Shot & { age: number })[] = [];
  news: Happening[] = [];
  results: Result[] | null = null;
  awards: Award[] | null = null;
  /** The office for this race, and the order its areas are in. */
  office: Office;
  readonly orders: readonly Order[];
  surprises: Surprise[] = [];
  /** The surprises still to come, shuffled, so they all turn up before any does again. */
  private deck: SurpriseKind[] = [];
  private readonly picks: Picks;
  /** Whoever's out of the window, first to last. */
  private outs: string[] = [];
  private told = 0;
  private thrown = 0;
  private readonly random: () => number;

  constructor(ids: string[], races = 3, random: () => number = Math.random, picks: Picks = {}) {
    this.races = races;
    this.random = random;
    this.picks = picks;
    this.orders = pickOrders(races, random).map((order) => orderWith(order, picks));
    this.office = officeFor(this.orders[0]!);
    this.planes = ids.map((id, number) => ({
      // Everyone starts out as something different, going round the ones that fly.
      ...newBody(number % BALL, { x: 0, y: 0, z: 0, yaw: 0 }), id, number, paper: number % PAPERS.length, fly: STILL, seen: 0, races: [], tally: newTally(), ...fresh(),
    }));
    this.nextRace();
  }

  /** A new office, and what's going to happen in it. */
  private nextRace(): void {
    this.office = officeFor(this.orders[this.race]!);
    const { surprise } = this.picks;
    if (surprise !== undefined) this.surprises = surprise === 'never' ? [] : [{ kind: surprise, section: 1, at: null }];
    else {
      const sections = AREAS.map((_, i) => i + 1);
      this.surprises = Array.from({ length: this.random() < SECOND_SURPRISE ? 2 : 1 }, () => {
        if (this.deck.length === 0) this.deck = [...SURPRISES];
        const [kind] = this.deck.splice(Math.floor(this.random() * this.deck.length), 1);
        const [section] = sections.splice(Math.floor(this.random() * sections.length), 1);
        return { kind: kind!, section: section!, at: null };
      });
    }
    this.lineUp();
  }

  /** Everyone on the mail cart. */
  private lineUp(): void {
    this.results = null;
    this.outs = [];
    this.time = 0;
    this.flips.fill(0);
    for (const s of this.surprises) s.at = null;
    this.shots = [];
    this.planes.forEach((p, i) => {
      // Moving along the cart each race, so nobody has the middle all game.
      const at = cartSpot((i + this.race) % this.planes.length, this.planes.length);
      Object.assign(p, newBody(p.fold, at), fresh());
      p.far = this.office.progressAt(p.x, p.y, p.z);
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

  /** And what it's made of. */
  dress(id: string, paper: number): void {
    const p = this.plane(id);
    if (p && isPaper(paper) && this.phase === 'pick') p.paper = paper;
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
    const here = this.office.progressAt(p.x, p.y, p.z);
    const rivals = this.planes
      .filter((o) => o !== p && o.out === null && o.gone <= 0 && o.safe <= 0)
      .map((o) => ({ o, far: Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z), ahead: this.office.progressAt(o.x, o.y, o.z) >= here }))
      .filter(({ far }) => far < SHOT_FAR)
      .sort((a, b) => Number(b.ahead) - Number(a.ahead) || a.far - b.far);
    return rivals[0]?.o ?? null;
  }

  leave(id: string): void {
    this.planes = this.planes.filter((p) => p.id !== id);
    this.outs = this.outs.filter((o) => o !== id);
    this.shots = this.shots.filter((s) => s.to !== id);
    this.awards = this.awards?.filter((a) => a.who !== id) ?? null;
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
      this.nextRace();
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
      .map((p, place): Result => ({ id: p.id, races: [...p.races], total: sum(p.races), place, out: p.out === null ? null : r2(p.out), share: r2(clamp(p.far / this.office.finish, 0, 1)) }))
      .sort((a, b) => b.total - a.total || a.place - b.place);
    if (this.race + 1 < this.races) this.begin('break', BREAK_SECONDS);
    else {
      this.awards = pickAwards(this.planes);
      this.begin('over', OVER_SECONDS);
    }
  }

  private tell(what: Happening['what'], who: string, num?: number, by?: string): void {
    this.news.push({ n: ++this.told, at: this.madeAt, what, who, ...(num === undefined ? {} : { num }), ...(by === undefined ? {} : { by }) });
  }

  private fly(): void {
    const { office } = this;
    this.time += DT;
    this.flips = this.flips.map(down);
    const flips = flipsOf(this.flips);
    this.wake();
    const about: About = { sheets: sheetsAt(office, this.time), putter: putterAt(office, this.time), gusts: gustsAt(office, this.surprises, this.time) };
    const places = new Map(this.order().map((p, i) => [p.id, i]));
    const leaving: { p: Plane; when: number }[] = [];
    for (const p of this.planes) {
      if (p.out !== null) {
        // Off over the city, all by itself.
        p.x += office.outWay.x * p.speed * DT;
        p.z += office.outWay.z * p.speed * DT;
        p.y += 2 * DT;
        continue;
      }
      if (p.gone > 0) {
        p.gone -= DT;
        if (p.gone <= 1e-6) this.print(p);
        continue;
      }
      const [from, fast] = [office.outBy(p), p.speed];
      const hard = stepPlane(office, p, p.fly, DT, flips, about.gusts);
      for (const timer of ['stuck', 'safe', 'bumped', 'slapped', 'putted'] as const) p[timer] = down(p[timer]);
      const past = office.outBy(p);
      if (past > 0) {
        leaving.push({ p, when: clamp(-from / Math.max(0.01, past - from), 0, 1) });
        continue;
      }
      p.far = Math.max(p.far, office.progressAt(p.x, p.y, p.z));
      while (p.cp + 1 < office.checkpoints.length && p.far >= office.checkpoints[p.cp + 1]!.along) p.cp++;
      const ducted = office.rooms.some((r) => r.name === 'duct' && inside(r, p.x, p.y, p.z)) && !office.rooms.some((r) => r.name !== 'duct' && inside(r, p.x, p.y, p.z));
      if (ducted && !p.ducted) p.tally.ducts++;
      p.ducted = ducted;
      if (office.shredders.some((s) => Math.abs(p.x - s.x) < s.half && Math.abs(p.z - s.z) < s.half && p.y < s.high + SHRED_HIGH)) this.crash(p, 'shred');
      else if (this.gobbled(p)) this.crash(p, 'vacuum');
      else if (p.fold !== BALL && p.y < FLOOR) this.crash(p, 'crash');
      else {
        if (hard >= HARD_BUMP && hard * fast >= HARD_SPEED) this.crumple(p);
        this.meet(p, about, places.get(p.id)! / Math.max(1, this.planes.length - 1));
      }
    }
    this.bat();
    this.flyShots();
    // Two in the same tick: whoever got there sooner.
    for (const { p, when } of leaving.sort((a, b) => a.when - b.when)) {
      p.out = this.time - DT + when * DT;
      p.far = office.finish;
      Object.assign(p, { yaw: office.outYaw, pitch: 0.1, vy: 2, wx: 0, wy: 0, wz: 0, stalled: false, speed: Math.max(p.speed, 12) });
      this.outs.push(p.id);
      this.tell('out', p.id, this.outs.length - 1);
      this.clock = Math.min(this.clock, LAST_SECONDS);
    }
    if (leaving.length > 0 && this.planes.every((p) => p.out !== null)) this.clock = Math.min(this.clock, 1.5);
    const flying = this.planes.filter((p) => p.out === null && p.gone <= 0);
    flying.forEach((a, i) => { for (const b of flying.slice(i + 1)) brush(a, b); });
  }

  /** Starts a surprise once somebody's nearly there. */
  private wake(): void {
    const first = Math.max(0, ...this.planes.map((p) => p.far));
    this.surprises.forEach((s, i) => {
      if (s.at !== null || first < this.office.sections[s.section]!.from - SURPRISE_EARLY) return;
      s.at = r2(this.time);
      this.tell('surprise', '', i);
    });
  }

  /** Whether the vacuum's got them. */
  private gobbled(p: Plane): boolean {
    return this.surprises.some((s) => {
      if (s.kind !== 'vacuum' || stageOf(s, this.time).stage !== 'going' || p.y > VACUUM_HIGH / 2) return false;
      const v = vacuumAt(this.office, s, this.time);
      return Math.hypot(p.x - v.x, p.z - v.z) < VACUUM_NEAR;
    });
  }

  /** The cat has a go at whoever's nearest. */
  private bat(): void {
    for (const s of this.surprises) {
      const { stage, since } = stageOf(s, this.time);
      if (s.kind !== 'cat' || stage !== 'going' || !batsIn(since, DT)) continue;
      const cat = catAt(this.office, s);
      const [near] = this.planes
        .filter((p) => p.out === null && p.gone <= 0 && Math.abs(p.y - cat.y) < CAT_TALL)
        .map((p) => ({ p, far: Math.hypot(p.x - cat.x, p.z - cat.z) }))
        .filter(({ far }) => far < CAT_NEAR)
        .sort((a, b) => a.far - b.far);
      if (!near) continue;
      const { p, far } = near;
      p.wx += ((p.x - cat.x) / Math.max(0.1, far)) * CAT_SHOVE;
      p.wz += ((p.z - cat.z) / Math.max(0.1, far)) * CAT_SHOVE;
      p.speed *= CAT_KEEP;
      p.tally.batted++;
      this.tell('bat', p.id);
      this.crumple(p);
    }
  }

  private crumple(p: Plane): void {
    if (p.bumped > 0) return;
    p.bumped = CRUMPLE_REST;
    p.tally.crumpled++;
    if (p.crumple === CRUMPLES) return;
    p.crumple++;
    this.tell('crumple', p.id, p.crumple);
  }

  /** Everything they might be flying through or past. `back` is how far back they are, from 0 (first) to 1 (last). */
  private meet(p: Plane, { sheets, putter }: About, back: number): void {
    const { office } = this;
    const near = (o: { x: number; z: number }, far: number) => Math.hypot(p.x - o.x, p.z - o.z) < far;
    if (p.crumple > 0 && p.y < TAPE_HIGH && office.tapes.some((t) => near(t, TAPE_NEAR))) {
      p.crumple = 0;
      p.tally.taped++;
      this.tell('tape', p.id);
    }
    const wet = this.rainedOn(p);
    const tank = office.solidsNear(p.x, p.z).some((s) => s.kind === 'tank' && inside(s, p.x, 1, p.z)) && p.y < TANK_HIGH + TANK_NEAR;
    if (wet || tank || office.drips.some((d) => near(d, DRIP_NEAR)) || office.cups.some((c) => near(c, CUP_NEAR) && p.y > c.y - 0.5 && p.y < c.y + CUP.high + 1.2)) {
      if (p.soggy < SOGGY_SECONDS - 1) {
        p.tally.soggy++;
        // 0 is coffee, 1 is water.
        this.tell('splash', p.id, wet || tank ? 1 : 0);
      }
      p.soggy = SOGGY_SECONDS;
    }
    if (p.soggy > 0 && !wet && isHot(office, p.x, p.y, p.z)) {
      p.soggy = 0;
      this.tell('dry', p.id);
    }
    office.switches.forEach((s, i) => {
      // Once it's been flown through, it does nothing more until it goes back.
      if (this.flips[i]! > 0 || !near(s, SWITCH_NEAR)) return;
      this.flips[i] = SWITCH_SECONDS;
      p.tally.switches++;
      this.tell('switch', p.id, i);
    });
    if (p.holds === null && p.y < DRAWER_HIGH) {
      const i = office.drawers.findIndex((d, n) => near(d, DRAWER_NEAR) && this.time - (p.looked.get(n) ?? -Infinity) > DRAWER_REST);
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
      const way = sheetWay(office);
      p.wx += way.x * SHEET_SHOVE;
      p.wz += way.z * SHEET_SHOVE;
      p.tally.slapped++;
      p.speed *= SHEET_KEEP;
      this.tell('sheet', p.id);
    }
    if (putter && p.putted <= 0 && (Math.hypot(p.x - putter.head.x, p.y - putter.head.y, p.z - putter.head.z) < PUTTER_NEAR || shaftFar(putter, p) < PUTTER_SHAFT)) {
      p.putted = PUTTER_REST;
      // Even at the top of its swing it gives you a nudge.
      const fast = Math.hypot(putter.way.x, putter.way.z);
      const knock = PUTTER_KNOCK * Math.max(0.4, fast) / Math.max(0.01, fast);
      p.wx += putter.way.x * knock;
      p.wz += putter.way.z * knock;
      p.speed *= PUTTER_KEEP;
      p.tally.putted++;
      this.tell('putt', p.id);
      this.crumple(p);
    }
  }

  /** Whether they're under the sprinklers. */
  private rainedOn(p: Plane): boolean {
    return this.surprises.some((s) => s.kind === 'sprinklers' && stageOf(s, this.time).stage === 'going' && this.office.sections[s.section]!.rooms.some((r) => inside(r, p.x, p.y, p.z)));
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
      if (!this.office.rooms.some((r) => inside(r, s.x, s.y, s.z))) return false;
      if (far * (1 - step) > SHOT_NEAR) return true;
      if (to.safe <= 0) this.hit(to, s.kind, s.from);
      return false;
    });
  }

  private hit(p: Plane, kind: number, by: string): void {
    p.safe = SAFE_SECONDS;
    p.tally.hit++;
    const thrower = this.plane(by);
    if (thrower) thrower.tally.threw++;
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

  private crash(p: Plane, what: 'crash' | 'shred' | 'vacuum'): void {
    this.tell(what, p.id);
    p.tally[what === 'crash' ? 'crashed' : what === 'shred' ? 'shredded' : 'vacuumed']++;
    p.gone = PRINT_SECONDS;
    p.stuck = 0;
    p.ducted = false;
    Object.assign(p, { speed: 0, vy: 0, wx: 0, wy: 0, wz: 0, stalled: false, soggy: 0, heavy: 0, y: Math.max(p.y, FLOOR) });
  }

  private print(p: Plane): void {
    Object.assign(p, newBody(p.fold, this.office.checkpoints[p.cp]!, PRINT_SPEED, p.fold === BALL ? 0 : THROW_PITCH), { gone: 0 });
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
      order: this.office.order,
      surprises: this.surprises,
      clock: r2(this.clock),
      time: r2(this.time),
      last: this.outs.length > 0,
      planes: this.planes.map((p): PlaneView => ({
        id: p.id, fold: p.fold, paper: p.paper, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r3(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))), pitch: r3(p.pitch), speed: r2(p.speed), vy: r2(p.vy),
        wx: r2(p.wx), wy: r2(p.wy), wz: r2(p.wz), stalled: p.stalled, flung: r2(p.flung), crumple: p.crumple, soggy: r2(p.soggy), heavy: r2(p.heavy), stuck: r2(p.stuck), safe: r2(p.safe), holds: p.holds, gone: r2(Math.max(0, p.gone)), cp: p.cp, far: Math.round(p.far), place: places.get(p.id)!,
        out: p.out === null ? null : r2(p.out), total: sum(p.races), seen: p.seen,
      })),
      flips: this.flips.map(r2),
      shots: this.shots.map(({ n, kind, from, to, x, y, z }) => ({ n, kind, from, to, x: r2(x), y: r2(y), z: r2(z) })),
      news: this.news,
      results: this.results,
      awards: this.awards,
    };
  }
}
