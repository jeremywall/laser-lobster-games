import { endsByWalking, stepWalk } from './physics.ts';
import { angleTo, distance, propSpots, pushOut, starts } from './room.ts';
import type { Spot } from './room.ts';
import { TICK_MS } from './shared.ts';
import type { Phase, State } from './shared.ts';
import { isRight, PROP_KINDS, propsFor, signs } from './signs.ts';
import type { Pose, PropKind, Sign } from './signs.ts';
import {
  BURST, DAY_CHOICES, DAY_LEVELS, DAY_SECONDS, DROP_FAR, EARLY_PRESS, FIRST_READY_SECONDS, GRAB_REACH, INPUT_LASTS, OVER_SECONDS,
  PEANUT_LASTS, PICK_REACH, PLAYER_RADIUS, PROP_CLEAR, PROP_RADIUS, propCount, PUT_DOWN, READY_SECONDS, RIGHT_SECONDS,
  SAFE_SECONDS, SCORES_SECONDS, SHOVE_FACING, SHOVE_REACH, SHOVE_SLOWS, SHOVE_SPEED, SHOVE_SPILLS, SHOVE_WAIT, SIGN_GAP,
  SIGN_SECONDS, SPILL_FAR, SPILL_SECONDS, STUN_SECONDS, THROW_FAR, THROW_SECONDS, TRICKLE_EVERY,
} from './tuning.ts';

const DT = TICK_MS / 1000;
/** Ticks add up with tiny errors, so times are compared with a little slack. */
const TINY = 1e-6;
/** The animals throw from just outside the glass. */
const CROWD_Z = 5.2;

export interface Person {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Sliding from a shove, in meters a second. */
  vx: number;
  vz: number;
  /** Which starting spot is theirs on the first day. */
  seat: number;
  move: [number, number];
  moveUntil: number;
  pose: Pose | null;
  /** How long they've been doing what the sign says, in seconds, and whether that's long enough. */
  rightFor: number;
  doing: boolean;
  /** When their next peanut of the trickle is thrown. */
  trickleAt: number;
  /** When they last pressed shove and it hasn't happened yet. */
  pressedAt: number;
  /** When they can shove again. */
  readyAt: number;
  stunUntil: number;
  safeUntil: number;
  shoves: number;
  shoved: number;
  firsts: number;
  score: number;
  today: number;
  seen: number;
}

export interface Prop extends Spot { id: number; kind: PropKind; by: string | null }
export interface Peanut extends Spot { id: number; fromX: number; fromZ: number; thrownAt: number; landsAt: number; goneAt: number }

export interface MatchOptions {
  days?: number;
  random?: () => number;
}

const round = (n: number, by = 100) => Math.round(n * by) / by;

export class Match {
  phase: Phase = 'ready';
  players: Person[];
  props: Prop[] = [];
  peanuts: Peanut[] = [];
  day = 0;
  readonly days: number;
  /** The sign that's up, and when it comes down. */
  sign: Sign | null = null;
  signEnds = 0;
  nextSignAt = 0;
  /** Someone has already been first to do this sign. */
  firstDone = false;
  winners: string[] = [];
  now = 0;
  /** When this tick was due, in ms since the game began. Set by the server; tests leave it at 0. */
  madeAt = 0;
  finished = false;
  phaseEnds = 0;

  private readonly random: () => number;
  /** The signs that haven't been up yet this game. */
  private unused: Sign[] = [...signs];
  private lastId = 0;

  constructor(ids: string[], { days = DAY_CHOICES[0], random = Math.random }: MatchOptions = {}) {
    this.days = days;
    this.random = random;
    this.players = ids.map((id, i): Person => ({
      id, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, seat: i, move: [0, 0], moveUntil: 0, pose: null, rightFor: 0, doing: false, trickleAt: 0,
      pressedAt: -Infinity, readyAt: 0, stunUntil: 0, safeUntil: 0, shoves: 0, shoved: 0, firsts: 0, score: 0, today: 0, seen: 0,
    }));
    this.startDay();
  }

  private between([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.random();
  }

  // --- What players can do ---

  steer(id: string, x: number, z: number, n: number): void {
    const p = this.find(id);
    if (!p) return;
    p.seen = n;
    const shrink = Math.max(1, Math.hypot(x, z));
    p.move = [x / shrink, z / shrink];
    p.moveUntil = this.now + INPUT_LASTS;
  }

  /** Strikes a pose, or stops with null. Whatever they were walking toward, they stop for it, except to jump. */
  pose(id: string, pose: Pose | null): void {
    const p = this.able(id);
    if (!p) return;
    p.pose = pose;
    if (endsByWalking(pose)) p.move = [0, 0];
  }

  /** Puts down what they're holding, or else picks up the nearest prop, favoring one the sign asks for. */
  grab(id: string): void {
    const p = this.able(id);
    if (!p) return;
    const mine = this.heldBy(p);
    if (mine) {
      this.putDown(mine, { x: p.x + Math.sin(p.yaw) * PUT_DOWN, z: p.z + Math.cos(p.yaw) * PUT_DOWN });
      return;
    }
    const wanted = this.sign ? propsFor(this.sign) : [];
    const rank = (prop: Prop) => distance(prop, p) - (wanted.includes(prop.kind) ? GRAB_REACH : 0);
    const inReach = this.props.filter((prop) => prop.by === null && distance(prop, p) <= GRAB_REACH);
    if (inReach.length === 0) return;
    const prop = inReach.reduce((best, other) => (rank(other) < rank(best) ? other : best));
    prop.by = p.id;
    prop.x = p.x;
    prop.z = p.z;
  }

  /** Asks for a shove, which happens on the next tick they can. */
  shove(id: string): void {
    const p = this.able(id);
    if (p) p.pressedAt = this.now;
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    const prop = this.heldBy(p);
    if (prop) this.putDown(prop, p);
    this.players = this.players.filter((other) => other !== p);
    if (this.phase !== 'over' && this.players.length < 2) this.endGame();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  heldBy(p: Person): Prop | undefined {
    return this.props.find((prop) => prop.by === p.id);
  }

  /** Someone who can do things just now: it's daytime, and they haven't just been shoved. */
  private able(id: string): Person | undefined {
    const p = this.find(id);
    return p && this.phase === 'play' && !this.isStunned(p) ? p : undefined;
  }

  isStunned(p: Person): boolean {
    return p.stunUntil > this.now + TINY;
  }
  isSafe(p: Person): boolean {
    return p.safeUntil > this.now + TINY;
  }

  private putDown(prop: Prop, at: Spot): void {
    prop.by = null;
    prop.x = at.x;
    prop.z = at.z;
    pushOut(prop, PROP_RADIUS);
  }

  // --- Days ---

  private startDay(): void {
    this.day++;
    this.phase = 'ready';
    this.phaseEnds = this.now + (this.day === 1 ? FIRST_READY_SECONDS : READY_SECONDS);
    this.sign = null;
    this.peanuts = [];
    this.props = [];
    for (const p of this.players) {
      Object.assign(p, starts[(p.seat + this.day - 1) % starts.length]!, {
        yaw: 0, vx: 0, vz: 0, move: [0, 0], moveUntil: 0, pose: null, rightFor: 0, doing: false,
        pressedAt: -Infinity, readyAt: 0, stunUntil: 0, safeUntil: 0, today: 0,
      });
    }
    for (const kind of PROP_KINDS) this.addProp(kind);
  }

  private endDay(): void {
    if (this.day >= this.days) {
      this.endGame();
      return;
    }
    this.phase = 'scores';
    this.phaseEnds = this.now + SCORES_SECONDS;
    this.settle();
  }

  private endGame(): void {
    this.phase = 'over';
    this.phaseEnds = this.now + OVER_SECONDS;
    this.settle();
    const best = Math.max(...this.players.map((p) => p.score));
    this.winners = this.players.filter((p) => p.score === best).map((p) => p.id);
  }

  /** Everybody stops where they are, and any peanuts left are swept up. */
  private settle(): void {
    this.endSign();
    this.peanuts = [];
    for (const p of this.players) {
      Object.assign(p, { move: [0, 0], vx: 0, vz: 0, pose: null, stunUntil: 0, safeUntil: 0, pressedAt: -Infinity });
    }
  }

  // --- Signs and props ---

  private changeSigns(): void {
    if (this.sign) {
      if (this.now >= this.signEnds - TINY) {
        this.endSign();
        this.nextSignAt = this.now + SIGN_GAP;
      }
    } else if (this.now >= this.nextSignAt - TINY && this.phaseEnds - this.now >= SIGN_SECONDS - TINY) {
      const next = this.pickSign();
      if (next) this.startSign(next);
    }
  }

  /** One that hasn't been up this game, from today's level. */
  private pickSign(): Sign | undefined {
    const level = (DAY_LEVELS[this.days] ?? [])[this.day - 1] ?? 3;
    const today = this.unused.filter((s) => s.level === level);
    const from = today.length > 0 ? today : this.unused;
    return from[Math.floor(this.random() * from.length)];
  }

  startSign(sign: Sign): void {
    this.unused = this.unused.filter((s) => s !== sign);
    this.sign = sign;
    this.signEnds = this.now + SIGN_SECONDS;
    this.firstDone = false;
    const needed = propsFor(sign);
    for (const kind of PROP_KINDS) {
      const want = needed.includes(kind) ? propCount(this.players.length) : 1;
      const have = this.props.filter((p) => p.kind === kind);
      for (let n = have.length; n < want; n++) this.addProp(kind);
      // Tidy up the extras from an earlier sign, but never out of anyone's hands.
      const extra = have.filter((p) => p.by === null).slice(0, Math.max(0, have.length - want));
      this.props = this.props.filter((p) => !extra.includes(p));
    }
  }

  private endSign(): void {
    this.sign = null;
    for (const p of this.players) {
      p.rightFor = 0;
      p.doing = false;
    }
  }

  /** Puts a new prop on a random free spot, away from everyone if there is one. */
  private addProp(kind: PropKind): void {
    const free = propSpots.filter((s) => this.props.every((p) => p.by !== null || distance(p, s) > PROP_RADIUS * 2));
    const clear = free.filter((s) => this.players.every((p) => distance(p, s) >= PROP_CLEAR));
    const from = clear.length > 0 ? clear : free.length > 0 ? free : propSpots;
    this.props.push({ id: ++this.lastId, kind, by: null, ...from[Math.floor(this.random() * from.length)]! });
  }

  // --- Every tick ---

  tick(): void {
    this.now += DT;
    if (this.phase === 'play') {
      this.changeSigns();
      for (const p of this.players) this.walk(p);
      this.keepApart();
      this.landShoves();
      this.carry();
      this.judge();
      this.pickUp();
    }
    if (this.now < this.phaseEnds - TINY) return;
    if (this.phase === 'ready') {
      this.phase = 'play';
      this.phaseEnds = this.now + DAY_SECONDS;
      this.nextSignAt = this.now + SIGN_GAP;
    } else if (this.phase === 'play') {
      this.endDay();
    } else if (this.phase === 'scores') {
      this.startDay();
    } else {
      this.finished = true;
    }
  }

  private walk(p: Person): void {
    p.x += p.vx * DT;
    p.z += p.vz * DT;
    const slow = Math.exp(-SHOVE_SLOWS * DT);
    p.vx *= slow;
    p.vz *= slow;
    if (this.isStunned(p)) {
      pushOut(p);
      return;
    }
    const [dx, dz] = p.moveUntil > this.now ? p.move : [0, 0];
    if ((dx || dz) && endsByWalking(p.pose)) p.pose = null;
    stepWalk(p, dx, dz, DT, p.pose);
  }

  /** Stops people standing inside each other. */
  private keepApart(): void {
    for (const p of this.players) {
      for (const other of this.players) {
        if (p === other) continue;
        const far = distance(p, other);
        if (far >= PLAYER_RADIUS * 2) continue;
        const push = (PLAYER_RADIUS * 2 - far) / 2;
        const [nx, nz] = far > 0.01 ? [(other.x - p.x) / far, (other.z - p.z) / far] : [1, 0];
        p.x -= nx * push;
        p.z -= nz * push;
        other.x += nx * push;
        other.z += nz * push;
        pushOut(p);
        pushOut(other);
      }
    }
  }

  /** Works out every shove happening now before anyone is knocked back, so two people can shove each other. */
  private landShoves(): void {
    const hits: [Person, Person][] = [];
    for (const p of this.players) {
      if (this.isStunned(p) || p.readyAt > this.now + TINY || this.now - p.pressedAt > EARLY_PRESS + DT + TINY) continue;
      p.pressedAt = -Infinity;
      p.readyAt = this.now + SHOVE_WAIT;
      p.shoves++;
      // Lunging at someone gets you up.
      if (endsByWalking(p.pose)) p.pose = null;
      const rivals = this.players.filter((rival) => rival !== p && this.canShove(p, rival));
      if (rivals.length > 0) hits.push([p, rivals.reduce((a, b) => (distance(b, p) < distance(a, p) ? b : a))]);
    }
    const done = new Set<Person>();
    for (const [p, rival] of hits) {
      if (done.has(rival)) continue;
      done.add(rival);
      this.knock(p, rival);
    }
  }

  private canShove(p: Person, rival: Person): boolean {
    const far = distance(p, rival);
    if (this.isSafe(rival) || far > SHOVE_REACH) return false;
    return Math.cos(angleTo(p.yaw, Math.atan2(rival.x - p.x, rival.z - p.z))) >= SHOVE_FACING;
  }

  private knock(p: Person, rival: Person): void {
    const way = Math.atan2(rival.x - p.x, rival.z - p.z);
    rival.vx = Math.sin(way) * SHOVE_SPEED;
    rival.vz = Math.cos(way) * SHOVE_SPEED;
    rival.stunUntil = this.now + STUN_SECONDS;
    rival.safeUntil = rival.stunUntil + SAFE_SECONDS;
    rival.pose = null;
    rival.pressedAt = -Infinity;
    rival.move = [0, 0];
    rival.shoved++;
    const prop = this.heldBy(rival);
    if (prop) this.putDown(prop, this.near(rival, DROP_FAR));
    const spill = Math.min(SHOVE_SPILLS, rival.today);
    rival.score -= spill;
    rival.today -= spill;
    for (let i = 0; i < spill; i++) this.throwPeanut(this.near(rival, SPILL_FAR), rival, SPILL_SECONDS);
  }

  /** A random spot this far from someone. */
  private near(at: Spot, far: readonly [number, number]): Spot {
    const turn = this.random() * Math.PI * 2;
    const out = this.between(far);
    return { x: at.x + Math.sin(turn) * out, z: at.z + Math.cos(turn) * out };
  }

  private carry(): void {
    for (const prop of this.props) {
      const by = prop.by === null ? undefined : this.find(prop.by);
      if (!by) continue;
      prop.x = by.x;
      prop.z = by.z;
    }
  }

  /** Who's doing what the sign says, and the peanuts that earns. */
  private judge(): void {
    const { sign } = this;
    if (!sign) return;
    const started: Person[] = [];
    for (const p of this.players) {
      p.rightFor = !this.isStunned(p) && isRight(sign, p, this.props) ? p.rightFor + DT : 0;
      const doing = p.rightFor >= RIGHT_SECONDS - TINY;
      if (doing && !p.doing) {
        started.push(p);
        p.trickleAt = this.now + TRICKLE_EVERY;
      } else if (doing && this.now >= p.trickleAt - TINY) {
        this.feed(p);
        p.trickleAt += TRICKLE_EVERY;
      }
      p.doing = doing;
    }
    // Two people who get there on the same tick were both first.
    if (this.firstDone || started.length === 0) return;
    this.firstDone = true;
    for (const p of started) {
      p.firsts++;
      for (let i = 0; i < BURST; i++) this.feed(p);
    }
  }

  /** An animal throws a peanut near someone. */
  private feed(p: Person): void {
    const from = { x: p.x * 0.6 + this.between([-2, 2]), z: CROWD_Z };
    this.throwPeanut(this.near(p, THROW_FAR), from, THROW_SECONDS);
  }

  private throwPeanut(to: Spot, from: Spot, inAir: number): void {
    const at = { ...to };
    pushOut(at, PROP_RADIUS);
    const landsAt = this.now + inAir;
    this.peanuts.push({
      id: ++this.lastId, x: at.x, z: at.z, fromX: from.x, fromZ: from.z, thrownAt: this.now, landsAt, goneAt: landsAt + PEANUT_LASTS,
    });
  }

  private pickUp(): void {
    this.peanuts = this.peanuts.filter((nut) => {
      if (this.now < nut.landsAt - TINY) return true;
      if (this.now >= nut.goneAt - TINY) return false;
      const takers = this.players.filter((p) => !this.isStunned(p) && distance(p, nut) <= PICK_REACH);
      if (takers.length === 0) return true;
      // If two people get there together, it's the nearer one's.
      const taker = takers.reduce((a, b) => (distance(b, nut) < distance(a, nut) ? b : a));
      taker.score++;
      taker.today++;
      return false;
    });
  }

  /** Everyone sees the same thing. */
  view(): State {
    /** A time on the clock browsers use. */
    const stamp = (time: number) => Math.round(this.madeAt + (time - this.now) * 1000);
    return {
      phase: this.phase,
      at: Math.round(this.madeAt),
      day: this.day,
      days: this.days,
      clock: round(Math.max(0, this.phaseEnds - this.now)),
      sign: this.sign && { id: this.sign.id, left: round(Math.max(0, this.signEnds - this.now)) },
      players: this.players.map((p) => ({
        id: p.id,
        x: round(p.x),
        z: round(p.z),
        yaw: round(angleTo(0, p.yaw)),
        pose: p.pose,
        doing: p.doing,
        wait: round(Math.max(0, p.readyAt - this.now)),
        stunned: this.isStunned(p),
        safe: this.isSafe(p),
        shoves: p.shoves,
        shoved: p.shoved,
        firsts: p.firsts,
        score: p.score,
        today: p.today,
        seen: p.seen,
      })),
      props: this.props.map((p) => ({ id: p.id, kind: p.kind, x: round(p.x), z: round(p.z), by: p.by })),
      peanuts: this.peanuts.map((n) => ({
        id: n.id, x: round(n.x), z: round(n.z), fromX: round(n.fromX), fromZ: round(n.fromZ),
        thrownAt: stamp(n.thrownAt), landsAt: stamp(n.landsAt), goneAt: stamp(n.goneAt),
      })),
      winners: this.winners,
    };
  }
}
