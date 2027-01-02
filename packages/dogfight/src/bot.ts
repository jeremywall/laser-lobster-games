import { angleTo, clamp, noseOf, TRICK } from './flight.ts';
import type { Trick } from './flight.ts';
import { aimFrom, angleBetween, gap, Gun, leadSpot, muzzleOf, spotOf, unit } from './guns.ts';
import type { Match } from './match.ts';
import { arrives, inSight } from './missiles.ts';
import { HELD } from './shared.ts';
import type { MissileView, PlaneView, State } from './shared.ts';
import { AIM_HELP, BOT, CLIMB, EDGE, HIT_SIZE, MISSILE, PLANE_SIZE, ROLL, TICK_MS, TURN } from './tuning.ts';
import { touching } from './world.ts';
import type { Obstacle, Spot, World } from './world.ts';

/**
 * Computer players. They read the same states a browser gets, a moment late, and only steer, press buttons and
 * shoot, through the same checks as everyone. They use what's on a player's screen: planes in view, the
 * radar, and the warnings. Each has its own skill, and they all aim loosely and get things wrong.
 */

/**
 * From 0 (clumsy) to 1 (sharp), spread out evenly, and shuffled so they aren't in order in the lobby. A few bots are all
 * nearer the middle.
 */
export const spreadSkills = (many: number): number[] =>
  Array.from({ length: many }, (_, i) => (many === 1 ? 0.5 : 0.5 + (((i * (many % 3 === 0 ? 5 : 3)) % many) / (many - 1) - 0.5) * Math.min(1, (many - 1) / 4)));

const TRICK_HELD: Record<Trick, number> = { [TRICK.none]: 0, [TRICK.left]: HELD.left, [TRICK.right]: HELD.right, [TRICK.loop]: HELD.loop };
const wayOf = (yaw: number, pitch: number): Spot => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
const yawOf = ([x, , z]: Spot): number => Math.atan2(x, z);
const wayTo = (a: Spot, b: Spot): Spot => unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) ?? [0, 0, 1];
/** How far to the side of a plane's nose somewhere is, seen from above, as the radar shows it. */
const offRadar = (p: PlaneView, to: { x: number; z: number }): number => Math.abs(angleTo(p.yaw, Math.atan2(to.x - p.x, to.z - p.z)));
const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Whether a plane looks like it's chasing somebody: close, and heading for them. */
const looksAfter = (p: PlaneView, it: PlaneView, within: number = BOT.behind): boolean => p !== it && p.out === 0 && flat(p, it) < within && offRadar(p, it) < BOT.pointed;

/** Where it wants to go. */
interface Want {
  yaw: number;
  pitch: number;
  boost?: boolean;
  brake?: boolean;
  trick?: Trick;
  /** Steers all the way, whatever `yaw` says: -1 or 1. */
  hard?: number;
}

/** Something it does for a while to get away from somebody behind it, or to leave a fight that's going nowhere. */
interface Escape { how: 'turn' | 'weave' | 'dash' | 'loop' | 'leave'; way: number; left: number; pitch: number }

/** What it means to do about a missile. `at` is how far off it'll be, in seconds. */
interface Plan { how: 'roll' | 'turn' | 'nothing'; at: number }

/** Ways round something in the way, smallest first: to the side, and up. */
const ROUND: readonly (readonly [side: number, up: number])[] = [
  [0.35, 0], [0, 0.45], [-0.35, 0], [0.7, 0.2], [-0.7, 0.2], [0, 0.9], [1.2, 0.2], [-1.2, 0.2], [1.2, 0.8], [-1.2, 0.8], [2, 0.5], [-2, 0.5],
];

export class Bot {
  readonly id: string;
  private readonly skill: number;
  private readonly random: () => number;
  private readonly world: World;
  private readonly middles: { o: Obstacle; x: number; z: number; reach: number }[];
  /** States it hasn't acted on yet, oldest first. */
  private seen: State[] = [];
  private gun = new Gun();
  /** Who it's after, for how long, and the seconds since it last had them in front of it. */
  private on: string | null = null;
  private onFor = 0;
  private lost = 0;
  private patience = 0;
  /** When it last stopped chasing each of the others, so it goes for somebody else next. */
  private had = new Map<string, number>();
  /** Until when it's leaving somebody be. */
  private spared = new Map<string, number>();
  private chooseIn = 0;
  private time = 0;
  /** How far off it's aiming, and where that's drifting to. */
  private off: [number, number] = [0, 0];
  private offTo: [number, number] = [0, 0];
  private offIn = 0;
  /** Seconds left of this burst, or until the next if it's under 0. */
  private burst = 0;
  /** Seconds it's been locked on, and how long it waits before it launches. */
  private locked = 0;
  private launchAfter = 0;
  private plans = new Map<number, Plan>();
  private escape: Escape | null = null;
  private chasedFor = 0;
  private escapeIn = 0;
  /** Seconds left of getting away to heal. */
  private fleeing = 0;
  private fled = false;
  private homing = false;
  /** Where it was when it last got anywhere, and how long ago that was. */
  private from: { x: number; z: number } = { x: 0, z: 0 };
  private stayed = 0;
  /** Seconds of hardly moving, up against something, and left of turning right round to get out of it. */
  private stuck = 0;
  private backing = 0;
  /** Which way it's leaving, when it is. */
  private leaving = 0;
  private roam = 0;
  /** Which way it last went round something, and the steering it's holding. */
  private side = 1;
  private steer = 0;
  private presses = 0;

  constructor(id: string, skill: number, world: World, random: () => number = Math.random) {
    this.id = id;
    this.skill = skill;
    this.world = world;
    this.random = random;
    this.middles = world.obstacles.map((o) => ({
      o, x: (o.a[0] + o.b[0]) / 2, z: (o.a[2] + o.b[2]) / 2, reach: o.r + Math.hypot(o.a[0] - o.b[0], o.a[2] - o.b[2]) / 2,
    }));
  }

  /** Who it's chasing now, for the tests. */
  get chasing(): string | null {
    return this.on;
  }

  /** Between how the clumsiest and the sharpest do it. */
  private by([clumsy, sharp]: readonly [number, number]): number {
    return clumsy + (sharp - clumsy) * this.skill;
  }

  /** A number somewhere between two. */
  private some([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.random();
  }

  /** Looks at the newest state and decides what to hold until the next. */
  think(now: State, match: Match): void {
    const dt = TICK_MS / 1000;
    this.time += dt;
    this.gun.pass(dt);
    this.seen.push(now);
    while (this.seen.length > 1 + Math.round(this.by(BOT.late) / dt)) this.seen.shift();
    const me = now.planes.find((p) => p.id === this.id);
    if (!me) return;
    if (now.phase !== 'play' || me.out > 0) {
      this.reset();
      match.steer(this.id, 0, 0, 0, 0);
      return;
    }
    // It knows what its own plane's doing, and sees everyone else a moment late.
    const old = this.seen[0]!;
    const others = old.planes.filter((p) => p.id !== this.id && p.out === 0).map((p) => this.ahead(p, (now.at - old.at) / 1000));
    this.aimLoosely(dt);
    this.moveOn(me, dt);
    const target = this.choose(me, others, dt);
    const want = this.goHome(me) ?? this.dodge(me, old.missiles) ?? this.getAway(me, others, dt) ?? this.flee(me, others, dt) ?? this.chase(me, target) ?? this.fly(me, dt);
    this.press(me, want, this.launches(me, others, old.missiles, dt), match, dt);
    this.shoot(me, others, now.at, match, dt);
  }

  private reset(): void {
    this.gun = new Gun();
    this.drop();
    this.escape = null;
    this.plans.clear();
    this.chasedFor = this.escapeIn = this.fleeing = this.burst = this.locked = this.steer = this.stayed = this.stuck = this.backing = 0;
    this.fled = this.homing = false;
  }

  /** Where somebody seen a moment ago will have got to, if they've just kept going. */
  private ahead(p: PlaneView, late: number): PlaneView {
    const nose = noseOf(p);
    return { ...p, x: p.x + nose[0] * p.speed * late, y: p.y + nose[1] * p.speed * late, z: p.z + nose[2] * p.speed * late };
  }

  private aimLoosely(dt: number): void {
    this.offIn -= dt;
    if (this.offIn <= 0) {
      this.offIn = this.some(BOT.offEvery);
      const one = () => (this.random() + this.random() + this.random() - 1.5) * 2 * this.by(BOT.off);
      this.offTo = [one(), one()];
    }
    const t = 1 - Math.exp(-5 * dt);
    this.off = [this.off[0] + (this.offTo[0] - this.off[0]) * t, this.off[1] + (this.offTo[1] - this.off[1]) * t];
  }

  // --- Who to go for ---

  private drop(): void {
    if (this.on) this.had.set(this.on, this.time);
    this.on = null;
  }

  /** Two planes can go round and round after each other all day. After a while it flies off and finds somebody else. */
  private moveOn(me: PlaneView, dt: number): void {
    this.stayed += dt;
    if (flat(me, this.from) > BOT.round) {
      this.from = { x: me.x, z: me.z };
      this.stayed = 0;
    }
    if (this.stayed < this.by(BOT.bored)) return;
    this.stayed = 0;
    this.drop();
    this.escape = { how: 'leave', way: this.side, left: this.some(BOT.leaves), pitch: clamp((75 - me.y) / 100, -0.3, 0.3) };
    // Mostly the way it's going, and a bit toward the middle.
    const home = Math.atan2(-me.x, -me.z);
    this.leaving = me.yaw + angleTo(me.yaw, home) * 0.3;
  }

  private choose(me: PlaneView, others: readonly PlaneView[], dt: number): PlaneView | null {
    const crowd = (it: PlaneView) => others.filter((o) => looksAfter(o, it, BOT.queues) && flat(o, it) < flat(me, it)).length;
    if (this.escape?.how === 'leave') return null;
    const now = others.find((o) => o.id === this.on);
    // Once they're down it leaves them be for a bit, so nobody's shot down again and again by the same bot.
    if (this.on && !now) this.spared.set(this.on, this.time + this.some(BOT.spares));
    if (now) {
      this.onFor += dt;
      const inFront = angleBetween(noseOf(me), wayTo(spotOf(me), spotOf(now))) < BOT.front && gap(spotOf(me), spotOf(now)) < BOT.reach;
      this.lost = inFront ? 0 : this.lost + dt;
      // Enough of them, they've got round behind it, or there's a queue.
      if (now.safe === 0 && this.onFor < this.patience && this.lost < this.by(BOT.gives) && crowd(now) < BOT.crowd) return now;
    }
    this.drop();
    this.chooseIn -= dt;
    if (this.chooseIn > 0 || this.escape) return null;
    this.chooseIn = this.some(BOT.chooses);
    const most = Math.max(1, ...others.map((o) => o.score));
    const cost = (it: PlaneView) => {
      const far = gap(spotOf(me), spotOf(it));
      const again = Math.max(0, 1 - (this.time - (this.had.get(it.id) ?? -Infinity)) / BOT.again);
      const edge = Math.hypot(it.x, it.z) > this.world.radius - EDGE.band ? 1 : 0;
      return far * (1 + angleBetween(noseOf(me), wayTo(spotOf(me), spotOf(it))) * 0.5) + (crowd(it) + again * 2 + edge) * BOT.shy + (1 - it.score / most) * BOT.easy + this.random() * BOT.whim;
    };
    // Anybody beating it is fair game.
    const spared = (it: PlaneView) => it.score <= me.score && this.time < (this.spared.get(it.id) ?? 0);
    // Somebody near, who's doing well, and who nobody's after.
    const best = others.filter((o) => o.safe === 0 && !spared(o) && gap(spotOf(me), spotOf(o)) < BOT.sees && crowd(o) < BOT.crowd)
      .map((it) => ({ it, cost: cost(it) })).sort((a, b) => a.cost - b.cost)[0]?.it;
    if (!best) return null;
    this.on = best.id;
    this.onFor = this.lost = 0;
    this.patience = this.some(BOT.patience);
    return best;
  }

  // --- Where to fly, most pressing first ---

  /** Away from the edge, well before it's turned back. */
  private goHome(me: PlaneView): Want | null {
    const out = Math.hypot(me.x, me.z);
    const line = this.world.radius - EDGE.band;
    this.homing = out > line || (this.homing && out > line - BOT.home);
    return this.homing ? { yaw: Math.atan2(-me.x, -me.z), pitch: 0 } : null;
  }

  /** The missile nearest to it, once it's been warned. */
  private dodge(me: PlaneView, missiles: readonly MissileView[]): Want | null {
    const coming = missiles.filter((m) => m.on === this.id && !m.lost).map((m) => ({ m, near: arrives(m, me) })).sort((a, b) => a.near - b.near)[0];
    if (!coming) {
      this.plans.clear();
      return null;
    }
    let plan = this.plans.get(coming.m.n);
    if (!plan) {
      const luck = this.random();
      const rolls = this.by(BOT.rolls);
      const turns = this.by(BOT.turns);
      plan = luck < rolls ? { how: 'roll', at: this.some(BOT.rollAt) } : luck < rolls + turns ? { how: 'turn', at: this.some(BOT.turnAt) } : { how: 'nothing', at: 0 };
      this.plans.set(coming.m.n, plan);
    }
    if (coming.near > plan.at) return null;
    const way = angleTo(me.yaw, Math.atan2(coming.m.spot[0] - me.x, coming.m.spot[2] - me.z)) > 0 ? -1 : 1;
    if (plan.how === 'turn') return { yaw: me.yaw, pitch: me.pitch, hard: way, brake: true };
    if (plan.how === 'nothing') return null;
    return { yaw: me.yaw, pitch: me.pitch, trick: way < 0 ? TRICK.left : TRICK.right };
  }

  /** Loops, turns, weaves or dashes off when somebody's behind it. */
  private getAway(me: PlaneView, others: readonly PlaneView[], dt: number): Want | null {
    const e = this.escape;
    if (e) {
      e.left -= dt;
      if (e.left > 0) {
        if (e.how === 'loop') return { yaw: me.yaw, pitch: 0, trick: me.trick === TRICK.none && me.rest === 0 ? TRICK.loop : TRICK.none };
        if (e.how === 'leave') return { yaw: this.leaving, pitch: e.pitch, boost: true };
        if (e.how === 'turn') return { yaw: me.yaw, pitch: e.pitch, hard: e.way, brake: true };
        if (e.how === 'weave') return { yaw: me.yaw, pitch: e.pitch, hard: Math.sin(e.left * 4) * e.way > 0 ? 1 : -1 };
        return { yaw: me.yaw + Math.sin(e.left * 2) * 0.5 * e.way, pitch: e.pitch, boost: true };
      }
      this.escape = null;
      this.escapeIn = this.some(BOT.escapeEvery);
    }
    this.escapeIn -= dt;
    // Behind it, and heading for it.
    const chaser = others.filter((o) => looksAfter(o, me) && offRadar(me, o) > 1.7).sort((a, b) => flat(a, me) - flat(b, me))[0];
    this.chasedFor = chaser ? this.chasedFor + dt : 0;
    if (!chaser || this.chasedFor < this.by(BOT.notices) || this.escapeIn > 0) return null;
    // About to hit somebody, it may risk it.
    if (this.on && this.random() > this.by(BOT.careful)) {
      this.escapeIn = 1.5;
      return null;
    }
    const luck = this.random();
    const how = flat(chaser, me) < BOT.loopNear && luck < 0.45 && me.y + 30 < this.world.ceiling ? 'loop' : luck < 0.7 ? 'turn' : luck < 0.85 || me.boost < 40 ? 'weave' : 'dash';
    // Toward whoever's behind, so they fly past.
    const way = angleTo(me.yaw, Math.atan2(chaser.x - me.x, chaser.z - me.z)) > 0 ? -1 : 1;
    // After a loop they're right in front. After anything else it looks round again.
    this.on = how === 'loop' ? chaser.id : null;
    this.onFor = this.lost = 0;
    this.patience = this.some(BOT.patience);
    this.escape = { how, way, left: how === 'loop' ? 0.3 : this.some(BOT.escapes), pitch: (this.random() - 0.4) * 0.7 };
    return this.getAway(me, others, 0);
  }

  /** Hurt, it heads away from everybody for a while. Once for each time it's hurt. */
  private flee(me: PlaneView, others: readonly PlaneView[], dt: number): Want | null {
    if (me.health > BOT.healed) this.fled = false;
    if (this.fleeing === 0 && !this.fled && me.health < this.by(BOT.hurt)) {
      this.fleeing = this.some(BOT.flees);
      this.fled = true;
    }
    this.fleeing = me.health > BOT.healed ? 0 : Math.max(0, this.fleeing - dt);
    if (this.fleeing === 0) return null;
    this.drop();
    // Away from whoever's near, more from the nearest, and not out to the edge.
    let [x, z] = [-me.x / this.world.radius, -me.z / this.world.radius];
    for (const o of others) {
      const far = Math.max(20, flat(o, me));
      if (far > 250) continue;
      x += ((me.x - o.x) / far) * (60 / far);
      z += ((me.z - o.z) / far) * (60 / far);
    }
    return { yaw: Math.atan2(x, z), pitch: clamp((70 - me.y) / 60, -0.4, 0.4), boost: me.boosting || me.boost > 60 };
  }

  private chase(me: PlaneView, it: PlaneView | null): Want | null {
    if (!it) return null;
    const from = spotOf(me);
    const to = spotOf(it);
    const far = gap(from, to);
    const way = wayTo(from, leadSpot(from, to, noseOf(it), it.speed) ?? to);
    const off = angleBetween(noseOf(me), way);
    // Too close, they're hard to stay behind: ease off to one side.
    const wide = far < BOT.close ? 0.5 * this.side : 0;
    return {
      yaw: yawOf(way) + this.off[0] + wide, pitch: Math.asin(way[1]) + this.off[1],
      boost: far > BOT.boosts && off < 0.6 && (me.boosting || me.boost > 45), brake: far < BOT.brakes || (off > 1 && far < 90),
    };
  }

  /** Nobody to chase: it heads for the middle, and wanders. */
  private fly(me: PlaneView, dt: number): Want {
    this.roam += dt;
    const out = Math.hypot(me.x, me.z) / this.world.radius;
    const wander = me.yaw + Math.sin(this.roam * 0.7) * 0.5;
    return { yaw: out > 0.45 ? Math.atan2(-me.x, -me.z) : wander, pitch: clamp((75 - me.y) / 70, -0.4, 0.4) };
  }

  // --- Hands ---

  private press(me: PlaneView, want: Want, launch: boolean, match: Match, dt: number): void {
    // Wedged in between things, there's no good way on, so it goes round one way until it's out.
    this.stuck = me.touch > 0 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    this.backing = Math.max(0, this.backing - dt);
    if (this.stuck > BOT.wedged) {
      this.stuck = 0;
      this.backing = BOT.backs;
      this.side = -this.side;
    }
    if (this.backing > 0) {
      // Up and over, if it can't turn round.
      if (me.touch > 0) this.backing = BOT.backs;
      match.steer(this.id, this.side, me.y < this.world.ceiling - 50 ? 1 : -1, HELD.brake, ++this.presses);
      return;
    }
    const hard = want.hard ?? 0;
    const [yaw, pitch, clear] = this.roundThings(me, hard ? me.yaw - hard * 1.5 : want.yaw, want.pitch, want.brake === true);
    // Hard means all the way, unless there's something there.
    const steer = clear && hard ? hard : clamp(-angleTo(me.yaw, yaw) * BOT.turnHard, -1, 1);
    this.steer += clamp(steer - this.steer, -BOT.hands * dt, BOT.hands * dt);
    let held = launch ? HELD.launch : 0;
    if (want.brake || !clear) held |= HELD.brake;
    else if (want.boost) held |= HELD.boost;
    if (want.trick && this.roomFor(me, want.trick)) held |= TRICK_HELD[want.trick];
    match.steer(this.id, this.steer, clamp(pitch / CLIMB.most, -1, 1), held, ++this.presses);
  }

  /** The way to fly to get where it wants without running into anything, and whether that's straight there. */
  private roundThings(me: PlaneView, yaw: number, pitch: number, brake: boolean): [yaw: number, pitch: number, clear: boolean] {
    const reach = me.speed * BOT.looks + 20;
    const near = this.middles.filter((m) => Math.hypot(m.x - me.x, m.z - me.z) < reach + m.reach).map((m) => m.o);
    const rate = TURN.rate * (brake ? TURN.brake : 1) * 0.85;
    let best = { yaw, pitch, far: this.clearFor(me, yaw, pitch, rate, near) };
    if (best.far >= BOT.looks) return [yaw, pitch, true];
    for (const [side, up] of ROUND) {
      const [y, p] = [yaw + side * this.side, clamp(Math.max(pitch, 0) + up, -1, CLIMB.most)];
      const far = this.clearFor(me, y, p, rate, near);
      if (far <= best.far + 0.05) continue;
      best = { yaw: y, pitch: p, far };
      if (side !== 0) this.side = Math.sign(side) * this.side;
      if (far >= BOT.looks) break;
    }
    return [best.yaw, best.pitch, false];
  }

  /** How many seconds it could fly, turning to go that way, before it ran into something. */
  private clearFor(me: PlaneView, yaw: number, pitch: number, rate: number, near: readonly Obstacle[]): number {
    const step = 0.1;
    let { x, y, z, yaw: a, pitch: up } = me;
    for (let t = step; t <= BOT.looks; t += step) {
      a += clamp(angleTo(a, yaw), -rate * step, rate * step);
      up += clamp(pitch - up, -CLIMB.level * step, CLIMB.level * step);
      const way = wayOf(a, up);
      x += way[0] * me.speed * step;
      y += way[1] * me.speed * step;
      z += way[2] * me.speed * step;
      const room = PLANE_SIZE + Math.min(BOT.room, t * 6);
      if (y < this.world.groundAt(x, z) + room || near.some((o) => touching(o, x, y, z, room))) return t;
    }
    return BOT.looks;
  }

  private roomFor(me: PlaneView, trick: Trick): boolean {
    if (trick === TRICK.loop) return true;
    const side = trick === TRICK.right ? -1 : 1;
    const ahead = me.speed * ROLL.lasts;
    const [x, z] = [me.x + Math.sin(me.yaw) * ahead + Math.cos(me.yaw) * side * ROLL.side, me.z + Math.cos(me.yaw) * ahead - Math.sin(me.yaw) * side * ROLL.side];
    return me.y > this.world.groundAt(x, z) + PLANE_SIZE + 1 && !this.world.obstacles.some((o) => touching(o, x, me.y, z, PLANE_SIZE + 1));
  }

  /** Whether to launch now: at who it's chasing, once it's been locked for a moment, and when it's worth one. */
  private launches(me: PlaneView, others: readonly PlaneView[], missiles: readonly MissileView[], dt: number): boolean {
    if (me.lock?.full !== 1) {
      this.locked = 0;
      this.launchAfter = this.some(BOT.launches) * (me.missiles === 1 ? 2 : 1);
      return false;
    }
    this.locked += dt;
    const it = others.find((o) => o.id === me.lock!.on);
    if (!it || it.id !== this.on || this.locked < this.launchAfter || missiles.some((m) => m.on === it.id && !m.lost)) return false;
    const far = gap(spotOf(me), spotOf(it));
    return far > BOT.launchNear && far / MISSILE.speed < MISSILE.lasts / 2;
  }

  /** Shoots, in bursts, when it looks about right. */
  private shoot(me: PlaneView, others: readonly PlaneView[], at: number, match: Match, dt: number): void {
    const from = muzzleOf(me);
    const nose = noseOf(me);
    const it = others.find((o) => o.id === this.on && o.safe === 0);
    const spot = it ? leadSpot(from, spotOf(it), noseOf(it), it.speed) : null;
    const far = spot ? gap(from, spot) : Infinity;
    const looksGood = it && spot && far < BOT.shoots && angleBetween(nose, wayTo(from, spot)) < this.by(BOT.loose) + Math.atan2(HIT_SIZE, far) && inSight(this.world, from, spotOf(it));
    this.burst -= dt;
    if (!looksGood || this.gun.heat > this.by(BOT.cools)) {
      if (this.burst > 0) this.burst = 0;
      return;
    }
    if (this.burst < -BOT.pause) this.burst = this.some(BOT.bursts);
    if (this.burst <= 0 || !this.gun.fire()) return;
    const { from: start, way } = aimFrom(me, others.filter((o) => o.safe === 0), AIM_HELP.other);
    match.shoot(this.id, [...start, ...way, at]);
  }
}
