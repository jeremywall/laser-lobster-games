import { DECKS, groundAt, PADS, SLABS, solidAt, wallsAt } from './arena.ts';
import type { Deck, Slab } from './arena.ts';
import { angleTo, clamp, layFlat, speedOf, tipOf } from './physics.ts';
import { HELD } from './shared.ts';
import type { CarView, State } from './shared.ts';
import { HEALTH, TICK_MS } from './tuning.ts';
import { MAGNET, MINE, MISSILE, SLICK, TURBO_ENOUGH } from './weapons.ts';
import type { PadItem, WeaponId } from './weapons.ts';

/**
 * Drives a car the way a player would: picks somebody to go for or a pad to fetch, steers round
 * what's in the way, and uses its weapon when it makes sense. It sends the same steering, gas and
 * buttons as a browser. Every bot is a little different, and how good they are is the host's Bots
 * option (`LEVELS`).
 */

const DT = TICK_MS / 1000;
/** How far off they can tell what's on a pad. */
const PAD_SIGHT = 130;

export type Level = 'easy' | 'normal' | 'hard';

/** What a number is for a level's best bot and for its worst. Each bot is somewhere between. */
type Range = readonly [best: number, worst: number];

/** Seconds before a bot goes back to somebody it's given up on. */
const GIVEN_UP = 6;

interface Skill {
  /** They see the other cars this many seconds late, and guess where they've got to since. */
  late: Range;
  /** How far to one side of somebody they can end up steering, in radians. Close up that's next to nothing. */
  miss: Range;
  /** How far round from dead ahead somebody can be when they shoot, times what it is on Hard. */
  loose: Range;
  /** Added to the time they take to notice a chance to use a weapon, and the gap they leave between two uses. */
  slow: Range;
  /** Seconds between picking a weapon up and using it. */
  settle: Range;
  /** How many chases they use turbo in, from 0 to 1. */
  turbo: Range;
  /** Seconds they'll chase the same car before giving up on it for a while. */
  chase: Range;
  /** How many bots go for the same person at once. */
  most: number;
  /** Seconds before they go for a person who's just back from a wreck, counted from when they're back. */
  room: number;
}

/** How good the bots are at each level. Hard has no handicaps. */
export const LEVELS: Record<Level, Skill> = {
  easy: { late: [0.6, 0.9], miss: [0.1, 0.3], loose: [2, 3.5], slow: [0.2, 0.5], settle: [1, 2.5], turbo: [0.15, 0.05], chase: [4, 2.5], most: 2, room: 6 },
  normal: { late: [0.35, 0.55], miss: [0.03, 0.12], loose: [1.3, 2], slow: [0.05, 0.2], settle: [0.6, 1.4], turbo: [0.7, 0.4], chase: [10, 6], most: 2, room: 4 },
  hard: { late: [0.25, 0.25], miss: [0, 0], loose: [1, 1], slow: [0, 0], settle: [0, 0], turbo: [1, 1], chase: [Infinity, Infinity], most: Infinity, room: 0 },
};

/** The host's pick for the Bots option; Easy unless it's one of the others. */
export const levelOf = (value: string | undefined): Level => (value === 'normal' || value === 'hard' ? value : 'easy');

/** What the bots in a game tell each other: which cars are bots, and who each is going for, so they can leave people room. */
export class Pack {
  private bots: Set<string>;
  private after = new Map<string, string>();

  constructor(bots: Iterable<string>) {
    this.bots = new Set(bots);
  }

  isBot(id: string): boolean {
    return this.bots.has(id);
  }

  /** Says who a bot's going for now, if anybody. */
  goFor(bot: string, id: string | null): void {
    if (id === null) this.after.delete(bot);
    else this.after.set(bot, id);
  }

  /** How many bots other than this one are going for somebody. */
  others(bot: string, id: string): number {
    let n = 0;
    for (const [who, whom] of this.after) if (who !== bot && whom === id) n++;
    return n;
  }
}

/** Another car, as anybody can see it: no weapon, turbo or exact health, just how much it's smoking. */
export interface Rival { id: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; safe: boolean; smoke: 0 | 1 | 2 }
interface Spot { x: number; y: number; z: number }

/** All that a bot knows. */
export interface Sight {
  me: CarView;
  rivals: Rival[];
  pads: { i: number; item: PadItem }[];
  /** Mines and puddles that are ready. */
  dangers: (Spot & { id: number; reach: number })[];
  /** Whether the screen is warning about a missile. */
  hunted: boolean;
}

/** What a player in this car could see and nothing else, or null while it's wrecked. */
export function look(s: State, id: string): Sight | null {
  const me = s.cars.find((c) => c.id === id);
  if (!me || me.wrecked > 0 || s.phase !== 'play') return null;
  return {
    me,
    rivals: s.cars.filter((c) => c !== me && c.wrecked === 0).map(({ id: other, x, y, z, vx, vy, vz, yaw, safe, health }) =>
      ({ id: other, x, y, z, vx, vy, vz, yaw, safe: safe > 0, smoke: health < 30 ? 2 : health < 60 ? 1 : 0 })),
    pads: s.pads.flatMap((item, i) => (item !== null && Math.hypot(PADS[i]!.x - me.x, PADS[i]!.z - me.z) < PAD_SIGHT ? [{ i, item }] : [])),
    dangers: [...s.mines.map((d) => ({ d, reach: MINE.trigger })), ...s.puddles.map((d) => ({ d, reach: SLICK.radius }))]
      .filter(({ d }) => d[5]).map(({ d, reach }) => ({ id: d[0], x: d[2], y: d[3], z: d[4], reach })),
    hunted: s.missiles.some((m) => m[7] === id),
  };
}

type Goal =
  | { kind: 'pad'; i: number }
  | { kind: 'car'; id: string }
  /** Jumping off a ramp, for the turbo and the fun of it. */
  | { kind: 'jump'; ramp: Slab }
  /** Getting away. */
  | { kind: 'away'; x: number; z: number };

const LOOSE = SLABS.filter((s) => s.kind === 'ramp');
const TUNNELS = SLABS.filter((s) => s.kind === 'roof');
/** The ramps up to each raised road. */
const WAYS_UP = new Map<Deck, Slab[]>(DECKS.map((d) => [d, LOOSE.filter((s) => {
  const [x, z] = [s.x + s.ux * s.hl, s.z + s.uz * s.hl];
  return s.y1 === d.y && Math.abs(Math.hypot(x, z) - (d.inner + d.outer) / 2) < 7 && Math.abs(angleTo(d.mid, Math.atan2(z, x))) < d.half + 0.1;
})]));

/** Where to steer to go up a ramp: round to its low end first, then up the middle of it. */
function upRamp(me: Spot, s: Slab): { x: number; z: number } {
  const dx = me.x - s.x;
  const dz = me.z - s.z;
  const l = dx * s.ux + dz * s.uz;
  const w = dz * s.ux - dx * s.uz;
  // Further back it can be further off to the side, and still line up on the way.
  const back = Math.max(0, -s.hl - l);
  const inLane = back < 34 && l < s.hl + 2 && Math.abs(w) < s.hw - 1 + back * 0.55;
  const to = inLane ? l + 13 : -s.hl - 15;
  return { x: s.x + s.ux * to, z: s.z + s.uz * to };
}

/** How to get to something in a tunnel: in through the nearer end, rather than over the top. */
function intoTunnel(me: Spot, s: Slab, to: Spot): { x: number; z: number } {
  const dx = me.x - s.x;
  const dz = me.z - s.z;
  const end = Math.sign(dx * s.ux + dz * s.uz) || 1;
  const out = Math.abs(dx * s.ux + dz * s.uz) - s.hl;
  const w = dz * s.ux - dx * s.uz;
  if (Math.abs(w) < s.hw - 1.5 + Math.max(0, out) * 0.5) return to;
  return { x: s.x + s.ux * end * (s.hl + 7), z: s.z + s.uz * end * (s.hl + 7) };
}

/** The raised road a spot is over or on, if there is one. */
const roadAt = (x: number, z: number): Deck | undefined => {
  const r = Math.hypot(x, z);
  return DECKS.find((d) => r > d.inner - 1.5 && r < d.outer + 1.5 && Math.abs(angleTo(d.mid, Math.atan2(z, x))) <= d.half + 0.02);
};

/** The next place to steer for on the way to a spot. Raised roads and tunnels need more than a straight line. */
export function wayTo(me: Spot, to: Spot): { x: number; z: number } {
  if (to.y < 4) {
    const tunnel = TUNNELS.find((s) => Math.hypot(to.x - s.x, to.z - s.z) < 4);
    return tunnel ? intoTunnel(me, tunnel, to) : to;
  }
  const r = Math.hypot(to.x, to.z);
  const a = Math.atan2(to.z, to.x);
  const deck = roadAt(to.x, to.z);
  if (!deck) return to;
  const mine = Math.atan2(me.z, me.x);
  const at = Math.hypot(me.x, me.z);
  if (me.y > deck.y - 1.5 && roadAt(me.x, me.z) === deck) {
    // Round the road.
    const left = angleTo(mine, a);
    if (Math.abs(left) * at < 12) return to;
    const next = mine + Math.sign(left) * (11 / at);
    const mid = (deck.inner + deck.outer) / 2;
    return { x: Math.cos(next) * mid, z: Math.sin(next) * mid };
  }
  let best: Slab | null = null;
  let least = Infinity;
  for (const s of WAYS_UP.get(deck)!) {
    const low = Math.hypot(me.x - s.x + s.ux * s.hl, me.z - s.z + s.uz * s.hl);
    const top = Math.abs(angleTo(Math.atan2(s.z + s.uz * s.hl, s.x + s.ux * s.hl), a)) * r;
    if (low + top >= least) continue;
    best = s;
    least = low + top;
  }
  return best ? upRamp(me, best) : to;
}

/** Whether nothing solid is between two cars. */
function sees(a: Spot, b: Spot): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  for (let at = 3; at < d - 2; at += 2) {
    const t = at / d;
    if (solidAt(a.x + (b.x - a.x) * t, a.y + 1 + (b.y - a.y) * t, a.z + (b.z - a.z) * t)) return false;
  }
  return true;
}

export class Bot {
  readonly id: string;
  private random: () => number;
  private t = 0;
  private goal: Goal | null = null;
  /** Seconds it's had this goal, and until it thinks again. */
  private held = 0;
  private rethink = 0;
  /** Pads it couldn't get to, and when it'll try again. */
  private skip = new Map<number, number>();
  private past: Rival[][] = [];
  private heading = 0;
  private stuck = 0;
  private reverse = 0;
  private reverseSteer = 1;
  private nextJump: number;
  private boosting = false;
  /** Seconds it's wanted to use its weapon, and since it last did. */
  private itching = 0;
  private sinceShot = 9;
  private had: WeaponId | null = null;
  private hadFor = 0;
  /** What makes this one different. */
  private sway: number;
  private phase: number;
  private react: number;
  private timid: number;
  private bold: number;
  private patience: number;
  /** Its own numbers from its level (see Skill). */
  private late: number;
  private miss: number;
  private loose: number;
  private settle: number;
  private eager: number;
  private chase: number;
  private level: Skill;
  private pack: Pack;
  /** How it's going about this chase: how far off it's steering, and whether it'll use turbo. */
  private off = 0;
  private rush = true;
  /** Cars it's given up on, and when it'll go for them again. */
  private leave = new Map<string, number>();
  /** How many times it's picked on a person, less how many times on a bot. */
  private onPeople = 0;
  /** What the clock said when it last saw each car wrecked. */
  private gone = new Map<string, number>();

  constructor(id: string, random: () => number = Math.random, level: Level = 'easy', pack = new Pack([id])) {
    this.id = id;
    this.random = random;
    this.level = LEVELS[level];
    this.pack = pack;
    // Good or bad at everything, so some bots are easier to beat than others.
    const knack = level === 'hard' ? 0 : random();
    const mine = ([best, worst]: Range) => (best === worst ? best : best + (worst - best) * knack);
    this.late = Math.round(mine(this.level.late) / DT);
    this.miss = mine(this.level.miss);
    this.loose = mine(this.level.loose);
    this.settle = mine(this.level.settle);
    this.eager = mine(this.level.turbo);
    this.chase = mine(this.level.chase);
    this.sway = 0.04 + random() * 0.06;
    this.phase = random() * 10;
    this.react = 0.15 + random() * 0.3 + mine(this.level.slow);
    this.timid = 28 + random() * 20;
    this.bold = 20 + random() * 35;
    this.patience = 5 + random() * 5;
    this.nextJump = 8 + random() * 12;
  }

  /** What it holds down this tick: steering, gas and the buttons, as a browser would send them. */
  think(state: State): [steer: number, gas: number, held: number] {
    const seen = look(state, this.id);
    for (const c of state.cars) if (c.wrecked > 0) this.gone.set(c.id, state.clock);
    if (!seen) {
      this.goal = null;
      this.pack.goFor(this.id, null);
      this.past = [];
      this.stuck = this.reverse = 0;
      return [0, 0, 0];
    }
    this.t += DT;
    const { me } = seen;
    this.past.push(seen.rivals);
    if (this.past.length > this.late) this.past.shift();
    const late = (this.past.length - 1) * DT;
    // Cars that have gone since are gone at once, as everyone can see them burst.
    const rivals = this.past[0]!.filter((r) => seen.rivals.some((o) => o.id === r.id))
      .map((r) => ({ ...r, x: r.x + r.vx * late, z: r.z + r.vz * late }));
    const now: Sight = { ...seen, rivals };

    this.choose(now, state.clock);
    const to = this.aim(now);
    const [dx, dz] = layFlat(tipOf(me), to.x - me.x, 0, to.z - me.z);
    const d = Math.hypot(dx, dz);
    // Nobody steers perfectly straight.
    // On top of a hump with the way on underneath: straight off it, rather than round and round.
    const above = d < 10 && me.y > 4 && !roadAt(me.x, me.z);
    const miss = this.goal?.kind === 'car' ? this.off * Math.min(1, d / 12) : 0;
    const want = (above ? me.yaw : Math.atan2(dx, dz) + miss) + Math.sin(this.t * 1.9 + this.phase) * this.sway;
    this.heading = this.around(now, want, d);
    const off = angleTo(me.yaw, this.heading);
    const speed = speedOf(me);

    let steer = clamp(-off * 2.4, -1, 1);
    let gas = 1;
    // Too close and too far round to make the turn: slow down for it.
    const road = this.goal?.kind === 'pad' && PADS[this.goal.i]!.y > 4 && me.y > 3 && !above && Math.hypot(me.x, me.z) > 18;
    // Raised roads have no rails.
    if (road) gas = speed > (Math.abs(off) > 0.3 ? 12 : 20) ? -0.7 : 1;
    else if (d < 20 && Math.abs(off) > 0.6 && speed > (d < 9 ? 6 : 13) && this.goal?.kind !== 'car') gas = -0.5;
    if (this.backOff(me)) {
      gas = -1;
      steer = this.reverseSteer;
    }
    const held = (this.turbo(now, d, off) ? HELD.turbo : 0) + (Math.abs(off) > 1 && speed > 18 && gas > 0 ? HELD.drift : 0) + (this.fire(now, state.clock) ? HELD.fire : 0);
    return [steer, gas, held];
  }

  // --- What to do ---

  private choose(s: Sight, clock: number): void {
    const { me, rivals } = s;
    this.held += DT;
    this.rethink -= DT;
    const g = this.goal;
    const done = !g || (g.kind === 'pad' && !this.wants(s, s.pads.find((p) => p.i === g.i)?.item)) || (g.kind === 'car' && !rivals.some((r) => r.id === g.id))
      || (g.kind === 'jump' && (me.air > 0.3 || this.held > 7)) || (g.kind === 'away' && (Math.hypot(g.x - me.x, g.z - me.z) < 15 || this.held > 4));
    if (g?.kind === 'car' && this.held > this.chase) {
      // Enough of that one.
      this.leave.set(g.id, this.t + GIVEN_UP);
    } else if (g?.kind === 'pad' && this.held > (PADS[g.i]!.y > 4 ? 14 : 9)) {
      // It can't get there, or keeps missing.
      this.skip.set(g.i, this.t + 8);
    } else if (!done && (this.rethink > 0 || g.kind === 'jump')) return;
    this.rethink = 0.5 + this.random() * 0.4;

    const next = this.pick(s, s.rivals.filter((r) => (this.leave.get(r.id) ?? 0) <= this.t && !this.spares(r, clock)));
    const same = g && next.kind === g.kind && (next.kind === 'pad' ? next.i === (g as { i: number }).i : next.kind === 'car' && next.id === (g as { id: string }).id);
    this.goal = next;
    this.pack.goFor(this.id, next.kind === 'car' ? next.id : null);
    if (same) return;
    this.held = 0;
    if (next.kind !== 'car') return;
    this.onPeople += this.pack.isBot(next.id) ? -1 : 1;
    if (this.eager < 1) this.rush = this.random() < this.eager;
    if (this.miss > 0) this.off = (this.random() * 2 - 1) * this.miss;
  }

  /**
   * Whether it should leave somebody be: a person who's just back, or has enough bots after them
   * already. One's enough for somebody badly hurt. Other bots are always fair game, and so is everybody on Hard.
   */
  private spares(r: Rival, clock: number): boolean {
    if (this.level.most === Infinity || this.pack.isBot(r.id)) return false;
    return (this.gone.get(r.id) ?? Infinity) - clock < this.level.room || this.pack.others(this.id, r.id) >= (r.smoke === 2 ? 1 : this.level.most);
  }

  private wants({ me }: Sight, item: PadItem | undefined): boolean {
    if (!item) return false;
    return item === 'repair' ? me.health < HEALTH - 15 : item === 'turbo' ? me.turbo < TURBO_ENOUGH - 30 : me.weapon === null;
  }

  /** What to do next. `fair` are the rivals it may go for. */
  private pick(s: Sight, fair: Rival[]): Goal {
    const { me, rivals } = s;
    const hurt = me.health < this.timid;
    /** How much driving it is to get there: further round and up on a road count as further. */
    const cost = (to: Spot) => {
      const [dx, dz] = [to.x - me.x, to.z - me.z];
      return Math.hypot(dx, dz) + Math.abs(angleTo(me.yaw, Math.atan2(dx, dz))) * 12 + (to.y > 4 && me.y < to.y - 3 && Math.hypot(to.x, to.z) < 115 ? 40 : 0);
    };
    let pad: { i: number; cost: number } | null = null;
    for (const { i, item } of s.pads) {
      if (!this.wants(s, item) || (this.skip.get(i) ?? 0) > this.t) continue;
      const at = PADS[i]!;
      let c = cost(at);
      if (item === 'repair') c -= (HEALTH - me.health) * (hurt ? 3 : 0.5);
      if (item === 'turbo') c += 15;
      // Somebody else is nearly there.
      if (rivals.some((r) => Math.hypot(r.x - at.x, r.z - at.z) < 14)) c += hurt ? 50 : 15;
      if (!pad || c < pad.cost) pad = { i, cost: c };
    }
    if (hurt) {
      const kit = s.pads.some((p) => p.i === pad?.i && p.item === 'repair');
      const near = rivals.toSorted((a, b) => cost(a) - cost(b))[0];
      // No kit in sight: keep away from everybody until there is one.
      if (!kit && near && Math.hypot(near.x - me.x, near.z - me.z) < 45) return this.runFrom(me, rivals);
      if (pad) return { kind: 'pad', i: pad.i };
    }

    let car: { id: string; cost: number } | null = null;
    // It picks on people no more often than on other bots, unless there's no other bot.
    const bots = this.level.most < Infinity && this.onPeople >= 0 && rivals.some((r) => this.pack.isBot(r.id));
    for (const r of fair) {
      if (bots && !this.pack.isBot(r.id) && !(this.goal?.kind === 'car' && this.goal.id === r.id)) continue;
      const c = cost(r) - r.smoke * 12 + (r.safe ? 40 : 0) - (this.goal?.kind === 'car' && this.goal.id === r.id ? 12 : 0);
      if (!car || c < car.cost) car = { id: r.id, cost: c };
    }
    if (this.t > this.nextJump) {
      this.nextJump = this.t + 12 + this.random() * 16;
      const ramp = LOOSE.map((r) => ({ r, c: cost({ x: r.x - r.ux * (r.hl + 8), y: 0, z: r.z - r.uz * (r.hl + 8) }) })).sort((a, b) => a.c - b.c)[0]!;
      if (ramp.c < 60) return { kind: 'jump', ramp: ramp.r };
    }
    // With something in hand it goes for somebody. Without, only if they're close, and it has the turbo for it.
    const ram = car && (me.weapon !== null || (car.cost < this.bold && me.turbo > 25) || !pad);
    if (pad && (!ram || (!me.weapon || pad.cost < 5) && pad.cost < car!.cost)) return { kind: 'pad', i: pad.i };
    if (car) return { kind: 'car', id: car.id };
    return pad ? { kind: 'pad', i: pad.i } : { kind: 'jump', ramp: LOOSE[Math.floor(this.random() * LOOSE.length)]! };
  }

  /** The way out of eight that's furthest from everybody. */
  private runFrom(me: Spot, rivals: Rival[]): Goal {
    let best = { x: 0, z: 0 };
    let far = -Infinity;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + this.phase;
      const [x, z] = [me.x + Math.sin(a) * 60, me.z + Math.cos(a) * 60];
      const score = Math.min(...rivals.map((r) => Math.hypot(r.x - x, r.z - z))) - Math.max(0, Math.hypot(x, z) - 130) * 2;
      if (score <= far) continue;
      best = { x, z };
      far = score;
    }
    return { kind: 'away', ...best };
  }

  // --- Driving ---

  private aim({ me, rivals }: Sight): { x: number; z: number } {
    const g = this.goal!;
    if (g.kind === 'pad') return wayTo(me, PADS[g.i]!);
    if (g.kind === 'jump') return upRamp(me, g.ramp);
    if (g.kind === 'away') return g;
    const r = rivals.find((o) => o.id === g.id)!;
    // Something to drop, and they're right behind: carry on, and let them follow.
    if ((me.weapon === 'mine' || me.weapon === 'slick') && this.hadFor < this.patience && Math.hypot(r.x - me.x, r.z - me.z) < 35
      && Math.abs(angleTo(me.yaw, Math.atan2(r.x - me.x, r.z - me.z))) > 1.7) return { x: me.x + Math.sin(me.yaw) * 30, z: me.z + Math.cos(me.yaw) * 30 };
    // Where they'll be by the time it gets there (or less far on, if it's misjudging it), and never up over the rim.
    const t = Math.min(1, Math.hypot(r.x - me.x, r.z - me.z) / 45) * 0.8 * (1 - Math.abs(this.off) * 3);
    const [x, z] = [r.x + r.vx * t, r.z + r.vz * t];
    const back = Math.min(1, 172 / Math.max(1, Math.hypot(x, z)));
    return wayTo(me, { x: x * back, y: r.y > 4 && groundAt(r.x, r.z, r.y).y > 4 ? r.y : 0, z: z * back });
  }

  /** The heading closest to the one it wants that isn't straight at a wall, or a mine it's noticed. */
  private around(s: Sight, want: number, d: number): number {
    const { me } = s;
    const far = Math.min(Math.max(14, Math.abs(speedOf(me)) * 0.8), d + 1);
    // It overlooks some.
    const dangers = s.dangers.filter((m) => (m.id * 7 + Math.floor(this.phase * 10)) % 10 < 7 && Math.hypot(m.x - me.x, m.z - me.z) < 45);
    let best = want;
    let least = Infinity;
    for (const turn of [0, 0.25, -0.25, 0.55, -0.55, 0.95, -0.95, 1.5, -1.5]) {
      const yaw = want + turn;
      const open = this.open(me, yaw, far, dangers);
      const c = Math.abs(turn) + (1 - open / far) * 3.2 + Math.abs(angleTo(this.heading, yaw)) * 0.12;
      if (c >= least) continue;
      best = yaw;
      least = c;
      if (turn === 0 && open >= far) break;
    }
    return best;
  }

  /** How far it could drive that way before it hit something, up to `far`. */
  private open(me: Spot, yaw: number, far: number, dangers: Sight['dangers']): number {
    let y = me.y;
    for (let at = 2; at <= far; at += 2) {
      const x = me.x + Math.sin(yaw) * at;
      const z = me.z + Math.cos(yaw) * at;
      y = groundAt(x, z, y).y;
      let hit = false;
      wallsAt(x, z, y, ({ by }) => { if (by > 0.25) hit = true; });
      if (hit || dangers.some((m) => Math.hypot(m.x - x, m.z - z) < m.reach + 0.8 && Math.abs(m.y - y) < 2)) return at - 2;
    }
    return far;
  }

  /** Going nowhere for a moment, such as nose to nose with somebody, it backs off and turns. */
  private backOff(me: CarView): boolean {
    if (this.reverse > 0) {
      this.reverse -= DT;
      return true;
    }
    const still = me.air === 0 && me.roof === 0 && Math.hypot(me.vx, me.vy, me.vz) < 5;
    this.stuck = still ? this.stuck + DT : 0;
    if (this.stuck < 0.8) return false;
    this.stuck = 0;
    this.reverse = 0.8;
    this.reverseSteer = this.random() < 0.5 ? 1 : -1;
    return true;
  }

  private turbo({ me, rivals, hunted }: Sight, d: number, off: number): boolean {
    const straight = Math.abs(off) < (this.boosting ? 0.5 : 0.22);
    const g = this.goal!;
    const chased = rivals.some((r) => Math.hypot(r.x - me.x, r.z - me.z) < 30);
    const on = straight && this.reverse <= 0 && (
      g.kind === 'car' ? this.rush && d < 75 && (this.boosting || me.turbo > 30)
        : g.kind === 'jump' ? d < 30 && me.turbo > 40
          : hunted || (me.health < this.timid && chased) || me.turbo > 95 || (this.boosting && me.turbo > 60));
    this.boosting = on;
    return on;
  }

  // --- Weapons ---

  private fire(s: Sight, clock: number): boolean {
    const { weapon } = s.me;
    this.sinceShot += DT;
    this.hadFor = weapon === this.had ? this.hadFor + DT : 0;
    this.had = weapon;
    if (!weapon || this.reverse > 0) return false;
    // It saves it for other bots and whoever it's going for, so it isn't used on people who are only passing.
    const after = this.goal?.kind === 'car' ? this.goal.id : null;
    const rivals = this.level.most === Infinity ? s.rivals : s.rivals.filter((r) => this.pack.isBot(r.id) || (r.id === after && !this.spares(r, clock)));
    const ready = this.hadFor >= this.settle && this.wantsToFire({ ...s, rivals }, weapon);
    this.itching = ready ? this.itching + DT : 0;
    // It takes a moment to notice, and leaves a gap between two of anything but lasers.
    if (this.itching < this.react || (weapon !== 'laser' && this.sinceShot < 0.7 + this.react * 2)) return false;
    this.sinceShot = 0;
    return true;
  }

  /** Whether now's a good time to use this. */
  private wantsToFire({ me, rivals }: Sight, weapon: WeaponId): boolean {
    const t = tipOf(me);
    /** Somebody this close, and no more than this far round from straight ahead (or behind). */
    const someone = (from: number, to: number, cone: number, back = false) => rivals.some((r) => {
      if (r.safe) return false;
      const [dx, dz] = layFlat(t, r.x - me.x, r.y - me.y, r.z - me.z);
      const d = Math.hypot(dx, dz);
      return d > from && d < to && Math.abs(angleTo(me.yaw + (back ? Math.PI : 0), Math.atan2(dx, dz))) < cone && sees(me, r);
    });
    switch (weapon) {
      case 'laser': return someone(0, 70, 0.11 * this.loose);
      case 'missile': return someone(12, MISSILE.range * 0.7, Math.min(MISSILE.cone, 0.35 * this.loose));
      case 'magnet': return someone(10, MAGNET.range * 0.8, Math.min(MAGNET.cone, 0.4 * this.loose));
      case 'blast': return rivals.some((r) => !r.safe && Math.hypot(r.x - me.x, r.y - me.y, r.z - me.z) < 13);
      // Behind it for whoever's following, or else by a pad, where somebody will come.
      case 'mine':
      case 'slick':
        return me.air === 0 && (someone(5, weapon === 'mine' ? 32 : 26, 0.5, true) || (this.hadFor > this.patience && PADS.some((p) => Math.hypot(p.x - me.x, p.z - me.z) < 6)));
    }
  }
}
