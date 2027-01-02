import { PADS, SPAWNS } from './arena.ts';
import { clamp, collide, IDLE, layFlat, newBody, stepCar, throwCar, tipOf, tumble } from './physics.ts';
import type { Body, Crash, Drive } from './physics.ts';
import { HELD, KINDS } from './shared.ts';
import type { Boom, BoltView, CarView, DropView, How, State, Title, Wreck } from './shared.ts';
import { giveTitles, newTally } from './titles.ts';
import type { Tally } from './titles.ts';
import {
  BACK_SECONDS, CREDIT_SECONDS, CREDIT_SHARE, DONE_SECONDS, DOUBLE_SECONDS, FLIP_HIT, GENTLE, HEALTH, PAD_REACH, PAD_REFILL,
  PLAY_SECONDS, RAM_DAMAGE, RAM_GAP, RAM_MAX, RAMMER_SHARE, READY_SECONDS, SAFE_SECONDS, STEP_S, TICK_MS, TURBO_FROM, TURBO_MAX, TURBO_RAM,
} from './tuning.ts';
import {
  BLAST, boltHits, BOOSTS, carAhead, drop, gapTo, isWeapon, LASER, MAGNET, MINE, MISSILE, newBolt, newMissile, PAD_ITEMS, REPAIR, SLICK, stepBolt, stepMissile,
  TURBO_ENOUGH, WEAPON_IDS, WEAPONS,
} from './weapons.ts';
import type { Bolt, Dropped, Missile, PadItem, WeaponId } from './weapons.ts';

const DT = TICK_MS / 1000;
/** Driving steps in one tick. */
const STEPS = Math.ceil(DT / STEP_S - 1e-9);
/** In the air at least this long, this far out, is a flight over the rim. */
const RIM_FLIGHT = 0.5;
const RIM_FROM = 172;
const WRECKS_KEPT = 5;
const BOOMS_KEPT = 8;
/** Everything a wreck takes away. */
const NO_TRICKS = { weapon: null, uses: 0, charge: 0, pulls: null, pullX: 0, pullZ: 0, slip: 0, slipRest: 0, pulledBy: null } as const;

export interface Car extends Body {
  id: string;
  /** Which of the six cars it is. */
  kind: number;
  /** What it's been up to, for the titles at the end. */
  tally: Tally;
  drive: Drive;
  firing: boolean;
  /** Pressed since the last tick, so a quick tap still counts. */
  tapped: boolean;
  seen: number;
  health: number;
  wrecked: number;
  safe: number;
  weapon: WeaponId | null;
  uses: number;
  /** Seconds until the weapon can be used again. */
  wait: number;
  score: number;
  crashes: number;
  hit: number;
  shot: number;
  landed: number;
  /** Who its magnet is pulling, and for how much longer. */
  pulls: string | null;
  pullLeft: number;
  /** Whose magnet pulled it last, and how many seconds ago. */
  pulledBy: string | null;
  pulledAgo: number;
  /** Seconds until its boombox goes off, or 0. */
  charge: number;
  /** Seconds until it can slip again. */
  slipRest: number;
  /** Who else hurt it last, with what, and how many seconds ago. */
  hurtBy: string | null;
  hurtHow: How;
  hurtAgo: number;
}

/** A boombox's ring of sound, spreading out. */
interface Ring { by: string; x: number; y: number; z: number; r: number; done: Set<string> }

type Random = () => number;

/** How much each car is hurt when `a` and `b` crash, before anyone's shield. */
export function ramDamage(crash: Crash, aTurbo: boolean, bTurbo: boolean): { a: number; b: number } {
  const over = crash.closing - GENTLE;
  if (over <= 0) return { a: 0, b: 0 };
  /** What a car takes when the other did `share` of the driving. */
  const taken = (share: number, turbo: boolean) =>
    Math.min(RAM_MAX, over * RAM_DAMAGE * (RAMMER_SHARE + (1 - RAMMER_SHARE) * share) * (turbo && share > 0 ? TURBO_RAM : 1));
  return { a: taken(1 - crash.share, bTurbo), b: taken(crash.share, aTurbo) };
}

/** A random car each. Nobody has the same one as somebody else until all six are out. */
export function dealCars(count: number, seed: number): number[] {
  let s = (seed % 2147483646) + 1;
  const dice = () => (s = (s * 16807) % 2147483647) / 2147483647;
  dice();
  const dealt: number[] = [];
  while (dealt.length < count) {
    const deck = Array.from({ length: KINDS }, (_, i) => i);
    while (deck.length > 0) dealt.push(...deck.splice(Math.floor(dice() * deck.length), 1));
  }
  return dealt.slice(0, count);
}

export class Match {
  phase: State['phase'] = 'ready';
  /** Seconds left in this phase. */
  clock = READY_SECONDS;
  /** When the current tick was due, in ms since the round began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  /** The seed for the music. */
  readonly tune: number;
  cars: Car[];
  pads: { holds: PadItem | null; wait: number }[] = PADS.map(() => ({ holds: null, wait: 0 }));
  bolts: Bolt[] = [];
  missiles: Missile[] = [];
  mines: Dropped[] = [];
  puddles: Dropped[] = [];
  wrecks: Wreck[] = [];
  booms: Boom[] = [];
  private rings: Ring[] = [];
  /** The last number given to a shot, or something dropped. */
  private made = 0;
  private boomCount = 0;
  private wreckCount = 0;
  /** Seconds until each pair of cars can hurt each other again. */
  private gaps = new Map<string, number>();
  private titles: Title[] = [];
  private random: Random;

  constructor(ids: string[], random: Random = Math.random, tune = Math.floor(Math.random() * 2 ** 31)) {
    this.random = random;
    this.tune = tune;
    for (const pad of this.pads) pad.holds = this.draw();
    const kinds = dealCars(ids.length, tune);
    this.cars = ids.map((id, i) => {
      // Spread evenly round the arena, however many there are.
      const spot = SPAWNS[Math.floor((i * SPAWNS.length) / Math.max(1, ids.length)) % SPAWNS.length]!;
      return {
        ...newBody(spot.x, spot.z, spot.yaw, TURBO_FROM),
        id, kind: kinds[i]!, tally: newTally(), drive: IDLE, firing: false, tapped: false, seen: 0, health: HEALTH, wrecked: 0, safe: 0, ...NO_TRICKS, wait: 0,
        score: 0, crashes: 0, hit: 0, shot: 0, landed: 0, hurtBy: null, hurtHow: 'ram', hurtAgo: 0, pullLeft: 0, pulledAgo: 0,
      };
    });
  }

  car(id: string): Car | undefined {
    return this.cars.find((c) => c.id === id);
  }

  /** What a player is holding down. `held` is `HELD` buttons added together. */
  drive(id: string, steer: number, gas: number, held: number, n: number): void {
    const c = this.car(id);
    if (!c) return;
    c.drive = { steer: clamp(steer, -1, 1), gas: clamp(gas, -1, 1), turbo: (held & HELD.turbo) !== 0, drift: (held & HELD.drift) !== 0 };
    c.firing = (held & HELD.fire) !== 0;
    if (c.firing) c.tapped = true;
    c.seen = n;
  }

  leave(id: string): void {
    this.cars = this.cars.filter((c) => c.id !== id);
    const theirs = (b: { by: string }) => b.by !== id;
    this.bolts = this.bolts.filter(theirs);
    this.missiles = this.missiles.filter(theirs);
    this.mines = this.mines.filter(theirs);
    this.puddles = this.puddles.filter(theirs);
    this.rings = this.rings.filter(theirs);
    this.titles = this.titles.filter((t) => t.id !== id);
  }

  /** Everyone with the most points. */
  leaders(): string[] {
    const most = Math.max(...this.cars.map((c) => c.score));
    return this.cars.filter((c) => c.score === most).map((c) => c.id);
  }

  get double(): boolean {
    return this.phase === 'play' && this.clock <= DOUBLE_SECONDS;
  }

  tick(): void {
    if (this.finished) return;
    // A hair of slack, so the phases last exactly as long as they say.
    this.clock = Math.max(0, this.clock - DT);
    const over = this.clock < 1e-6;
    if (this.phase === 'ready') {
      for (const c of this.cars) c.tapped = false;
      if (over) this.begin('play', PLAY_SECONDS);
      return;
    }
    if (this.phase === 'done') {
      // Cars roll to a stop behind the winner's banner.
      for (let i = 0; i < STEPS; i++) for (const c of this.cars) if (c.wrecked === 0) stepCar(c, IDLE, DT / STEPS);
      if (over) this.finished = true;
      return;
    }

    for (const c of this.cars) this.upkeep(c);
    this.pull();
    for (const [pair, left] of this.gaps) {
      if (left <= DT) this.gaps.delete(pair);
      else this.gaps.set(pair, left - DT);
    }
    for (let i = 0; i < STEPS; i++) {
      const dt = DT / STEPS;
      for (const c of this.cars) if (c.wrecked === 0) stepCar(c, c.drive, dt);
      this.crash();
      this.flyBolts(dt);
      this.flyMissiles(dt);
      this.spreadRings(dt);
      this.checkGround(dt);
    }
    for (const c of this.cars) this.keepTally(c);
    this.pickUp();
    for (const c of this.cars) this.useWeapon(c);
    if (over) {
      this.begin('done', DONE_SECONDS);
      this.bolts = [];
      this.missiles = [];
      this.rings = [];
      this.titles = giveTitles(this.cars);
      for (const c of this.cars) Object.assign(c, { pulls: null, pullX: 0, pullZ: 0, charge: 0 });
    }
  }

  private begin(phase: State['phase'], seconds: number): void {
    this.phase = phase;
    this.clock = seconds;
  }

  /** Adds the last tick to what a car's been up to. */
  private keepTally(c: Car): void {
    if (c.wrecked > 0) return;
    const t = c.tally;
    if (c.air > 0) t.air += DT;
    if (c.air >= RIM_FLIGHT && c.air < RIM_FLIGHT + DT && Math.hypot(c.x, c.z) > RIM_FROM) t.rim++;
    if (c.drifting) t.drift += DT;
    if (c.roof > 0) t.roof += DT;
    if (c.boosting) t.turbo += DT;
    t.far += Math.hypot(c.vx, c.vy, c.vz) * DT;
  }

  /** Counts a car's timers down, and brings it back once it's been wrecked long enough. */
  private upkeep(c: Car): void {
    c.safe = Math.max(0, c.safe - DT);
    c.wait = Math.max(0, c.wait - DT);
    c.hurtAgo += DT;
    c.pulledAgo += DT;
    c.slipRest = Math.max(0, c.slipRest - DT);
    if (c.charge > 0) {
      c.charge = Math.max(0, c.charge - DT);
      if (c.charge < 1e-6) {
        c.charge = 0;
        this.rings.push({ by: c.id, x: c.x, y: c.y, z: c.z, r: 0, done: new Set([c.id]) });
        this.boom('blast', c.id, c);
      }
    }
    if (c.wrecked === 0) return;
    c.wrecked = Math.max(0, c.wrecked - DT);
    if (c.wrecked > 1e-6) return;
    Object.assign(c, this.placeToReturn(c), { wrecked: 0, health: HEALTH, safe: SAFE_SECONDS, hurtBy: null, tapped: false });
  }

  /** The start spot furthest from any other car. */
  private placeToReturn(c: Car): Body {
    let best = SPAWNS[0]!;
    let far = -1;
    for (const s of SPAWNS) {
      const near = Math.min(Infinity, ...this.cars.filter((o) => o !== c && o.wrecked === 0).map((o) => Math.hypot(o.x - s.x, o.z - s.z)));
      if (near <= far) continue;
      best = s;
      far = near;
    }
    return newBody(best.x, best.z, best.yaw, Math.max(c.turbo, TURBO_FROM));
  }

  // --- Getting hurt ---

  /** Takes health off a car. `by` gets the credit if it's wrecked; null means it did it to itself. */
  hurt(c: Car, amount: number, by: Car | null, how: How = 'ram'): void {
    if (c.wrecked > 0 || c.safe > 0 || amount <= 0 || this.phase !== 'play') return;
    if (by && by !== c) {
      c.hurtBy = by.id;
      c.hurtHow = how;
      c.hurtAgo = 0;
    }
    c.health -= amount;
    if (c.health <= 0) this.wreck(c, how);
  }

  /** A weapon hurts somebody, and both of them see that it did. */
  private zap(c: Car, amount: number, by: Car | null, how: How): void {
    if (c.safe > 0 || c.wrecked > 0) return;
    c.shot++;
    c.tally.taken++;
    if (by && by !== c) {
      by.landed++;
      by.tally.hits++;
    }
    this.hurt(c, amount, by, how);
  }

  private wreck(c: Car, how: How): void {
    const by = c.hurtAgo <= CREDIT_SECONDS && c.hurtBy !== null ? this.car(c.hurtBy) : undefined;
    const worth = this.double ? 2 : 1;
    c.tally.wrecked++;
    if (by) by.score += worth;
    else {
      c.score = Math.max(0, c.score - 1);
      c.tally.own++;
    }
    this.wrecks.push({ n: ++this.wreckCount, who: c.id, by: by?.id ?? null, worth, how: by ? c.hurtHow : how });
    if (this.wrecks.length > WRECKS_KEPT) this.wrecks.shift();
    Object.assign(c, { ...NO_TRICKS, health: 0, wrecked: BACK_SECONDS, hurtBy: null, boosting: false, drifting: false });
  }

  /** Cars bounce off each other, and hurt each other if they closed in fast enough. */
  private crash(): void {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i]!;
        const b = this.cars[j]!;
        if (a.wrecked > 0 || b.wrecked > 0) continue;
        const crash = collide(a, b);
        if (!crash) continue;
        // Somebody being pulled isn't the one driving in: it's all the magnet's doing.
        const aPulls = a.pulls === b.id;
        const bPulls = b.pulls === a.id;
        if (aPulls !== bPulls) crash.share = aPulls ? 1 : 0;
        // Once they've met, the magnet's done.
        if (aPulls) this.letGo(a);
        if (bPulls) this.letGo(b);
        if (crash.closing <= GENTLE) continue;
        const pair = `${a.id}|${b.id}`;
        if (this.gaps.has(pair)) continue;
        this.gaps.set(pair, RAM_GAP);
        for (const c of [a, b]) {
          c.crashes++;
          c.hit = crash.closing;
        }
        // Ramming somebody is attacking, so it ends your own safe time.
        for (const [c, share] of [[a, crash.share], [b, 1 - crash.share]] as const) {
          if (share < CREDIT_SHARE) continue;
          c.safe = 0;
          c.tally.rams++;
        }
        const damage = ramDamage(crash, a.boosting, b.boosting);
        if (crash.closing >= FLIP_HIT) this.flip(a, b, crash);
        const aIn = crash.share >= CREDIT_SHARE;
        const bIn = 1 - crash.share >= CREDIT_SHARE;
        // What you take from your own ram is your own doing.
        this.hurt(a, damage.a, bIn ? b : null, a.pulledBy === b.id && a.pulledAgo <= MAGNET.after ? 'magnet' : 'ram');
        this.hurt(b, damage.b, aIn ? a : null, b.pulledBy === a.id && b.pulledAgo <= MAGNET.after ? 'magnet' : 'ram');
      }
    }
  }

  /** A really hard crash throws the car that was driven into (or both, nose to nose) into a tumble. */
  private flip(a: Car, b: Car, { nx, nz, closing, share }: Crash): void {
    for (const [c, pushed, sign] of [[a, 1 - share, -1], [b, share, 1]] as const) {
      if (pushed < 0.5 || c.safe > 0) continue;
      // Rolls away from the hit. Roll is clockwise seen from behind when it goes over to the right.
      const right = (nz * Math.sin(c.yaw) - nx * Math.cos(c.yaw)) * sign;
      tumble(c, closing, right >= 0 ? 1 : -1);
    }
  }

  // --- Weapons and pads ---

  /** Something for a pad: anything, at random, unless there are plenty of that boost about already. */
  private draw(): PadItem {
    const item = PAD_ITEMS[Math.floor(this.random() * PAD_ITEMS.length)]!;
    if (isWeapon(item) || this.pads.filter((p) => p.holds === item).length < BOOSTS[item].most) return item;
    return WEAPON_IDS[Math.floor(this.random() * WEAPON_IDS.length)]!;
  }

  /** Whether driving over this would do a car any good. */
  private canTake(c: Car, item: PadItem): boolean {
    if (c.wrecked > 0) return false;
    return item === 'repair' ? c.health < HEALTH : item === 'turbo' ? c.turbo < TURBO_ENOUGH : c.weapon === null;
  }

  private pickUp(): void {
    this.pads.forEach((pad, i) => {
      const item = pad.holds;
      if (item === null) {
        pad.wait -= DT;
        if (pad.wait <= 1e-6) pad.holds = this.draw();
        return;
      }
      const at = PADS[i]!;
      // The closest car gets it when two arrive together.
      let taker: Car | null = null;
      let near = PAD_REACH;
      for (const c of this.cars) {
        const d = Math.hypot(c.x - at.x, c.z - at.z);
        if (!this.canTake(c, item) || Math.abs(c.y - at.y) > 2.5 || d >= near) continue;
        taker = c;
        near = d;
      }
      if (!taker) return;
      if (item === 'repair') {
        taker.health = Math.min(HEALTH, taker.health + REPAIR);
        taker.tally.repairs++;
      } else if (item === 'turbo') taker.turbo = TURBO_MAX;
      else {
        taker.tally.weapons++;
        taker.weapon = item;
        taker.uses = WEAPONS[item].uses;
        taker.wait = 0;
        // A press from before you had it doesn't count; holding the button does.
        taker.tapped = false;
      }
      pad.holds = null;
      pad.wait = PAD_REFILL;
    });
  }

  private useWeapon(c: Car): void {
    const wants = c.firing || c.tapped;
    if (!wants || c.wrecked > 0) {
      c.tapped = false;
      return;
    }
    if (c.weapon === null) {
      c.tapped = false;
      return;
    }
    // On your roof you can't, and between shots the press waits.
    if (c.wait > 1e-6 || c.roof > 0) return;
    c.tapped = false;
    if (!this.fire(c, c.weapon)) return;
    c.safe = 0;
    c.wait = WEAPONS[c.weapon].every;
    if (--c.uses <= 0) c.weapon = null;
  }

  /** What using each weapon does. Returns false if there was nothing to use it on, so it isn't used up. */
  private fire(c: Car, weapon: WeaponId): boolean {
    const id = ++this.made;
    switch (weapon) {
      case 'laser':
        this.bolts.push(newBolt(id, c.id, c));
        return true;
      case 'missile':
        this.missiles.push(newMissile(id, c.id, c, carAhead(c, this.cars, MISSILE)?.id ?? null));
        return true;
      case 'mine':
        this.mines = lay(this.mines, drop(id, c.id, c, 3.8), MINE.most);
        return true;
      case 'slick':
        this.puddles = lay(this.puddles, drop(id, c.id, c, 5), SLICK.most);
        return true;
      case 'blast':
        c.charge = BLAST.windup;
        return true;
      case 'magnet': {
        const target = carAhead(c, this.cars, MAGNET);
        if (!target) return false;
        c.pulls = target.id;
        c.pullLeft = MAGNET.seconds;
        return true;
      }
    }
  }

  private boom(what: Boom['what'], by: string, { x, y, z }: { x: number; y: number; z: number }): void {
    this.booms.push({ n: ++this.boomCount, what, by, x: round(x), y: round(y), z: round(z) });
    if (this.booms.length > BOOMS_KEPT) this.booms.shift();
  }

  private letGo(c: Car): void {
    const o = this.car(c.pulls ?? '');
    c.pulls = null;
    if (o) o.pullX = o.pullZ = 0;
  }

  /** Magnets drag their cars in. */
  private pull(): void {
    for (const c of this.cars) c.pullX = c.pullZ = 0;
    for (const c of this.cars) {
      if (c.pulls === null) continue;
      const o = this.car(c.pulls);
      c.pullLeft -= DT;
      const d = o ? Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z) : Infinity;
      if (!o || o.wrecked > 0 || o.safe > 0 || c.pullLeft <= 0 || d > MAGNET.snap) {
        c.pulls = null;
        continue;
      }
      const [x, z] = layFlat(tipOf(o), c.x - o.x, c.y - o.y, c.z - o.z);
      const long = Math.max(0.01, Math.hypot(x, z));
      o.pullX = (x / long) * MAGNET.speed;
      o.pullZ = (z / long) * MAGNET.speed;
      o.pulledBy = c.id;
      o.pulledAgo = 0;
    }
  }

  private flyMissiles(dt: number): void {
    this.missiles = this.missiles.filter((m) => {
      const { x, y, z } = m;
      const target = m.target === null ? undefined : this.car(m.target);
      if (!target || target.wrecked > 0) m.target = null;
      const flying = stepMissile(m, m.target === null ? null : target!, dt);
      const hit = this.cars.find((c) => c.id !== m.by && c.wrecked === 0 && boltHits(m, x, y, z, c, MISSILE.reach));
      if (!hit && flying) return true;
      this.boom('missile', m.by, m);
      if (!hit) return false;
      const speed = Math.hypot(m.vx, m.vz) || 1;
      if (hit.safe === 0) throwCar(hit, m.vx / speed, m.vz / speed, MISSILE.kick, 3);
      this.zap(hit, MISSILE.damage, this.car(m.by) ?? null, 'missile');
      return false;
    });
  }

  /** A boombox's ring shoves each car it reaches, once, away from where it started. */
  private spreadRings(dt: number): void {
    this.rings = this.rings.filter((ring) => {
      ring.r += BLAST.speed * dt;
      for (const c of this.cars) {
        if (c.wrecked > 0 || ring.done.has(c.id)) continue;
        const d = Math.hypot(c.x - ring.x, c.y - ring.y, c.z - ring.z);
        if (d > Math.min(BLAST.radius, ring.r)) continue;
        ring.done.add(c.id);
        if (c.safe > 0) continue;
        const force = 1 - (1 - BLAST.edge) * (d / BLAST.radius);
        this.shove(c, ring, BLAST.push * force, BLAST.pop);
        this.zap(c, BLAST.damage * force, this.car(ring.by) ?? null, 'blast');
      }
      return ring.r < BLAST.radius;
    });
  }

  private shove(c: Car, from: { x: number; y: number; z: number }, speed: number, pop: number): void {
    const [x, z] = layFlat(tipOf(c), c.x - from.x, c.y - from.y, c.z - from.z);
    const d = Math.hypot(x, z);
    throwCar(c, d > 0.1 ? x / d : 0, d > 0.1 ? z / d : 0, speed, pop);
  }

  /** Mines and puddles: who's driven onto one? Once they're ready they don't care whose they are. */
  private checkGround(dt: number): void {
    const ready = (c: Car) => c.wrecked === 0 && c.safe === 0;
    this.mines = this.mines.filter((m) => {
      m.age += dt;
      if (m.age < MINE.arm || !this.cars.some((c) => ready(c) && gapTo(m, c) < MINE.trigger)) return m.age < MINE.life;
      this.boom('mine', m.by, m);
      const by = this.car(m.by) ?? null;
      for (const c of this.cars) {
        const d = Math.hypot(c.x - m.x, c.y - m.y, c.z - m.z);
        if (!ready(c) || d > MINE.radius) continue;
        const near = clamp((MINE.radius - d) / (MINE.radius - MINE.trigger), 0, 1);
        this.shove(c, m, MINE.push * (0.5 + near / 2), MINE.pop);
        this.zap(c, MINE.edge + (MINE.damage - MINE.edge) * near, by, 'mine');
      }
      return false;
    });
    this.puddles = this.puddles.filter((p) => {
      p.age += dt;
      if (p.age < SLICK.arm) return true;
      for (const c of this.cars) {
        if (!ready(c) || c.air > 0 || c.slipRest > 0 || gapTo(p, c) > SLICK.radius) continue;
        c.slip = SLICK.slip;
        c.slipRest = SLICK.slip + SLICK.rest;
        c.tally.slips++;
        this.zap(c, SLICK.damage, this.car(p.by) ?? null, 'slick');
      }
      return p.age < SLICK.life;
    });
  }

  private flyBolts(dt: number): void {
    this.bolts = this.bolts.filter((b) => {
      const { x, y, z } = b;
      const flying = stepBolt(b, dt);
      const hit = this.cars.find((c) => c.id !== b.by && c.wrecked === 0 && boltHits(b, x, y, z, c));
      if (!hit) return flying;
      const by = this.car(b.by) ?? null;
      this.zap(hit, LASER.damage, by, 'laser');
      return false;
    });
  }

  view(): State {
    return {
      tune: this.tune,
      phase: this.phase,
      at: this.madeAt,
      clock: round(this.clock, 100),
      cars: this.cars.map((c): CarView => ({
        id: c.id, kind: c.kind,
        x: round(c.x), y: round(c.y), z: round(c.z), vx: round(c.vx), vy: round(c.vy), vz: round(c.vz),
        yaw: round(c.yaw, 200), roll: round(c.roll, 50), spin: round(c.spin, 10), roof: round(c.roof, 100), air: round(c.air, 1000),
        turbo: round(c.turbo, 10), boosting: c.boosting, drifting: c.drifting,
        // Never a 0 for somebody still driving.
        health: Math.ceil(c.health), wrecked: round(c.wrecked), safe: round(c.safe),
        slip: round(c.slip, 100), pullX: round(c.pullX, 10), pullZ: round(c.pullZ, 10), pulls: c.pulls, charge: round(c.charge, 20),
        weapon: c.weapon, uses: c.uses, score: c.score, crashes: c.crashes, hit: round(c.hit, 10), shot: c.shot, landed: c.landed, seen: c.seen,
      })),
      pads: this.pads.map((p) => p.holds),
      bolts: this.bolts.map(boltView),
      missiles: this.missiles.map((m) => [...boltView(m), m.target]),
      mines: this.mines.map((d) => dropView(d, MINE.arm)),
      puddles: this.puddles.map((d) => dropView(d, SLICK.arm)),
      wrecks: [...this.wrecks],
      booms: [...this.booms],
      leaders: this.leaders(),
      titles: this.titles,
    };
  }
}

const boltView = (b: Bolt): BoltView =>
  [b.id, b.by, round(b.x), round(b.y), round(b.z), round(Math.atan2(b.vx, b.vz), 200), round(Math.atan2(b.vy, Math.hypot(b.vx, b.vz)), 200)];
const dropView = (d: Dropped, arm: number): DropView => [d.id, d.by, round(d.x), round(d.y), round(d.z), d.age >= arm];

/** Adds something dropped. If that player has too many down, their oldest goes. */
function lay(down: Dropped[], d: Dropped, most: number): Dropped[] {
  const extra = down.filter((o) => o.by === d.by).length - most + 1;
  const old = down.filter((o) => o.by === d.by).slice(0, Math.max(0, extra));
  return [...down.filter((o) => !old.includes(o)), d];
}

function round(n: number, by = 50): number {
  return Math.round(n * by) / by;
}
