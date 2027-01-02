import { PADS, SPAWNS } from './arena.ts';
import { clamp, collide, IDLE, newBody, stepCar, tumble } from './physics.ts';
import type { Body, Crash, Drive } from './physics.ts';
import { HELD } from './shared.ts';
import type { CarView, State, Wreck } from './shared.ts';
import {
  BACK_SECONDS, CREDIT_SECONDS, CREDIT_SHARE, DONE_SECONDS, DOUBLE_SECONDS, FLIP_HIT, GENTLE, HEALTH, PAD_REACH, PAD_REFILL,
  PLAY_SECONDS, RAM_DAMAGE, RAM_GAP, RAM_MAX, RAMMER_SHARE, READY_SECONDS, SAFE_SECONDS, STEP_S, TICK_MS, TURBO_FROM, TURBO_RAM,
} from './tuning.ts';
import { boltHits, LASER, newBolt, stepBolt, WEAPON_IDS, WEAPONS } from './weapons.ts';
import type { Bolt, WeaponId } from './weapons.ts';

const DT = TICK_MS / 1000;
/** Driving steps in one tick. */
const STEPS = Math.ceil(DT / STEP_S - 1e-9);
const WRECKS_KEPT = 5;

export interface Car extends Body {
  id: string;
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
  /** Who else hurt it last, and how many seconds ago. */
  hurtBy: string | null;
  hurtAgo: number;
}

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

export class Match {
  phase: State['phase'] = 'ready';
  /** Seconds left in this phase. */
  clock = READY_SECONDS;
  /** When the current tick was due, in ms since the round began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  cars: Car[];
  pads: { holds: WeaponId | null; wait: number }[];
  bolts: Bolt[] = [];
  wrecks: Wreck[] = [];
  private bolt = 0;
  private wreckCount = 0;
  /** Seconds until each pair of cars can hurt each other again. */
  private gaps = new Map<string, number>();
  private random: Random;

  constructor(ids: string[], random: Random = Math.random) {
    this.random = random;
    this.pads = PADS.map(() => ({ holds: this.draw(), wait: 0 }));
    this.cars = ids.map((id, i) => {
      // Spread evenly round the arena, however many there are.
      const spot = SPAWNS[Math.floor((i * SPAWNS.length) / Math.max(1, ids.length)) % SPAWNS.length]!;
      return {
        ...newBody(spot.x, spot.z, spot.yaw, TURBO_FROM),
        id, drive: IDLE, firing: false, tapped: false, seen: 0, health: HEALTH, wrecked: 0, safe: 0, weapon: null, uses: 0, wait: 0,
        score: 0, crashes: 0, hit: 0, shot: 0, landed: 0, hurtBy: null, hurtAgo: 0,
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
    this.bolts = this.bolts.filter((b) => b.by !== id);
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
    for (const [pair, left] of this.gaps) {
      if (left <= DT) this.gaps.delete(pair);
      else this.gaps.set(pair, left - DT);
    }
    for (let i = 0; i < STEPS; i++) {
      const dt = DT / STEPS;
      for (const c of this.cars) if (c.wrecked === 0) stepCar(c, c.drive, dt);
      this.crash();
      this.flyBolts(dt);
    }
    this.pickUp();
    for (const c of this.cars) this.useWeapon(c);
    if (over) {
      this.begin('done', DONE_SECONDS);
      this.bolts = [];
    }
  }

  private begin(phase: State['phase'], seconds: number): void {
    this.phase = phase;
    this.clock = seconds;
  }

  /** Counts a car's timers down, and brings it back once it's been wrecked long enough. */
  private upkeep(c: Car): void {
    c.safe = Math.max(0, c.safe - DT);
    c.wait = Math.max(0, c.wait - DT);
    c.hurtAgo += DT;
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
  hurt(c: Car, amount: number, by: Car | null): void {
    if (c.wrecked > 0 || c.safe > 0 || amount <= 0 || this.phase !== 'play') return;
    if (by && by !== c) {
      c.hurtBy = by.id;
      c.hurtAgo = 0;
    }
    c.health -= amount;
    if (c.health <= 0) this.wreck(c);
  }

  private wreck(c: Car): void {
    const by = c.hurtAgo <= CREDIT_SECONDS && c.hurtBy !== null ? this.car(c.hurtBy) : undefined;
    const worth = this.double ? 2 : 1;
    if (by) by.score += worth;
    else c.score = Math.max(0, c.score - 1);
    this.wrecks.push({ n: ++this.wreckCount, who: c.id, by: by?.id ?? null, worth });
    if (this.wrecks.length > WRECKS_KEPT) this.wrecks.shift();
    Object.assign(c, { health: 0, wrecked: BACK_SECONDS, weapon: null, uses: 0, hurtBy: null, boosting: false, drifting: false });
  }

  /** Cars bounce off each other, and hurt each other if they closed in fast enough. */
  private crash(): void {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i]!;
        const b = this.cars[j]!;
        if (a.wrecked > 0 || b.wrecked > 0) continue;
        const crash = collide(a, b);
        if (!crash || crash.closing <= GENTLE) continue;
        const pair = `${a.id}|${b.id}`;
        if (this.gaps.has(pair)) continue;
        this.gaps.set(pair, RAM_GAP);
        for (const c of [a, b]) {
          c.crashes++;
          c.hit = crash.closing;
        }
        // Ramming somebody is attacking, so it ends your own safe time.
        if (crash.share >= CREDIT_SHARE) a.safe = 0;
        if (1 - crash.share >= CREDIT_SHARE) b.safe = 0;
        const damage = ramDamage(crash, a.boosting, b.boosting);
        if (crash.closing >= FLIP_HIT) this.flip(a, b, crash);
        const aIn = crash.share >= CREDIT_SHARE;
        const bIn = 1 - crash.share >= CREDIT_SHARE;
        // What you take from your own ram is your own doing.
        this.hurt(a, damage.a, bIn ? b : null);
        this.hurt(b, damage.b, aIn ? a : null);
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

  private draw(): WeaponId {
    return WEAPON_IDS[Math.floor(this.random() * WEAPON_IDS.length)]!;
  }

  private pickUp(): void {
    this.pads.forEach((pad, i) => {
      if (pad.holds === null) {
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
        if (c.wrecked > 0 || c.weapon !== null || Math.abs(c.y - at.y) > 2.5 || d >= near) continue;
        taker = c;
        near = d;
      }
      if (!taker) return;
      taker.weapon = pad.holds;
      taker.uses = WEAPONS[pad.holds].uses;
      taker.wait = 0;
      // A press from before you had it doesn't count; holding the button does.
      taker.tapped = false;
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
    c.safe = 0;
    c.wait = WEAPONS[c.weapon].every;
    this.fire(c, c.weapon);
    if (--c.uses <= 0) c.weapon = null;
  }

  /** What using each weapon does. */
  private fire(c: Car, weapon: WeaponId): void {
    switch (weapon) {
      case 'laser':
        this.bolts.push(newBolt(++this.bolt, c.id, c));
    }
  }

  private flyBolts(dt: number): void {
    this.bolts = this.bolts.filter((b) => {
      const { x, y, z } = b;
      const flying = stepBolt(b, dt);
      const hit = this.cars.find((c) => c.id !== b.by && c.wrecked === 0 && boltHits(b, x, y, z, c));
      if (!hit) return flying;
      const by = this.car(b.by) ?? null;
      if (hit.safe === 0) {
        hit.shot++;
        if (by) by.landed++;
      }
      this.hurt(hit, LASER.damage, by);
      return false;
    });
  }

  view(): State {
    return {
      phase: this.phase,
      at: this.madeAt,
      clock: round(this.clock, 100),
      cars: this.cars.map((c): CarView => ({
        id: c.id,
        x: round(c.x), y: round(c.y), z: round(c.z), vx: round(c.vx), vy: round(c.vy), vz: round(c.vz),
        yaw: round(c.yaw, 200), roll: round(c.roll, 50), spin: round(c.spin, 10), roof: round(c.roof, 100), air: round(c.air, 1000),
        turbo: round(c.turbo, 10), boosting: c.boosting, drifting: c.drifting,
        // Never a 0 for somebody still driving.
        health: Math.ceil(c.health), wrecked: round(c.wrecked), safe: round(c.safe),
        weapon: c.weapon, uses: c.uses, score: c.score, crashes: c.crashes, hit: round(c.hit, 10), shot: c.shot, landed: c.landed, seen: c.seen,
      })),
      pads: this.pads.map((p) => p.holds),
      bolts: this.bolts.map((b) => [
        b.id, b.by, round(b.x), round(b.y), round(b.z), round(Math.atan2(b.vx, b.vz), 200), round(Math.atan2(b.vy, Math.hypot(b.vx, b.vz)), 200),
      ]),
      wrecks: [...this.wrecks],
      leaders: this.leaders(),
    };
  }
}




function round(n: number, by = 50): number {
  return Math.round(n * by) / by;
}
