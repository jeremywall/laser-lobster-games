import { newTally, pickAwards } from './awards.ts';
import type { Award, Tally } from './awards.ts';
import {
  BACK_Z, BEST_TABLE, CANOPY, flockNest, fromString, FRONT_Z, HALF_X, headOf, isHere, KITES, nestAt, nestFor, PEOPLE, perchAt, personAt, SHORE_Z, spotAt, SPOTS, stringOf, TABLES, UMBRELLAS,
} from './beach.ts';
import { launch, splatOf, stepFall } from './bombs.ts';
import type { Falling } from './bombs.ts';
import { HATS } from './hats.ts';
import { brush, clamp, newBody, PERCH, stepGull, STILL, takeOff, topAt } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import type { BombView, GullView, Happening, PatchView, Result, SnackView, State } from './shared.ts';
import { ICE_CREAM, isBig, SNACKS, SODA, WATERMELON } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import { Trouble } from './trouble.ts';
import {
  BIG_BASE, BIG_PER, BREAK_SECONDS, BUMP_BOUNCE, BUMP_FALL, BUMP_HIGH, BUMP_LOW, BUMP_REACH, BUSY_SNACKS, CROSS_SECONDS, CRUISE, DROPPER_WAIT, GRAB_HIGH, GRAB_REACH, GRAVITY,
  LAND_HIGH, LAND_REACH, LOOSE_SECONDS, LOOSE_WAIT, NEST_REACH, NEST_TALL, OVER_SECONDS, PATCH_HIGH, PATCH_REACH, PATCH_SECONDS, PICK_SECONDS, READY_SECONDS, ROB_AGAIN, ROB_LEFT, ROB_SECONDS,
  ROUND_SECONDS, RUSH_SECONDS, RUSH_TIMES, SAFE_SECONDS, SNACK_CLEAR, SNACK_EVERY, SNACKS_BASE, SNACKS_EACH, SNACKS_MOST, SPLAT_POINTS, STICKY_SECONDS,
  TANGLE_REACH, TANGLE_SECONDS, TICK_MS, TUMBLE_SECONDS, WAVE_CHANCE, WAVE_FROM, WAVE_MORE, WAVE_SOON,
} from './tuning.ts';
import { DRAIN, DRAIN_FROM, reaches, surfaceAt, WARN_SECONDS, WASH_Z, WAVE_SECONDS } from './wave.ts';

const DT = TICK_MS / 1000;
/** How long each thing that happened stays in the news, in ms. */
const NEWS_MS = 2000;
/** The highest a snack floats out of the sea or lies off the sand. */
const LYING = 0.35;
/** Bots leave anyone alone for this long after another gull's done something to them. */
const LEFT_ALONE = 9;
/** A watermelon throws you up this fast. */
const MELON_TOSS = 13;

/** How a game's set up, apart from who's playing. The last few are beta's test options. */
export interface Setup {
  /** Which flock each player's in. Without it, it's everyone for themselves. */
  flockOf?: ReadonlyMap<string, number>;
  /** The game's own bot is one of them. */
  guest?: boolean;
  /** The big wave comes early, every round. */
  waveSoon?: boolean;
  /** Everyone who fights back is always at it, and all the kites are up. */
  always?: boolean;
  /** The time of day in every round. */
  day?: number;
  /** Seconds in a round. */
  lasts?: number;
}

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
  /** What's in their nest, and the points each one got them, which go if it's stolen. */
  haul: { kind: SnackKind; points: number; by?: string }[];
  /** Which flock they're in, or -1. Flockmates have the same `nest` and the same `haul`. */
  flock: number;
  tally: Tally;
  /** Seconds they've sat in the nest they're robbing. */
  rob: number;
  /** Seconds until they can rob each nest again. */
  robWait: Map<number, number>;
  /** Seconds bots will still leave them alone for, after another gull did something to them. */
  peace: number;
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

export interface Bomb extends Falling {
  id: number;
  by: string;
  /** Everyone and everything it's hit, which it won't hit again. */
  hit: Set<string>;
}

export interface Patch { id: number; x: number; y: number; z: number; left: number }

/** A bomb touching a gull on its way down. */
const TOUCH = { wide: 1.5, high: 1.4 } as const;
/** What's on the best table is put out before anything else. */
const BEST_SPOTS = SPOTS.flatMap((s, i) => (!s.held && Math.hypot(s.x - TABLES[BEST_TABLE]!.x, s.z - TABLES[BEST_TABLE]!.z) < 2 ? [i] : []));

const r1 = (n: number) => Math.round(n * 10) / 10;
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
  bombs: Bomb[] = [];
  patches: Patch[] = [];
  news: Happening[] = [];
  readonly trouble: Trouble;
  results: Result[] | null = null;
  awards: Award[] | null = null;
  /** When the big wave's horn went, in the same seconds as `time`, or -1, and seconds until it goes. */
  wave = -1;
  waveIn = Infinity;
  readonly setup: Setup;
  private readonly players: number;
  private readonly random: () => number;
  private ids = 0;
  private told = 0;
  /** Seconds until the next new snack. */
  private next = 0;
  /** Seconds each person is still cross for, having been robbed or splatted, and each umbrella is a mess for. */
  private cross = PEOPLE.map(() => 0);
  private messy = UMBRELLAS.map(() => 0);

  constructor(ids: string[], rounds = 3, random: () => number = Math.random, setup: Setup = {}) {
    this.setup = setup;
    this.players = ids.length;
    this.rounds = rounds;
    this.random = random;
    this.trouble = new Trouble(this, random);
    const first = Math.floor(random() * HATS.length);
    this.gulls = ids.map((id, number) => ({
      ...newBody({ x: 0, y: 0, z: 0, yaw: 0 }), id, number, hat: (first + number) % HATS.length, nest: 0, fly: STILL, seen: 0, held: null, safe: 0, haul: [], rob: 0, robWait: new Map<number, number>(), peace: 0, round: 0, past: [],
      flock: setup.flockOf?.get(id) ?? -1, tally: newTally(),
    }));
    this.lineUp();
  }

  /** Everyone back on their nest, and a fresh beach. */
  private lineUp(): void {
    this.results = null;
    for (const g of this.gulls) {
      const flock = g.flock < 0 ? [g] : this.gulls.filter((o) => o.flock === g.flock);
      g.nest = g.flock < 0 ? nestFor(g.number, this.players, this.round) : flockNest(g.flock, this.round);
      const { x, y, z } = perchAt(g.nest, flock.indexOf(g), flock.length);
      Object.assign(g, newBody({ x, y: y + 0.9, z, yaw: Math.PI }));
      // The first of a flock starts the haul, and the rest share it.
      Object.assign(g, { held: null, safe: 0, haul: flock[0] === g ? [] : flock[0]!.haul, rob: 0, peace: 0, round: 0 });
      g.robWait.clear();
    }
    this.snacks = [];
    this.bombs = [];
    this.patches = [];
    this.trouble.reset();
    this.cross.fill(0);
    this.messy.fill(0);
    this.next = SNACK_EVERY;
    this.wave = -1;
    while (this.snacks.length < this.wanted && this.putOut()) { /* One more. */ }
    this.waveIn = this.setup.waveSoon ? WAVE_SOON : this.random() < WAVE_CHANCE ? WAVE_FROM + this.random() * WAVE_MORE : Infinity;
  }

  /** Seconds in a round. */
  get lasts(): number {
    return this.setup.lasts ?? ROUND_SECONDS;
  }
  /** The time of day: 0 in the first round, which is the morning, to 1 in the last, at sunset. */
  get day(): number {
    return this.setup.day ?? this.round / Math.max(1, this.rounds - 1);
  }
  /** How busy the beach is, which goes with the round, whatever the time of day is set to. */
  get crowd(): number {
    return this.setup.always ? 1 : this.round / Math.max(1, this.rounds - 1);
  }
  /** Seconds since the big wave's horn, or -1. */
  get sea(): number {
    return this.wave < 0 ? -1 : this.time - this.wave;
  }
  /** Where somebody is right now. */
  person(i: number) {
    return personAt(PEOPLE[i]!, this.time, this.wave);
  }
  here(i: number): boolean {
    return isHere(PEOPLE[i]!, this.crowd);
  }

  /** On the same side, or the same gull. */
  mates(a: Gull, b: Gull): boolean {
    return a === b || (a.flock >= 0 && a.flock === b.flock);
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

  /** Bombs away. It goes off wherever it lands, so nobody gets it back. */
  drop(id: string): void {
    const g = this.gull(id);
    if (this.phase !== 'play' || !g || g.held === null || g.tumble > 0 || g.tangle > 0) return;
    this.tell({ what: 'drop', who: g.id, kind: g.held });
    this.bombs.push({ ...launch(g, g.held), id: ++this.ids, by: g.id, hit: new Set() });
    g.held = null;
    g.load = 0;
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
    // There's nothing left to rob, or nobody left robbing.
    for (const o of this.gulls) if (o.sit === g.nest) takeOff(o);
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

  /** What counts for winning: a gull's own points, or its whole flock's. */
  private standing(g: Gull): number {
    return this.gulls.reduce((sum, o) => sum + (this.mates(g, o) ? this.total(o) : 0), 0);
  }

  /** Whoever has the most points of those still here, or everyone in the flock that has. More than one is a tie, and with no points at all nobody won. */
  winnerIds(): string[] {
    const most = Math.max(0, ...this.gulls.map((g) => this.standing(g)));
    return most === 0 ? [] : this.gulls.filter((g) => this.standing(g) === most).map((g) => g.id);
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
      this.begin('play', this.lasts);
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
    else {
      this.begin('over', OVER_SECONDS);
      this.awards = pickAwards(this.gulls);
    }
  }

  private play(): void {
    this.roll();
    const { sea } = this;
    this.cross = this.cross.map((left) => Math.max(0, left - DT));
    this.messy = this.messy.map((left) => Math.max(0, left - DT));
    for (const g of this.gulls) {
      g.safe = Math.max(0, g.safe - DT);
      g.peace = Math.max(0, g.peace - DT);
      for (const [id, left] of g.robWait) if (left <= DT) g.robWait.delete(id); else g.robWait.set(id, left - DT);
      const sat = g.sit;
      g.load = g.held === null ? 0 : SNACKS[g.held]!.weight;
      stepGull(g, g.fly, DT, sea);
      // Flapped off before they'd got anything.
      if (sat >= 0 && g.sit < 0) this.endRob(g, sat, ROB_LEFT);
    }
    this.bumps();
    this.strings();
    this.trouble.tick();
    for (const bomb of this.bombs) this.stepBomb(bomb);
    this.bombs = this.bombs.filter((b) => !b.hit.has('done'));
    this.stick();
    this.fall();
    // Whoever's nearest gets it, so it doesn't matter who joined first.
    for (const snack of [...this.snacks]) this.snatch(snack);
    for (const g of this.gulls) this.bringHome(g);
    for (const g of this.gulls) this.rob(g);
    this.next -= DT;
    if (this.next <= 0) {
      this.next = SNACK_EVERY;
      // Nobody gets their lunch out with a wave on the way.
      if (this.snacks.length < this.wanted && !(sea >= 0 && sea < WAVE_SECONDS)) this.putOut();
    }
  }

  // --- The big wave ---

  /** Sounds the horn when it's time, and says when it gets to the beach. */
  private roll(): void {
    this.waveIn -= DT;
    if (this.wave < 0) {
      if (this.waveIn > 0) return;
      this.waveIn = Infinity;
      this.wave = this.time;
      this.tell({ what: 'horn', who: '', kind: -1 });
      return;
    }
    const lands = reaches(SHORE_Z);
    if (this.sea >= lands && this.sea - DT < lands) this.tell({ what: 'wave', who: '', kind: -1 });
    // It washes the ice cream away.
    this.patches = this.patches.filter((p) => p.y > 0 || p.z <= WASH_Z || this.sea < reaches(p.z) || this.sea > WAVE_SECONDS);
  }

  // --- Kites ---

  private strings(): void {
    if (this.trouble.off || this.trouble.noStrings) return;
    for (const kite of KITES) {
      if (!this.here(kite.who)) continue;
      const line = stringOf(kite, this.time, this.wave);
      for (const g of this.gulls) {
        if (g.tumble > 0 || g.tangle > 0 || g.safe > 0 || g.sit >= 0 || fromString(line, g) > TANGLE_REACH) continue;
        g.tangle = TANGLE_SECONDS;
        g.safe = TANGLE_SECONDS + SAFE_SECONDS;
        g.tally.tangled++;
        this.tell({ what: 'tangle', who: '', whom: g.id, kind: -1 });
      }
    }
  }

  tell(h: Omit<Happening, 'n' | 'at'>): void {
    this.news.push({ n: ++this.told, at: this.madeAt, ...h });
  }

  // --- Bumping ---

  private bumps(): void {
    for (const a of this.gulls) {
      for (const b of this.gulls) {
        if (this.mates(a, b) || a.sit >= 0 || a.tumble > 0 || a.tangle > 0 || b.tumble > 0 || b.safe > 0) continue;
        const above = a.y - b.y;
        if (above < BUMP_LOW || above > BUMP_HIGH || a.vy > -BUMP_FALL || a.vy > b.vy - BUMP_FALL / 2 || Math.hypot(a.x - b.x, a.z - b.z) > BUMP_REACH) continue;
        a.vy = BUMP_BOUNCE;
        a.tally.bonked++;
        b.tally.ouch++;
        this.tell({ what: 'bump', who: a.id, whom: b.id, kind: this.tumble(b, true) });
      }
    }
    this.gulls.forEach((a, i) => { for (const b of this.gulls.slice(i + 1)) brush(a, b); });
  }

  /** Knocks someone head over heels, so they lose what they've got. Says what that was, or -1. `gull` is whether another gull did it. */
  tumble(g: Gull, gull = false): SnackKind | -1 {
    const lost = g.held ?? -1;
    this.stopRobbing(g);
    g.tumble = TUMBLE_SECONDS;
    g.safe = TUMBLE_SECONDS + SAFE_SECONDS;
    g.spin = 0;
    g.tangle = 0;
    if (gull) g.peace = LEFT_ALONE;
    if (g.held !== null) this.letGo(g, 5);
    return lost;
  }

  /** The dog makes someone let go, and that's all. */
  fright(g: Gull): void {
    this.tell({ what: 'bite', who: '', whom: g.id, kind: g.held ?? -1 });
    g.tally.bitten++;
    g.safe = SAFE_SECONDS;
    g.vy = Math.max(g.vy, BUMP_BOUNCE);
    if (g.held !== null) this.letGo(g, 4);
  }

  isCross(person: number): boolean {
    return this.cross[person]! > 0;
  }

  // --- Snack bombs ---

  private stepBomb(b: Bomb): void {
    const touch = stepFall(b, DT);
    const { through, people } = splatOf(b.kind);
    // Straight onto a gull, or somebody's head.
    const gull = this.gulls.some((g) => this.canHit(b, g) && Math.hypot(g.x - b.x, g.z - b.z) < TOUCH.wide && Math.abs(g.y - b.y) < TOUCH.high);
    const person = PEOPLE.some((p, i) => {
      if (this.isCross(i) || !this.here(i) || b.hit.has(`p${i}`)) return false;
      const at = this.person(i);
      return Math.hypot(at.x - b.x, at.z - b.z) < (through ? people : 0.8) && b.y < at.y + headOf(p, at.afloat > 0.5) + 0.3;
    });
    if (touch || gull || person) this.splat(b, touch?.umbrella ?? -1, touch?.done === true || !through);
  }

  private canHit(b: Bomb, g: Gull): boolean {
    const by = this.gull(b.by);
    return g.id !== b.by && !(by && this.mates(by, g)) && g.tumble <= 0 && g.safe <= 0 && !b.hit.has(g.id);
  }

  /** A mess, right here. */
  private splat(b: Bomb, umbrella: number, done: boolean): void {
    const how = splatOf(b.kind);
    const near = (at: { x: number; z: number }, reach: number) => Math.hypot(at.x - b.x, at.z - b.z) < reach;
    const splatted = PEOPLE.flatMap((p, i) => {
      if (this.isCross(i) || !this.here(i) || b.hit.has(`p${i}`)) return [];
      const at = this.person(i);
      return b.y < at.y + headOf(p, at.afloat > 0.5) + 1 && near(at, how.people) ? [i] : [];
    });
    const brolly = umbrella >= 0 && !b.hit.has(`u${umbrella}`) ? umbrella : -1;
    const points = (splatted.length + (brolly >= 0 && this.messy[brolly]! <= 0 ? 1 : 0)) * SPLAT_POINTS;
    for (const i of splatted) {
      b.hit.add(`p${i}`);
      this.cross[i] = CROSS_SECONDS;
      this.spill(i);
    }
    if (brolly >= 0) {
      b.hit.add(`u${brolly}`);
      this.messy[brolly] = CROSS_SECONDS;
    }
    const by = this.gull(b.by);
    if (by) {
      by.round += points;
      by.tally.splat = Math.max(by.tally.splat, points);
    }
    // A pizza's still over the same umbrella for a few ticks.
    if (done || splatted.length > 0 || brolly >= 0 || umbrella < 0) this.tell({ what: 'splat', who: b.by, kind: b.kind, num: points, at3: [r1(b.x), r1(b.y), r1(b.z)], people: splatted, umbrella: brolly });
    for (const g of this.gulls) {
      if (!this.canHit(b, g) || !near(g, how.gulls) || Math.abs(g.y - b.y) > how.high) continue;
      b.hit.add(g.id);
      if (by) by.tally.bonked++;
      g.tally.ouch++;
      this.tell({ what: 'bonk', who: b.by, whom: g.id, bomb: b.kind, kind: this.tumble(g, true) });
      if (b.kind === SODA) g.spin = 1;
      if (b.kind === ICE_CREAM) g.sticky = STICKY_SECONDS;
      // Bonk! Up they go.
      if (b.kind === WATERMELON) g.vy = MELON_TOSS;
    }
    if (!done) return;
    b.hit.add('done');
    const y = topAt(b.x, b.z, b.y + 0.5);
    if (b.kind === ICE_CREAM && umbrella < 0 && (b.z < SHORE_Z || y > 0) && b.y - y < 1) this.patches.push({ id: b.id, x: b.x, y, z: b.z, left: PATCH_SECONDS });
  }

  /** Somebody drops their own lunch, for anyone to take. */
  private spill(person: number): void {
    for (const s of this.snacks) {
      if (s.spot < 0 || SPOTS[s.spot]!.owner !== person) continue;
      const way = this.random() * Math.PI * 2;
      Object.assign(s, { ...spotAt(SPOTS[s.spot]!, this.time, this.wave), spot: -1, vx: Math.sin(way) * 4, vy: 6, vz: Math.cos(way) * 4, age: 0, by: '' });
    }
  }

  /** Whoever flies low over an ice cream is stuck to it a bit. */
  private stick(): void {
    this.patches = this.patches.filter((p) => (p.left -= DT) > 0);
    for (const p of this.patches) for (const g of this.gulls) if (g.y - p.y < PATCH_HIGH && Math.hypot(g.x - p.x, g.z - p.z) < PATCH_REACH) g.sticky = STICKY_SECONDS;
  }

  // --- Robbing nests ---

  private rob(g: Gull): void {
    if (g.sit < 0) {
      // Not on the way up, so whoever bounces off a robber doesn't take their place.
      if (g.held !== null || g.tumble > 0 || g.tangle > 0 || g.fly.flap || g.vy > 1) return;
      const owner = this.gulls.find((o) => {
        if (this.mates(o, g) || o.haul.length === 0 || g.robWait.has(o.nest) || this.gulls.some((x) => x.sit === o.nest)) return false;
        const nest = nestAt(o.nest);
        return Math.hypot(g.x - nest.x, g.z - nest.z) < LAND_REACH && Math.abs(g.y - nest.y - PERCH) < LAND_HIGH;
      });
      if (!owner) return;
      // Fair game while they're at it, even if they've only just been hit.
      Object.assign(g, { sit: owner.nest, rob: 0, speed: 0, vy: 0, safe: 0 });
      this.tell({ what: 'rob', who: g.id, ...this.owners(owner), kind: -1 });
      return;
    }
    const owner = this.gulls.find((o) => o.nest === g.sit);
    g.rob += DT;
    if (!owner || owner.haul.length === 0) takeOff(g);
    if (!owner || g.sit < 0 || g.rob < ROB_SECONDS - 1e-6) return;
    const best = owner.haul.reduce((a, b) => (b.points > a.points || (b.points === a.points && SNACKS[b.kind]!.points > SNACKS[a.kind]!.points) ? b : a));
    owner.haul.splice(owner.haul.indexOf(best), 1);
    // Whoever brought it home loses the points, and in a flock that's everybody's.
    (this.gull(best.by ?? '') ?? owner).round -= best.points;
    owner.peace = LEFT_ALONE;
    g.tally.robbed++;
    g.held = best.kind;
    g.load = SNACKS[best.kind]!.weight;
    this.tell({ what: 'robbed', who: g.id, ...this.owners(owner), kind: best.kind, num: best.points });
    takeOff(g);
    g.robWait.set(owner.nest, ROB_AGAIN);
  }

  /** Hit while they were at it, so they've got nothing, and can't come straight back. */
  stopRobbing(g: Gull): void {
    if (g.sit < 0) return;
    const slot = g.sit;
    takeOff(g);
    this.endRob(g, slot, ROB_AGAIN);
  }

  private endRob(g: Gull, slot: number, wait: number): void {
    const owner = this.gulls.find((o) => o.nest === slot);
    if (!owner) return;
    g.robWait.set(slot, wait);
    this.tell({ what: 'saved', who: g.id, ...this.owners(owner), kind: -1 });
  }

  /** Whose nest it is, for the news. */
  private owners(g: Gull): Pick<Happening, 'whom' | 'flock' | 'mates'> {
    return g.flock < 0 ? { whom: g.id } : { whom: g.id, flock: g.flock, mates: this.gulls.filter((o) => o.flock === g.flock).map((o) => o.id) };
  }

  // --- Snacks ---

  /** How many there should be about. */
  private get wanted(): number {
    return Math.min(SNACKS_MOST, SNACKS_BASE + SNACKS_EACH * this.gulls.length) + Math.round(BUSY_SNACKS * this.crowd);
  }

  /** Puts out one more snack somewhere, and says if there was room. */
  private putOut(): boolean {
    const used = new Set(this.snacks.map((s) => s.spot));
    const bigs = this.snacks.filter((s) => isBig(s.kind)).length;
    const wantBig = bigs < BIG_BASE + Math.floor(this.gulls.length / BIG_PER);
    const free = SPOTS.flatMap((spot, i) => {
      if (used.has(i) || this.cross[spot.owner]! > 0 || !this.here(spot.owner)) return [];
      const kinds = spot.kinds.filter((k) => isBig(k) === wantBig);
      const at = spotAt(spot, this.time, this.wave);
      if (kinds.length === 0 || (this.phase === 'play' && this.gulls.some((g) => Math.hypot(g.x - at.x, g.z - at.z) < SNACK_CLEAR))) return [];
      return [{ i, kinds }];
    });
    // Granny's picnic is always the best there is.
    const best = wantBig ? free.filter((f) => BEST_SPOTS.includes(f.i)) : [];
    const list = best.length > 0 ? best : free;
    const one = list[Math.floor(this.random() * list.length)];
    if (!one) return false;
    const kind = one.kinds[Math.floor(this.random() * one.kinds.length)]!;
    this.snacks.push({ id: ++this.ids, kind, spot: one.i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' });
    return true;
  }

  whereIs(snack: Snack): { x: number; y: number; z: number } {
    return snack.spot < 0 ? snack : spotAt(SPOTS[snack.spot]!, this.time, this.wave);
  }

  /** What a gull has is knocked out of its beak, for anyone to take. `up` throws it into the air first. */
  private letGo(g: Gull, up: number): void {
    const kind = g.held;
    if (kind === null) return;
    g.held = null;
    g.load = 0;
    this.snacks.push({
      id: ++this.ids, kind, spot: -1, x: g.x, y: Math.max(LYING, g.y - 0.6), z: g.z, vx: Math.sin(g.yaw) * g.speed * 0.6, vy: up + Math.min(0, g.vy * 0.4), vz: Math.cos(g.yaw) * g.speed * 0.6, age: 0, by: g.id,
    });
  }

  /** Loose snacks fall, roll to a stop, and are gone after a while. The big wave carries them out to sea. */
  private fall(): void {
    const { sea } = this;
    for (const s of this.snacks) {
      if (s.spot >= 0) continue;
      s.age += DT;
      s.vy -= GRAVITY * DT;
      s.x = clamp(s.x + s.vx * DT, -HALF_X, HALF_X);
      s.z = clamp(s.z + s.vz * DT, BACK_Z, FRONT_Z);
      const water = surfaceAt(s.z, sea);
      let floor = Math.max(topAt(s.x, s.z, s.y + 0.5), water) + LYING;
      if (sea > WARN_SECONDS && sea < WAVE_SECONDS && s.z > WASH_Z && sea > reaches(s.z) && s.y < water + 1) {
        s.age = Math.min(s.age, 1);
        // Spread out a bit, so they don't all stop in a line.
        if (sea > DRAIN_FROM && sea < DRAIN_FROM + DRAIN && s.z < 20 + (s.id % 5) * 3) s.vz = 13;
      }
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
      if (g.held !== null || g.sit >= 0 || g.tumble > 0 || g.tangle > 0 || (snack.by === g.id && snack.age < DROPPER_WAIT)) continue;
      const far = Math.hypot(g.x - at.x, g.z - at.z);
      if (far > GRAB_REACH || Math.abs(g.y - at.y) > GRAB_HIGH || far >= least) continue;
      [best, least] = [g, far];
    }
    if (!best) return;
    this.snacks = this.snacks.filter((s) => s !== snack);
    best.held = snack.kind;
    best.load = SNACKS[snack.kind]!.weight;
    if (at.z > SHORE_Z) best.tally.fished++;
    if (snack.spot < 0) {
      this.tell({ what: 'catch', who: best.id, kind: snack.kind });
      return;
    }
    const { owner } = SPOTS[snack.spot]!;
    best.tally.stolen++;
    this.cross[owner] = CROSS_SECONDS;
    this.tell({ what: 'steal', who: best.id, kind: snack.kind, num: owner });
  }

  private bringHome(g: Gull): void {
    if (g.held === null || g.tumble > 0 || g.tangle > 0) return;
    const nest = nestAt(g.nest);
    if (Math.hypot(g.x - nest.x, g.z - nest.z) > NEST_REACH || Math.abs(g.y - nest.y) > NEST_TALL) return;
    const points = SNACKS[g.held]!.points * (this.rush ? RUSH_TIMES : 1);
    g.round += points;
    g.haul.push({ kind: g.held, points, by: g.id });
    if (isBig(g.held)) g.tally.big++;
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
      wave: r2(this.wave),
      day: r2(this.day),
      crowd: r2(this.crowd),
      lasts: this.lasts,
      guest: this.setup.guest === true,
      gulls: this.gulls.map((g): GullView => ({
        id: g.id, hat: g.hat, x: r2(g.x), y: r2(g.y), z: r2(g.z), yaw: r3(Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw))), speed: r2(g.speed), vy: r2(g.vy), tumble: r2(g.tumble), safe: r2(g.safe),
        sway: r2(g.sway % (Math.PI * 2)), soak: r2(g.soak), sticky: r2(g.sticky), tangle: r2(g.tangle), spin: g.spin, sit: g.sit, rob: g.sit >= 0 ? r2(g.rob) : 0,
        held: g.held ?? -1, wings: g.tumble > 0 || g.tangle > 0 ? 0 : g.fly.flap ? 1 : g.fly.dive ? -1 : 0, nest: g.nest, flock: g.flock, haul: g.haul.map((h) => h.kind).join(''), round: g.round, total: this.total(g), seen: g.seen,
      })),
      snacks: this.snacks.map((s): SnackView => (s.spot >= 0 ? [s.id, s.kind, s.spot] : [s.id, s.kind, -1, r2(s.x), r2(s.y), r2(s.z), r2(LOOSE_SECONDS - s.age)])),
      bombs: this.bombs.map((b): BombView => [b.id, b.kind, r2(b.x), r2(b.y), r2(b.z)]),
      patches: this.patches.map((p): PatchView => [p.id, r1(p.x), r1(p.y), r1(p.z), r1(p.left)]),
      trouble: this.trouble.view(),
      news: this.news,
      results: this.results,
      awards: this.awards,
    };
  }
}
