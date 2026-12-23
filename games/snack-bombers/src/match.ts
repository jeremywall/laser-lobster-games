import { CANOPY, HALF_X, BACK_Z, FRONT_Z, nestAt, nestFor, PEOPLE, spotAt, SPOTS, UMBRELLAS } from './beach.ts';
import { HATS } from './hats.ts';
import { brush, clamp, newBody, stepGull, STILL, topAt } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import type { GullView, Happening, Result, SnackView, State } from './shared.ts';
import { isBig, SNACKS } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import {
  BIG_BASE, BIG_PER, BREAK_SECONDS, BUMP_BOUNCE, BUMP_FALL, BUMP_HIGH, BUMP_LOW, BUMP_REACH, CROSS_SECONDS, CRUISE, DROPPER_WAIT, GRAB_HIGH, GRAB_REACH, GRAVITY,
  LOOSE_SECONDS, LOOSE_WAIT, NEST_REACH, NEST_TALL, OVER_SECONDS, PICK_SECONDS, READY_SECONDS, ROUND_SECONDS, RUSH_SECONDS, RUSH_TIMES, SAFE_SECONDS,
  SNACK_CLEAR, SNACK_EVERY, SNACKS_BASE, SNACKS_EACH, SNACKS_MOST, TICK_MS, TUMBLE_SECONDS,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** How long each thing that happened stays in the news, in ms. */
const NEWS_MS = 2000;
/** The highest a snack floats out of the sea or lies off the sand. */
const LYING = 0.35;

export interface Gull extends Body {
  id: string;
  /** Their number, from the order everyone started in. */
  number: number;
  hat: number;
  nest: number;
  fly: Fly;
  seen: number;
  held: SnackKind | null;
  safe: number;
  haul: SnackKind[];
  round: number;
  /** Points in each round so far, this one not included until it's over. */
  past: number[];
}

export interface Snack {
  id: number;
  kind: SnackKind;
  /** Where it's sitting, or -1 if it's been dropped. */
  spot: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds since it was dropped, and by whom. */
  age: number;
  by: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export class Match {
  phase: State['phase'] = 'pick';
  round = 0;
  readonly rounds: number;
  /** Seconds left in this phase. */
  clock = PICK_SECONDS;
  /** Seconds the beach has been going. */
  time = 0;
  /** When the current tick was due, in ms since the game began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  gulls: Gull[] = [];
  snacks: Snack[] = [];
  news: Happening[] = [];
  results: Result[] | null = null;
  private readonly players: number;
  private readonly random: () => number;
  private ids = 0;
  private told = 0;
  /** Seconds until the next new snack. */
  private next = 0;
  /** Seconds each person is still cross for, having been robbed. */
  private cross = PEOPLE.map(() => 0);

  constructor(ids: string[], rounds = 3, random: () => number = Math.random) {
    this.players = ids.length;
    this.rounds = rounds;
    this.random = random;
    const first = Math.floor(random() * HATS.length);
    this.gulls = ids.map((id, number) => ({
      ...newBody({ x: 0, y: 0, z: 0, yaw: 0 }), id, number, hat: (first + number) % HATS.length, nest: 0, fly: STILL, seen: 0, held: null, safe: 0, haul: [], round: 0, past: [],
    }));
    this.lineUp();
  }

  /** Everyone back on their nest, and a fresh beach. */
  private lineUp(): void {
    this.results = null;
    for (const g of this.gulls) {
      g.nest = nestFor(g.number, this.players, this.round);
      const { x, y, z } = nestAt(g.nest);
      Object.assign(g, newBody({ x, y: y + 0.9, z, yaw: Math.PI }));
      Object.assign(g, { held: null, safe: 0, haul: [], round: 0 });
    }
    this.snacks = [];
    this.cross.fill(0);
    this.next = SNACK_EVERY;
    while (this.snacks.length < this.wanted && this.putOut()) { /* One more. */ }
  }

  gull(id: string): Gull | undefined {
    return this.gulls.find((g) => g.id === id);
  }

  // --- What players do ---

  steer(id: string, fly: Fly, n: number): void {
    const g = this.gull(id);
    if (!g) return;
    g.fly = { steer: clamp(fly.steer, -1, 1), push: clamp(fly.push, -1, 1), flap: fly.flap, dive: fly.dive };
    g.seen = n;
  }

  drop(id: string): void {
    const g = this.gull(id);
    if (this.phase === 'play' && g && g.held !== null && g.tumble <= 0) this.letGo(g, 0);
  }

  /** Changes someone's hat, until the first round starts. */
  dress(id: string, hat: number): void {
    const g = this.gull(id);
    if (g && this.round === 0 && (this.phase === 'pick' || this.phase === 'ready')) g.hat = hat;
  }

  leave(id: string): void {
    const g = this.gull(id);
    if (!g) return;
    if (g.held !== null && this.phase === 'play') this.letGo(g, 0);
    this.gulls = this.gulls.filter((o) => o !== g);
    this.results = this.results?.filter((r) => r.id !== id) ?? null;
  }

  // --- The score ---

  /** Snacks brought home now count double. */
  get rush(): boolean {
    return this.phase === 'play' && this.clock <= RUSH_SECONDS;
  }

  private total(g: Gull): number {
    return g.past.reduce((sum, n) => sum + n, 0) + (this.results ? 0 : g.round);
  }

  /** Whoever has the most points of those still here. More than one is a tie, and with no points at all nobody won. */
  winnerIds(): string[] {
    const most = Math.max(0, ...this.gulls.map((g) => this.total(g)));
    return most === 0 ? [] : this.gulls.filter((g) => this.total(g) === most).map((g) => g.id);
  }

  // --- A tick ---

  tick(): void {
    if (this.finished) return;
    this.clock = Math.max(0, this.clock - DT);
    this.time += DT;
    this.news = this.news.filter((h) => this.madeAt - h.at < NEWS_MS);
    if (this.phase === 'play') this.play();
    // Adding up lots of little steps never comes to exactly nothing.
    if (this.clock > 1e-6) return;
    if (this.phase === 'pick') this.begin('ready', READY_SECONDS);
    else if (this.phase === 'ready') {
      this.begin('play', ROUND_SECONDS);
      // Straight off the nest, already gliding.
      for (const g of this.gulls) g.speed = CRUISE;
    } else if (this.phase === 'play') this.score();
    else if (this.phase === 'break') {
      this.round++;
      this.lineUp();
      this.begin('ready', READY_SECONDS);
    } else this.finished = true;
  }

  private begin(phase: State['phase'], seconds: number): void {
    this.phase = phase;
    this.clock = seconds;
  }

  private score(): void {
    for (const g of this.gulls) g.past.push(g.round);
    this.results = this.gulls.map((g) => ({ id: g.id, rounds: [...g.past], total: g.past.reduce((sum, n) => sum + n, 0) })).sort((a, b) => b.total - a.total);
    if (this.round + 1 < this.rounds) this.begin('break', BREAK_SECONDS);
    else this.begin('over', OVER_SECONDS);
  }

  private play(): void {
    this.cross = this.cross.map((left) => Math.max(0, left - DT));
    for (const g of this.gulls) {
      g.safe = Math.max(0, g.safe - DT);
      g.load = g.held === null ? 0 : SNACKS[g.held]!.weight;
      stepGull(g, g.fly, DT);
    }
    this.bumps();
    this.fall();
    // Whoever's nearest gets it, so it doesn't matter who joined first.
    for (const snack of [...this.snacks]) this.snatch(snack);
    for (const g of this.gulls) this.bringHome(g);
    this.next -= DT;
    if (this.next <= 0) {
      this.next = SNACK_EVERY;
      if (this.snacks.length < this.wanted) this.putOut();
    }
  }

  private tell(h: Omit<Happening, 'n' | 'at'>): void {
    this.news.push({ n: ++this.told, at: this.madeAt, ...h });
  }

  // --- Bumping ---

  private bumps(): void {
    for (const a of this.gulls) {
      for (const b of this.gulls) {
        if (a === b || a.tumble > 0 || b.tumble > 0 || b.safe > 0) continue;
        const above = a.y - b.y;
        if (above < BUMP_LOW || above > BUMP_HIGH || a.vy > -BUMP_FALL || a.vy > b.vy - BUMP_FALL / 2 || Math.hypot(a.x - b.x, a.z - b.z) > BUMP_REACH) continue;
        this.tell({ what: 'bump', who: a.id, whom: b.id, kind: b.held ?? -1 });
        a.vy = BUMP_BOUNCE;
        b.tumble = TUMBLE_SECONDS;
        b.safe = TUMBLE_SECONDS + SAFE_SECONDS;
        if (b.held !== null) this.letGo(b, 5, false);
      }
    }
    this.gulls.forEach((a, i) => { for (const b of this.gulls.slice(i + 1)) brush(a, b); });
  }

  // --- Snacks ---

  /** How many there should be about. */
  private get wanted(): number {
    return Math.min(SNACKS_MOST, SNACKS_BASE + SNACKS_EACH * this.gulls.length);
  }

  /** Puts out one more snack somewhere, and says if there was room. */
  private putOut(): boolean {
    const used = new Set(this.snacks.map((s) => s.spot));
    const bigs = this.snacks.filter((s) => isBig(s.kind)).length;
    const wantBig = bigs < BIG_BASE + Math.floor(this.gulls.length / BIG_PER);
    const free = SPOTS.flatMap((spot, i) => {
      if (used.has(i) || this.cross[spot.owner]! > 0) return [];
      const kinds = spot.kinds.filter((k) => isBig(k) === wantBig);
      const at = spotAt(spot, this.time);
      if (kinds.length === 0 || (this.phase === 'play' && this.gulls.some((g) => Math.hypot(g.x - at.x, g.z - at.z) < SNACK_CLEAR))) return [];
      return [{ i, kinds }];
    });
    const one = free[Math.floor(this.random() * free.length)];
    if (!one) return false;
    const kind = one.kinds[Math.floor(this.random() * one.kinds.length)]!;
    this.snacks.push({ id: ++this.ids, kind, spot: one.i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' });
    return true;
  }

  whereIs(snack: Snack): { x: number; y: number; z: number } {
    return snack.spot < 0 ? snack : spotAt(SPOTS[snack.spot]!, this.time);
  }

  /** A gull lets go of what it has. `up` throws it into the air first. */
  private letGo(g: Gull, up: number, news = true): void {
    const kind = g.held;
    if (kind === null) return;
    g.held = null;
    g.load = 0;
    if (news) this.tell({ what: 'drop', who: g.id, kind });
    this.snacks.push({
      id: ++this.ids, kind, spot: -1, x: g.x, y: Math.max(LYING, g.y - 0.6), z: g.z, vx: Math.sin(g.yaw) * g.speed * 0.6, vy: up + Math.min(0, g.vy * 0.4), vz: Math.cos(g.yaw) * g.speed * 0.6, age: 0, by: g.id,
    });
  }

  /** Dropped snacks fall, roll to a stop, and are gone after a while. */
  private fall(): void {
    for (const s of this.snacks) {
      if (s.spot >= 0) continue;
      s.age += DT;
      s.vy -= GRAVITY * DT;
      s.x = clamp(s.x + s.vx * DT, -HALF_X, HALF_X);
      s.z = clamp(s.z + s.vz * DT, BACK_Z, FRONT_Z);
      let floor = topAt(s.x, s.z, s.y + 0.5) + LYING;
      // It slides off the side of an umbrella.
      const u = UMBRELLAS.find((o) => Math.hypot(s.x - o.x, s.z - o.z) < CANOPY.radius && s.y > CANOPY.low);
      if (u) {
        const far = Math.hypot(s.x - u.x, s.z - u.z);
        const [nx, nz] = far > 0.01 ? [(s.x - u.x) / far, (s.z - u.z) / far] : [1, 0];
        floor = CANOPY.high + LYING - (far / CANOPY.radius) * (CANOPY.high - CANOPY.low);
        if (s.y <= floor) {
          s.vx = nx * 5;
          s.vz = nz * 5;
        }
      }
      s.y += s.vy * DT;
      if (s.y > floor) continue;
      s.y = floor;
      s.vy = 0;
      if (!u) {
        s.vx *= 0.7;
        s.vz *= 0.7;
      }
    }
    this.snacks = this.snacks.filter((s) => s.spot >= 0 || s.age < LOOSE_SECONDS);
  }

  /** The nearest gull with an empty beak takes it, if it's near enough. */
  private snatch(snack: Snack): void {
    if (snack.spot < 0 && snack.age < LOOSE_WAIT) return;
    const at = this.whereIs(snack);
    let best: Gull | null = null;
    let least = Infinity;
    for (const g of this.gulls) {
      if (g.held !== null || g.tumble > 0 || (snack.by === g.id && snack.age < DROPPER_WAIT)) continue;
      const far = Math.hypot(g.x - at.x, g.z - at.z);
      if (far > GRAB_REACH || Math.abs(g.y - at.y) > GRAB_HIGH || far >= least) continue;
      [best, least] = [g, far];
    }
    if (!best) return;
    this.snacks = this.snacks.filter((s) => s !== snack);
    best.held = snack.kind;
    best.load = SNACKS[snack.kind]!.weight;
    if (snack.spot < 0) {
      this.tell({ what: 'catch', who: best.id, kind: snack.kind });
      return;
    }
    const { owner } = SPOTS[snack.spot]!;
    this.cross[owner] = CROSS_SECONDS;
    this.tell({ what: 'steal', who: best.id, kind: snack.kind, num: owner });
  }

  private bringHome(g: Gull): void {
    if (g.held === null || g.tumble > 0) return;
    const nest = nestAt(g.nest);
    if (Math.hypot(g.x - nest.x, g.z - nest.z) > NEST_REACH || Math.abs(g.y - nest.y) > NEST_TALL) return;
    const points = SNACKS[g.held]!.points * (this.rush ? RUSH_TIMES : 1);
    g.round += points;
    g.haul.push(g.held);
    this.tell({ what: 'home', who: g.id, kind: g.held, num: points });
    g.held = null;
    g.load = 0;
  }

  // --- What browsers see ---

  /** Nothing's secret, so it's the same for everyone. */
  view(): State {
    return {
      phase: this.phase,
      at: this.madeAt,
      round: this.round,
      rounds: this.rounds,
      clock: r2(this.clock),
      time: r2(this.time),
      gulls: this.gulls.map((g): GullView => ({
        id: g.id, hat: g.hat, x: r2(g.x), y: r2(g.y), z: r2(g.z), yaw: r3(Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw))), speed: r2(g.speed), vy: r2(g.vy), tumble: r2(g.tumble), safe: r2(g.safe),
        sway: r2(g.sway % (Math.PI * 2)), held: g.held ?? -1, wings: g.tumble > 0 ? 0 : g.fly.flap ? 1 : g.fly.dive ? -1 : 0, nest: g.nest, haul: g.haul.join(''), round: g.round, total: this.total(g), seen: g.seen,
      })),
      snacks: this.snacks.map((s): SnackView => (s.spot >= 0 ? [s.id, s.kind, s.spot] : [s.id, s.kind, -1, r2(s.x), r2(s.y), r2(s.z), r2(LOOSE_SECONDS - s.age)])),
      news: this.news,
      results: this.results,
    };
  }
}
