import { DOG_RUNS, GRANNY, isAfloat, KID, PEOPLE, SIZES } from './beach.ts';
import type { Gull, Match } from './match.ts';
import { angleTo, clamp } from './physics.ts';
import type { TroubleView } from './shared.ts';
import {
  AIM_LOCK, AIM_SECONDS, ALWAYS_REST, DOG_BITE, DOG_CROUCH, DOG_HIGH, DOG_LEAP, DOG_LEAP_HIGH, DOG_LEAP_SPEED, DOG_NEAR, DOG_REST, DOG_RUN, DOG_SEES, DOG_TROT, GRANNY_AWAKE, GRANNY_AWAKE_MORE,
  GRANNY_DOZE, GRANNY_DOZE_MORE, GRANNY_HIGH, GRANNY_LIFT, GRANNY_REACH, GRANNY_REST, GRANNY_SEES, KID_HIGH, KID_REACH, KID_REST, KID_REST_MORE, SOAK_SECONDS, TICK_MS, WATER_REACH,
  WATER_SECONDS, WATER_SPEED,
} from './tuning.ts';
import { WAVE_SECONDS } from './wave.ts';

/** Whoever on the beach fights back: the kid with the water gun, the dog, and granny with her umbrella. */

const DT = TICK_MS / 1000;
/** Where the water comes out, for a grown-up. */
const MUZZLE = 1.6;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);

/** Where a gull will be in a moment if it doesn't turn. */
const soon = (g: Gull, seconds: number) => ({ x: g.x + Math.sin(g.yaw) * g.speed * seconds, y: Math.max(0.9, g.y + g.vy * seconds), z: g.z + Math.cos(g.yaw) * g.speed * seconds });

export interface Water { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

export class Trouble {
  /** Nobody does anything. For tests. */
  off = false;
  /** The kites' strings don't catch anybody. For tests of the others. */
  noStrings = false;
  /** `target` is who the kid's aiming at, and `left` is seconds until the squirt, or until the kid looks for someone. */
  kid = { target: '', last: '', left: 0, yaw: 0, at: { x: 0, y: 0, z: 0 } };
  water: Water | null = null;
  dog = { x: 0, y: 0, z: DOG_RUNS.z as number, yaw: Math.PI / 2, way: 1, mode: 'trot' as 'trot' | 'crouch' | 'leap' | 'rest', left: 0, vx: 0, vz: 0, high: 0, target: '', bit: false };
  granny = { mode: 'watch' as 'watch' | 'lift' | 'doze', left: 0, rest: 0, yaw: 0 };
  private readonly match: Match;
  private readonly random: () => number;

  constructor(match: Match, random: () => number) {
    this.match = match;
    this.random = random;
  }

  /** How much of their usual rest they have. */
  private get idle(): number {
    return this.match.setup.always ? ALWAYS_REST : 1;
  }

  /** At the start of each round. */
  reset(): void {
    this.kid = { target: '', last: '', left: KID_REST * this.idle, yaw: 0, at: { x: 0, y: 0, z: 0 } };
    this.water = null;
    this.dog = { x: (this.random() * 2 - 1) * DOG_RUNS.x * 0.8, y: 0, z: DOG_RUNS.z, yaw: Math.PI / 2, way: this.random() < 0.5 ? 1 : -1, mode: 'trot', left: 0, vx: 0, vz: 0, high: 0, target: '', bit: false };
    this.granny = { mode: 'watch', left: GRANNY_AWAKE, rest: 0, yaw: 0 };
  }

  tick(): void {
    if (this.off) return;
    this.squirtAt();
    this.fly();
    this.bark();
    this.swat();
  }

  // --- The kid with the water gun ---

  private squirtAt(): void {
    const { kid, match } = this;
    const me = PEOPLE[KID]!;
    // Splatted: too busy wiping it off.
    if (match.isCross(KID)) {
      kid.target = '';
      kid.left = Math.max(kid.left, 1);
      return;
    }
    // Out at sea and having far too much fun.
    if (isAfloat(me, match.time, match.wave)) {
      kid.target = '';
      return;
    }
    kid.left -= DT;
    const inReach = (g: Gull, more = 1) => g.tumble <= 0 && g.safe <= 0 && g.soak <= 0 && flat(g, me) < KID_REACH * more && g.y < KID_HIGH * more;
    if (!kid.target) {
      if (kid.left > 0) return;
      const near = match.gulls.filter((g) => inReach(g));
      // Not the same one twice running, if there's anyone else.
      const others = near.filter((g) => g.id !== kid.last);
      const list = others.length > 0 ? others : near;
      const one = list[Math.floor(this.random() * list.length)];
      if (!one) return;
      kid.target = kid.last = one.id;
      kid.left = AIM_SECONDS;
      match.tell({ what: 'aim', who: '', whom: one.id, kind: -1 });
    }
    const g = match.gull(kid.target);
    if (kid.left > AIM_LOCK) {
      if (!g || !inReach(g, 1.3)) {
        kid.target = '';
        kid.left = 1;
        return;
      }
      // A bit ahead of them, by however long the water takes. Whoever turns now is somewhere else by then.
      const from = this.muzzle();
      const wait = kid.left > AIM_LOCK + DT ? 0 : AIM_LOCK;
      let to = soon(g, wait);
      for (let i = 0; i < 3; i++) to = soon(g, wait + Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / WATER_SPEED);
      kid.at = to;
      kid.yaw = facing(me, to);
    }
    if (kid.left > 0) return;
    const from = this.muzzle();
    const far = Math.max(1, Math.hypot(kid.at.x - from.x, kid.at.y - from.y, kid.at.z - from.z));
    this.water = { ...from, vx: ((kid.at.x - from.x) / far) * WATER_SPEED, vy: ((kid.at.y - from.y) / far) * WATER_SPEED, vz: ((kid.at.z - from.z) / far) * WATER_SPEED, age: 0 };
    match.tell({ what: 'squirt', who: '', whom: kid.target, kind: -1 });
    kid.target = '';
    kid.left = (KID_REST + this.random() * KID_REST_MORE) * this.idle;
  }

  private muzzle(): { x: number; y: number; z: number } {
    const { x, z, age } = PEOPLE[KID]!;
    return { x: x + Math.sin(this.kid.yaw) * 0.9, y: MUZZLE * SIZES[age], z: z + Math.cos(this.kid.yaw) * 0.9 };
  }

  /** The water gets whoever's in its way, whoever it was meant for. */
  private fly(): void {
    const w = this.water;
    if (!w) return;
    w.age += DT;
    // In two halves, because it goes further in a tick than it's wide.
    for (let half = 0; half < 2; half++) {
      w.x += (w.vx * DT) / 2;
      w.y += (w.vy * DT) / 2;
      w.z += (w.vz * DT) / 2;
      const hit = this.match.gulls.find((g) => g.tumble <= 0 && g.safe <= 0 && Math.hypot(g.x - w.x, g.y - w.y, g.z - w.z) < WATER_REACH);
      if (!hit) continue;
      hit.soak = SOAK_SECONDS;
      hit.tally.soaked++;
      this.match.stopRobbing(hit);
      this.match.tell({ what: 'soak', who: '', whom: hit.id, kind: -1 });
      this.water = null;
      return;
    }
    if (w.age >= WATER_SECONDS || w.y < 0) this.water = null;
  }

  // --- The dog ---

  private bark(): void {
    const { dog, match } = this;
    dog.left -= DT;
    const low = (g: Gull) => g.y < DOG_HIGH && g.tumble <= 0 && g.safe <= 0 && g.z < 6;
    if (dog.mode === 'crouch') {
      const g = match.gull(dog.target);
      if (g) dog.yaw = facing(dog, g);
      if (dog.left > 0) return;
      const to = g ? soon(g, DOG_LEAP * 0.45) : dog;
      const far = flat(dog, to);
      // As high as they are, or as high as it can.
      dog.high = clamp((g?.y ?? 1) - 0.4, 0.7, DOG_LEAP_HIGH);
      const speed = Math.min(DOG_LEAP_SPEED, far / (DOG_LEAP * 0.5));
      Object.assign(dog, { mode: 'leap', left: DOG_LEAP, bit: false, yaw: far > 0.1 ? facing(dog, to) : dog.yaw });
      dog.vx = Math.sin(dog.yaw) * speed;
      dog.vz = Math.cos(dog.yaw) * speed;
      match.tell({ what: 'woof', who: '', kind: -1 });
      return;
    }
    if (dog.mode === 'leap') {
      const t = clamp(1 - dog.left / DOG_LEAP, 0, 1);
      dog.x += dog.vx * DT;
      dog.z += dog.vz * DT;
      dog.y = 4 * dog.high * t * (1 - t);
      if (!dog.bit) {
        const g = match.gulls.find((o) => o.tumble <= 0 && o.safe <= 0 && flat(o, dog) < DOG_BITE && Math.abs(o.y - dog.y - 0.7) < DOG_BITE);
        if (g) {
          dog.bit = true;
          match.fright(g);
        }
      }
      if (dog.left <= 0) Object.assign(dog, { mode: 'rest', left: DOG_REST * this.idle, y: 0 });
      return;
    }
    if (dog.mode === 'rest') {
      if (dog.left <= 0) dog.mode = 'trot';
      return;
    }
    // It doesn't like getting wet, so it runs up the beach until the wave's gone.
    const hiding = match.sea > 3 && match.sea < WAVE_SECONDS;
    // Whoever's carrying something first, and then whoever's nearest.
    const seen = hiding ? undefined : match.gulls.filter((g) => low(g) && flat(g, dog) < DOG_SEES).sort((a, b) => Number(b.held !== null) - Number(a.held !== null) || flat(a, dog) - flat(b, dog))[0];
    if (seen && flat(soon(seen, DOG_CROUCH + DOG_LEAP * 0.45), dog) < DOG_NEAR) {
      Object.assign(dog, { mode: 'crouch', left: DOG_CROUCH, target: seen.id });
      return;
    }
    if (Math.abs(dog.x) > DOG_RUNS.x) dog.way = -Math.sign(dog.x);
    const to = seen ? soon(seen, 0.5) : { x: dog.x + dog.way * 6, z: DOG_RUNS.z - (hiding ? DOG_RUNS.stray + 3 : 0) };
    const turn = angleTo(dog.yaw, facing(dog, { x: clamp(to.x, -DOG_RUNS.x - 2, DOG_RUNS.x + 2), z: clamp(to.z, DOG_RUNS.z - DOG_RUNS.stray, DOG_RUNS.z + DOG_RUNS.stray) }));
    dog.yaw += clamp(turn, -7 * DT, 7 * DT);
    const speed = seen || (hiding && dog.z > DOG_RUNS.z - DOG_RUNS.stray + 0.5) ? DOG_RUN : DOG_TROT;
    dog.x += Math.sin(dog.yaw) * speed * DT;
    dog.z = clamp(dog.z + Math.cos(dog.yaw) * speed * DT, DOG_RUNS.z - DOG_RUNS.stray, DOG_RUNS.z + DOG_RUNS.stray);
  }

  // --- Granny ---

  private swat(): void {
    const { granny, match } = this;
    const me = PEOPLE[GRANNY]!;
    if (match.isCross(GRANNY)) {
      // Nobody sleeps through a pizza.
      if (granny.mode === 'doze') granny.left = GRANNY_AWAKE;
      granny.mode = 'watch';
      return;
    }
    granny.left -= DT;
    granny.rest -= DT;
    const near = (reach: number) => match.gulls.filter((g) => g.y < GRANNY_HIGH && g.tumble <= 0 && g.safe <= 0 && flat(g, me) < reach);
    if (granny.mode === 'lift') {
      if (granny.rest > 0) return;
      Object.assign(granny, { mode: 'watch', rest: GRANNY_REST * this.idle });
      match.tell({ what: 'swing', who: '', kind: -1 });
      for (const g of near(GRANNY_REACH)) {
        g.tally.swatted++;
        match.tell({ what: 'swat', who: '', whom: g.id, kind: match.tumble(g) });
      }
      return;
    }
    if (granny.left <= 0 && !match.setup.always) {
      const awake = granny.mode === 'doze';
      granny.mode = awake ? 'watch' : 'doze';
      granny.left = awake ? GRANNY_AWAKE + this.random() * GRANNY_AWAKE_MORE : GRANNY_DOZE + this.random() * GRANNY_DOZE_MORE;
    }
    if (granny.mode === 'doze' || granny.rest > 0) return;
    const [g] = near(GRANNY_SEES);
    if (!g) return;
    granny.yaw = facing(me, g);
    Object.assign(granny, { mode: 'lift', rest: GRANNY_LIFT });
  }

  view(): TroubleView {
    const { kid, water, dog, granny } = this;
    return {
      kid: { aim: kid.target, yaw: r2(kid.yaw), left: r2(Math.max(0, kid.left)) },
      water: water && [r1(water.x), r1(water.y), r1(water.z)],
      dog: { x: r2(dog.x), y: r2(dog.y), z: r2(dog.z), yaw: r2(Math.atan2(Math.sin(dog.yaw), Math.cos(dog.yaw))), mode: dog.mode },
      granny: { mode: granny.mode, yaw: r2(granny.yaw) },
    };
  }
}
