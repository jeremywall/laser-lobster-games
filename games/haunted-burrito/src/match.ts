import {
  ceilingAt, ceilingIn, dealTroubles, downIn, dropAt, endOf, floorAt, floorIn, groundOf, hasCeiling, inSauce, isOpen, planBites, tiltAt, troubleAt, turnOf, wholeTube,
} from './burrito.ts';
import type { Plan, Tube } from './burrito.ts';
import { bump, canHopIn, isOut, keepIn, keepOutside, onGround, onSlime, pushFor, step, stepOutside, tether } from './physics.ts';
import type { Ball } from './physics.ts';
import { clamp, FILLINGS, FOODS, mealFor, TRICKS } from './shared.ts';
import type { Drop, FillingKind, Food, Phase, PlayerView, Side, State, Trick } from './shared.ts';
import { carryOn, reelIn, startTrick } from './tricks.ts';
import {
  ALL_READY_SECONDS, ARM_LENGTH, CHILL_SECONDS, CHILL_TIRES, CHILL_WAIT, CLIMB_SPEED, CLIMB_WAIT, DONE_SECONDS, EARLY_PRESS, FILLING_COUNT, FILLING_SIZE, FILLING_WEIGHT,
  FIRST_NUDGE_WAIT, FIRST_TRICK_WAIT, FLIP_GRIP, FLIP_SECONDS, GHOST_ROOM, GHOST_SPEED, GRAB_REACH, GRIP_BACK_SECONDS, GRIP_SECONDS, HALF_HEIGHT, HANG_NUDGE_SECONDS,
  HANG_SECONDS, HAUNT_POINTS, HAUNT_SECONDS, HOP_SPEED, LAND_BOUNCE, LAST_POINTS, LOOSE_SECONDS, MIN_GRIP, NUDGE_PAIR_SECONDS, NUDGE_REACH, NUDGE_SPEED,
  NUDGE_WAIT, OUTLAST_POINTS, PICK_SECONDS, QUIET_SECONDS, RADIUS, READY_SECONDS, RESCUE_REACH, ROUND_CHOICES, SAUCE_TIRES,
  SCORES_SECONDS, SHAKEN_SECONDS, SHAPES, SPILL_SHARE, SPILL_SPEED, STEPS, TICK_MS, TORTILLA_REACH, TRICK_WAITS, WIGGLE_SECONDS, WIGGLES,
} from './tuning.ts';

/** The rules, with no clock or network of their own, so the tests can drive them. */

export interface Person extends Ball {
  id: string;
  food: Food;
  ready: boolean;
  face: Side;
  mode: PlayerView['mode'];
  /** What they're pushing: right and down the screen, never longer than 1. */
  push: [number, number];
  /** Holding the grab button. */
  grab: boolean;
  /** They've pressed it since the last tick, so they grab whoever's in front of them too. */
  grabbed: boolean;
  /** They lost their grip, so they must let go of the button before grabbing again. */
  slipped: boolean;
  grip: number;
  stuck: boolean;
  /** Which side of the burrito they're gripping, and how far they are from it, so a squeeze takes them along. */
  hangsOn: { ceiling: boolean; off: number };
  holds: Person | null;
  /** Can't grab until then. */
  looseUntil: number;
  /** Can't be grabbed until then. */
  shakenUntil: number;
  /** When they last changed direction, while held. */
  wiggles: number[];
  hopAsked: number;
  /** Which end they're hanging from or on the floor by, when they drop, and when they can climb. */
  hangSide: Side;
  dropAt: number;
  climbAt: number;
  nudgeAt: number;
  /** When each ghost last nudged them, and last nudged or chilled them. */
  nudges: Map<string, number>;
  haunts: Map<string, number>;
  chilledUntil: number;
  /** The trick a raisin has this round, and whether anyone's seen it yet. */
  mystery: Trick;
  shown: boolean;
  /** When they can do their trick, or a ghost can chill someone. */
  trickAt: number;
  /** The trick they're in the middle of, and until when. */
  doing: Trick | null;
  doingUntil: number;
  /** What a cheese's stretched arm has hold of. */
  reel: { who: Person | null; x: number; y: number } | null;
  /** Where they last left some slime. */
  slimeAt: number;
  heardAt: number;
  seen: number;
  flung: number;
  spills: number;
  nudged: number;
  chills: number;
  slips: number;
  hops: number;
  pulls: number;
  shakes: number;
  tricks: number;
  score: number;
  outlasted: number;
  last: number;
  haunted: number;
}

export interface Filling extends Ball { n: number; kind: FillingKind }

/** A slippery patch that an avocado left behind. */
export interface Slime { n: number; owner: string; x: number; until: number }
/** A grain that looks just like the rice it came from. */
export interface Decoy extends Ball { n: number; owner: Person; face: Side; turnsAt: number; until: number }

export interface MatchOptions { rounds?: number; random?: () => number }

const round2 = (n: number) => Math.round(n * 100) / 100;
const LEVEL = 0.001;

export class Match {
  phase: Phase = 'pick';
  round = 1;
  readonly rounds: number;
  finished = false;
  /** When this tick was due, in ms since the game began. */
  madeAt = 0;
  /** Seconds since the game began. */
  now = 0;
  /** Seconds left in this phase, or since "go" during play. */
  clock = PICK_SECONDS;
  players: Person[];
  filling: Filling[] = [];
  slime: Slime[] = [];
  decoys: Decoy[] = [];
  /** For numbering slime and decoys. */
  made = 0;
  tube: Tube = wholeTube();
  plan: Plan;
  /** Which end the mouth is at. */
  mouth: Side = -1;
  /** Bites so far this round. */
  bites = 0;
  /** Players eaten so far this round, even if they've left since. */
  private eaten = 0;
  readonly random: () => number;

  constructor(ids: string[], { rounds = ROUND_CHOICES[0], random = Math.random }: MatchOptions = {}) {
    this.rounds = rounds;
    this.random = random;
    this.plan = planBites(-1);
    const foods = this.shuffle([...FOODS]);
    this.players = ids.map((id, i) => ({
      id, food: foods[i % foods.length]!, score: 0, flung: 0, spills: 0, nudged: 0, chills: 0, slips: 0, hops: 0, pulls: 0, shakes: 0, tricks: 0, seen: 0,
      heardAt: 0, push: [0, 0] as [number, number], grab: false, mystery: TRICKS[0] as Trick, ...this.fresh(),
    }));
    this.setUp();
  }

  find(id: string): Person | undefined {
    return this.players.find((p) => p.id === id);
  }

  get living(): Person[] {
    return this.players.filter((p) => p.mode !== 'ghost');
  }

  // --- What players ask for ---

  steer(id: string, x: number, y: number, grab: boolean, n: number): void {
    const p = this.find(id);
    if (!p) return;
    const long = Math.max(1, Math.hypot(x, y));
    p.push = [x / long, y / long];
    if (grab && !p.grab) p.grabbed = true;
    if (!grab) p.slipped = false;
    p.grab = grab;
    p.seen = n;
    p.heardAt = this.now;
    this.wiggle(p);
  }

  hop(id: string): void {
    const p = this.find(id);
    if (p) p.hopAsked = this.now;
  }

  pick(id: string, food: Food): void {
    const p = this.find(id);
    if (p && this.phase === 'pick') p.food = food;
  }

  setReady(id: string): void {
    const p = this.find(id);
    if (p && this.phase === 'pick') p.ready = true;
  }

  /** The trick someone has this round. */
  trickOf(p: Person): Trick {
    return p.food === 'raisin' ? p.mystery : p.food;
  }

  /** An ingredient does its trick, and a ghost chills whoever's closest. */
  trick(id: string): void {
    const p = this.find(id);
    if (this.phase !== 'play' || !p || this.now < p.trickAt - LEVEL) return;
    if (p.mode === 'ghost') this.chill(p);
    if (p.mode !== 'in') return;
    const kind = this.trickOf(p);
    Object.assign(p, { trickAt: this.now + TRICK_WAITS[kind], shown: true, tricks: p.tricks + 1 });
    startTrick(this, p, kind);
  }

  private chill(ghost: Person): void {
    const target = this.closest(ghost, NUDGE_REACH, this.living.filter((p) => p.mode !== 'hang'), turnOf(this.tube.trouble));
    if (!target) return;
    ghost.trickAt = this.now + CHILL_WAIT;
    if ('owner' in target) {
      this.popDecoy(target);
      return;
    }
    target.chilledUntil = this.now + CHILL_SECONDS;
    target.chills += 1;
    target.haunts.set(ghost.id, this.now);
  }

  /**
   * Whoever's closest of these, or a decoy, if it's fooled them. A ghost goes by the screen, so it needs
   * to know which way up everyone inside is.
   */
  private closest(from: { x: number; y: number }, reach: number, people: Person[], turn = 1): Person | Decoy | undefined {
    const far = (p: Ball & { mode?: Person['mode'] }) => Math.hypot(p.x - from.x, p.y * (p.mode === undefined || p.mode === 'in' ? turn : 1) - from.y);
    return [...people, ...this.decoys].filter((p) => far(p) <= reach).sort((a, b) => far(a) - far(b))[0];
  }

  /** A ghost nudges whoever's closest, away from itself. With nobody in reach it does nothing, and can try again. */
  nudge(id: string): void {
    const ghost = this.find(id);
    if (this.phase !== 'play' || ghost?.mode !== 'ghost' || this.now < ghost.nudgeAt) return;
    const target = this.closest(ghost, NUDGE_REACH, this.living, turnOf(this.tube.trouble));
    if (!target) return;
    ghost.nudgeAt = this.now + NUDGE_WAIT;
    if ('owner' in target) {
      this.popDecoy(target);
      return;
    }
    const away: Side = Math.abs(target.x - ghost.x) > 0.5 ? (target.x > ghost.x ? 1 : -1) : ghost.face;
    ghost.face = away;
    const helped = [...target.nudges].some(([other, at]) => other !== id && this.now - at <= NUDGE_PAIR_SECONDS);
    target.nudges.set(id, this.now);
    target.haunts.set(id, this.now);
    target.nudged += 1;
    if (target.mode === 'hang') {
      target.climbAt = Math.max(target.climbAt, this.now + HANG_NUDGE_SECONDS);
      return;
    }
    // One ghost can't shift someone who's holding on. Two together can.
    if (target.stuck || target.holds) {
      if (!helped) return;
      this.slip(target, LOOSE_SECONDS);
    }
    this.fling(target, away * NUDGE_SPEED[0], -NUDGE_SPEED[1]);
  }

  leave(id: string): void {
    const p = this.find(id);
    if (!p) return;
    this.release(p);
    this.players = this.players.filter((other) => other !== p);
    this.decoys = this.decoys.filter((d) => d.owner !== p);
    if (this.players.length < 2) {
      if (this.players.length === 0) this.finished = true;
      else if (this.phase !== 'done') this.show('done', DONE_SECONDS);
      return;
    }
    if (this.phase === 'play') this.checkOver([]);
  }

  /** The most points wins, and a tie is a shared win. */
  winnerIds(): string[] {
    if (this.players.length === 1) return [this.players[0]!.id];
    const best = Math.max(0, ...this.players.map((p) => p.score));
    return best > 0 ? this.players.filter((p) => p.score === best).map((p) => p.id) : [];
  }

  // --- Time passing ---

  tick(): void {
    const dt = TICK_MS / 1000;
    this.now += dt;
    if (this.phase === 'play') this.clock += dt;
    else this.clock = Math.max(0, this.clock - dt);
    for (const p of this.players) {
      if (this.now - p.heardAt > QUIET_SECONDS) {
        p.push = [0, 0];
        p.grab = false;
      }
    }

    if (this.phase === 'pick') {
      if (this.players.every((p) => p.ready)) this.clock = Math.min(this.clock, ALL_READY_SECONDS);
      if (this.clock <= LEVEL) this.show('ready', READY_SECONDS);
    } else if (this.phase === 'ready' && this.clock <= LEVEL) {
      this.show('play', 0);
    } else if (this.phase === 'scores' && this.clock <= LEVEL) {
      this.round += 1;
      this.setUp();
    } else if (this.phase === 'done' && this.clock <= LEVEL) {
      this.finished = true;
    }
    if (this.phase === 'pick' || this.finished) return;

    if (this.phase === 'play') {
      const { trouble, drop } = this.tube;
      this.tube.tilt = tiltAt(this.plan, this.clock);
      this.tube.trouble = troubleAt(this.plan, this.clock);
      this.tube.drop = dropAt(this.plan, this.clock);
      if (this.tube.trouble?.kind === 'flip' && this.tube.trouble.left === 0 && trouble && trouble.left > 0) this.shakeLoose();
      if (this.tube.drop?.stage === 'floor' && drop?.stage === 'fall') this.land();
      // The mouth goes round halfway through each turn.
      const turned = this.plan.turns.filter((t) => this.clock >= (t.at + t.ends) / 2).length;
      this.mouth = turned % 2 === 0 ? this.plan.first : this.plan.first === 1 ? -1 : 1;
    } else this.settle(dt);
    carryOn(this);
    this.hold(dt);
    this.move(dt);
    if (this.phase === 'play') this.eat();
  }

  private show(phase: Phase, clock: number): void {
    this.phase = phase;
    this.clock = clock;
    if (phase === 'play') for (const p of this.players) p.trickAt = this.now + FIRST_TRICK_WAIT;
  }

  /** Once the round's over, it comes to rest level and the right way up. */
  private settle(dt: number): void {
    const { tube } = this;
    tube.tilt *= 0.85;
    const force = tube.trouble?.kind === 'flip' ? tube.trouble.force - dt / FLIP_SECONDS : 0;
    tube.trouble = tube.trouble && force > 0 ? { ...tube.trouble, force, sway: 0 } : null;
    if (!tube.drop) return;
    tube.drop = null;
    for (const p of this.players) if (p.mode === 'floor') this.climb(p);
  }

  /** It's being turned over, and only a good grip holds. */
  private shakeLoose(): void {
    for (const p of this.players) if (p.mode === 'in' && (p.stuck || p.holds) && p.grip < FLIP_GRIP) this.slip(p);
  }

  /** Splat! It splits open. Some of whoever isn't holding on spill out, the ones nearest an end first. */
  private land(): void {
    const { tube, random } = this;
    const toEnd = (p: Person) => Math.min(p.x - tube.left, tube.right - p.x);
    const loose = this.players.filter((p) => p.mode === 'in' && !p.stuck).sort((a, b) => toEnd(a) - toEnd(b));
    loose.forEach((p, i) => {
      if (i < Math.ceil(loose.length * SPILL_SHARE)) {
        const side: Side = p.x - tube.left < tube.right - p.x ? -1 : 1;
        this.spill(p, side, SPILL_SPEED[0] + (SPILL_SPEED[1] - SPILL_SPEED[0]) * random(), -SPILL_SPEED[2]);
      } else this.fling(p, (random() - 0.5) * 12, -LAND_BOUNCE);
    });
    for (const p of this.players) if (p.mode === 'hang') this.spill(p, p.hangSide, 4, -4);
    for (const o of [...this.filling, ...this.decoys]) o.vy -= LAND_BOUNCE * (0.6 + random() * 0.6);
  }

  /** Out on the floor by this end, going this fast. */
  private spill(p: Person, side: Side, vx: number, vy: number): void {
    this.release(p);
    Object.assign(p, {
      mode: 'floor', hangSide: side, face: side === 1 ? -1 : 1, x: endOf(this.tube, side) + side * (RADIUS + 0.4), y: Math.min(p.y, groundOf(this.tube.meal) - RADIUS),
      vx: side * vx, vy, air: 1, give: 1, hopAsked: -Infinity, wiggles: [], doing: null, reel: null,
    });
    p.spills += 1;
  }

  /** A whole new burrito, taco or sub, with everyone in it. */
  private setUp(): void {
    this.show('pick', PICK_SECONDS);
    const meal = mealFor(this.round);
    const { half } = SHAPES[meal];
    this.tube = wholeTube(meal);
    this.plan = planBites(this.random() < 0.5 ? -1 : 1, dealTroubles(this.random, meal), meal);
    this.mouth = this.plan.first;
    this.bites = 0;
    this.eaten = 0;
    this.slime = [];
    this.decoys = [];
    const spots = this.shuffle(this.players.map((_, i) => i));
    const gap = Math.min(9, ((half - 4) * 2) / this.players.length);
    this.players.forEach((p, i) => {
      const x = (spots[i]! - (this.players.length - 1) / 2) * gap;
      // A different one from last time.
      const others = TRICKS.filter((t) => t !== p.mystery);
      const mystery = others[Math.floor(this.random() * others.length)]!;
      Object.assign(p, this.fresh(), { x, y: floorAt(x, meal) - RADIUS, face: x > 0 ? -1 : 1, mystery });
    });
    this.filling = Array.from({ length: FILLING_COUNT }, (_, n) => {
      const size = FILLING_SIZE[0] + this.random() * (FILLING_SIZE[1] - FILLING_SIZE[0]);
      const x = ((n + 0.2 + this.random() * 0.6) / FILLING_COUNT - 0.5) * (half - 3) * 2;
      return { n, kind: FILLINGS[n % FILLINGS.length]!, x, y: floorAt(x, meal) - size, vx: 0, vy: 0, size, give: 1 / FILLING_WEIGHT, air: 0 };
    });
  }

  private fresh() {
    return {
      ready: false, x: 0, y: 0, vx: 0, vy: 0, size: RADIUS, give: 1, air: 0, face: 1 as Side, mode: 'in' as PlayerView['mode'], grabbed: false,
      slipped: false, grip: 1, stuck: false, hangsOn: { ceiling: false, off: 0 }, holds: null, looseUntil: 0, shakenUntil: 0, wiggles: [], hopAsked: -Infinity, hangSide: 1 as Side,
      dropAt: 0, climbAt: 0, nudgeAt: 0, nudges: new Map<string, number>(), haunts: new Map<string, number>(), chilledUntil: 0,
      shown: false, trickAt: 0, doing: null, doingUntil: 0, reel: null, slimeAt: 0, outlasted: 0, last: 0, haunted: 0,
    };
  }

  private shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }

  // --- Holding on ---

  letGo(p: Person): void {
    p.stuck = false;
    p.holds = null;
  }

  /** They lose their grip, and can't grab again until they've let go of the button, or for this long. */
  slip(p: Person, seconds = 0): void {
    this.letGo(p);
    p.slips += 1;
    p.slipped = p.grab;
    p.looseUntil = Math.max(p.looseUntil, this.now + seconds);
  }

  /** Sends someone flying. Less than 0 is up, whichever way up the burrito is. */
  fling(p: Person, vx: number, vy: number): void {
    p.vx += vx;
    p.vy += vy * (p.mode === 'in' ? downIn(this.tube) : 1);
    p.flung += 1;
  }

  popDecoy(d: Decoy): void {
    this.decoys = this.decoys.filter((o) => o !== d);
  }

  /** Lets go of everyone, and makes everyone let go of them. */
  release(p: Person): void {
    this.letGo(p);
    this.freeFrom(p);
  }

  /** Makes everyone let go of them. */
  freeFrom(p: Person): void {
    for (const other of this.players) {
      if (other.holds === p) other.holds = null;
      if (other.reel?.who === p) other.reel = null;
    }
  }

  isHeld(p: Person): boolean {
    return this.players.some((other) => other.holds === p);
  }

  /** Counts quick turns left and right, which shake off anyone holding you. */
  private wiggle(p: Person): void {
    const way = Math.abs(p.push[0]) > 0.35 ? Math.sign(p.push[0]) : 0;
    if (p.mode !== 'in' || way === 0) return;
    const turned = way !== p.face;
    p.face = way as Side;
    if (!this.isHeld(p)) {
      p.wiggles = [];
      return;
    }
    if (!turned) return;
    p.wiggles = [...p.wiggles.filter((at) => this.now - at <= WIGGLE_SECONDS), this.now];
    if (p.wiggles.length < WIGGLES) return;
    this.freeFrom(p);
    p.wiggles = [];
    p.shakes += 1;
    p.shakenUntil = this.now + SHAKEN_SECONDS;
  }

  /** The nearest part of the tortilla to them is within arm's reach. */
  private canReachTortilla(p: Person): boolean {
    const reach = RADIUS + TORTILLA_REACH;
    const { meal } = this.tube;
    if (hasCeiling(this.tube) && p.y - ceilingAt(p.x, meal) <= reach) return true;
    if (floorAt(p.x, meal) - p.y <= reach && !onSlime(this.slime, p.id, p.x)) return true;
    return ([-1, 1] as const).some((side) => !isOpen(this.tube, side) && Math.abs(endOf(this.tube, side) - p.x) <= reach);
  }

  /** Whoever's closest and in front of them, or right above or below. */
  private inFront(p: Person): Person | null {
    const people = this.players.filter((o) => o !== p && o.mode === 'in' && this.now >= o.shakenUntil && (o.x - p.x) * p.face > -RADIUS / 2);
    const found = this.closest(p, RADIUS * 2 + GRAB_REACH, people);
    if (!found || !('owner' in found)) return found ?? null;
    // It's only a decoy, and it comes apart in their hands. Nobody's fooled by their own.
    if (found.owner !== p) this.popDecoy(found);
    return null;
  }

  private hold(dt: number): void {
    for (const p of this.players) {
      if (p.mode !== 'in') {
        p.grabbed = false;
        continue;
      }
      const holding = p.stuck || p.holds !== null;
      // Rolling and floating go on until they're done, or until you grab again.
      const away = p.doing === 'bean' || p.doing === 'lettuce';
      if (away && p.grabbed) p.doing = null;
      if (!p.grab) this.letGo(p);
      else if ((away && !p.grabbed) || p.reel?.who === null) this.letGo(p);
      else if (!p.slipped && this.now >= p.looseUntil && (holding || p.grip >= MIN_GRIP)) {
        // Pressing the button grabs someone too. Someone hanging or on the floor comes first, and is pulled in.
        const hanging = p.grabbed && this.players.find((o) => (o.mode === 'hang' || o.mode === 'floor') && Math.hypot(o.x - p.x, o.y - p.y * turnOf(this.tube.trouble)) <= RESCUE_REACH);
        if (hanging) {
          this.climb(hanging);
          hanging.pulls += 1;
        } else if (p.grabbed) p.holds = this.inFront(p);
        if (!p.stuck && this.canReachTortilla(p)) {
          p.stuck = true;
          const [below, above] = [floorIn(this.tube, p.x) - p.y, p.y - ceilingIn(this.tube, p.x)];
          p.hangsOn = hasCeiling(this.tube) && (above < below || onSlime(this.slime, p.id, p.x)) ? { ceiling: true, off: above } : { ceiling: false, off: below };
        }
      }
      // Somebody's slimed the floor they're holding.
      if (p.stuck && !p.hangsOn.ceiling && onSlime(this.slime, p.id, p.x)) this.slip(p);
      p.grabbed = false;
      if (p.stuck || p.holds) {
        const tires = (this.now < p.chilledUntil ? CHILL_TIRES : 1) * (inSauce(this.tube, p) ? SAUCE_TIRES : 1);
        p.grip = Math.max(0, p.grip - (dt * tires) / GRIP_SECONDS);
        if (p.grip === 0) this.slip(p);
      } else if (!inSauce(this.tube, p)) {
        p.grip = Math.min(1, p.grip + dt / GRIP_BACK_SECONDS);
      }
      if (p.stuck) {
        [p.vx, p.vy] = [0, 0];
        p.y = p.hangsOn.ceiling ? ceilingIn(this.tube, p.x) + p.hangsOn.off : floorIn(this.tube, p.x) - p.hangsOn.off;
      }
      p.give = p.stuck ? 0 : 1;
    }
  }

  // --- Moving about ---

  private move(dt: number): void {
    const people = this.players.filter((p) => p.mode === 'in');
    const down = downIn(this.tube);
    for (const p of people) {
      if (this.now - p.hopAsked > EARLY_PRESS || p.stuck || p.reel?.who === null || !onGround(p)) continue;
      p.hopAsked = -Infinity;
      p.vy = -HOP_SPEED * down;
      p.air = 1;
      p.hops += 1;
    }
    for (const p of this.players) {
      if (p.mode === 'ghost') this.float(p, dt);
      else if (p.mode === 'hang' && this.now - p.hopAsked <= Math.max(EARLY_PRESS, CLIMB_WAIT) && this.now >= p.climbAt) this.climb(p);
    }
    this.moveOutside(dt);

    for (const d of this.decoys) {
      if (this.now < d.turnsAt) continue;
      // They wander about, and hop, like people do.
      d.turnsAt = this.now + 0.3 + this.random() * 0.8;
      if (this.random() < 0.5) d.face = d.face === 1 ? -1 : 1;
      if (this.random() < 0.3 && onGround(d)) d.vy = -HOP_SPEED * down;
    }

    const balls: Ball[] = [...people, ...this.decoys, ...this.filling];
    for (let i = 0; i < STEPS; i++) {
      for (const p of people) {
        if (reelIn(this, p, dt / STEPS) || p.stuck) continue;
        step(p, pushFor(p.doing, p.push[0], p.face), this.tube, dt / STEPS, { doing: p.doing, slimed: down === 1 && onSlime(this.slime, p.id, p.x) });
      }
      for (const d of this.decoys) step(d, d.face * 0.8, this.tube, dt / STEPS);
      for (const f of this.filling) step(f, null, this.tube, dt / STEPS);
      balls.forEach((a, n) => { for (const b of balls.slice(n + 1)) bump(a, b, down); });
      for (const p of people) if (p.holds) tether(p, p.holds, RADIUS * 2 + ARM_LENGTH);
      for (const b of balls) if (b.give > 0) keepIn(b, this.tube);
    }
    for (const p of people) if (isOut(p, this.tube)) this.fallOut(p);
    this.decoys = this.decoys.filter((d) => !isOut(d, this.tube));
    // Filling that's dropped out of an open end is gone.
    this.filling = this.filling.filter((f) => Math.abs(f.y) < HALF_HEIGHT * 4);
  }

  /** Everyone who's spilled out runs back to the end, and hops in. */
  private moveOutside(dt: number): void {
    for (const p of this.players) {
      if (p.mode !== 'floor' || this.now - p.hopAsked > EARLY_PRESS) continue;
      if (canHopIn(p, this.tube, p.hangSide)) this.climb(p);
      else if (onGround(p)) {
        Object.assign(p, { hopAsked: -Infinity, vy: -HOP_SPEED, air: 1 });
        p.hops += 1;
      }
    }
    const people = this.players.filter((p) => p.mode === 'floor');
    for (let i = 0; i < STEPS; i++) {
      for (const p of people) if (Math.abs(p.push[0]) > 0.35) p.face = p.push[0] > 0 ? 1 : -1;
      for (const p of people) stepOutside(p, p.push[0], this.tube, p.hangSide, this.now < p.chilledUntil, dt / STEPS);
      people.forEach((a, n) => { for (const b of people.slice(n + 1)) bump(a, b); });
      for (const p of people) keepOutside(p, this.tube, p.hangSide);
    }
  }

  /** Ghosts go straight where they're pushed on the screen, however far the burrito's tipped. */
  private float(p: Person, dt: number): void {
    const [sin, cos] = [Math.sin(this.tube.tilt), Math.cos(this.tube.tilt)];
    const [x, y] = p.push;
    const speed = 1 - Math.exp(-8 * dt);
    p.vx += ((x * cos + y * sin) * GHOST_SPEED - p.vx) * speed;
    p.vy += ((y * cos - x * sin) * GHOST_SPEED - p.vy) * speed;
    p.x = clamp(p.x + p.vx * dt, this.tube.left - GHOST_ROOM[0], this.tube.right + GHOST_ROOM[0]);
    p.y = clamp(p.y + p.vy * dt, -GHOST_ROOM[1], GHOST_ROOM[1]);
    if (Math.abs(x) > 0.2) p.face = x > 0 ? 1 : -1;
  }

  /** Over the edge, holding on by the fingertips. */
  private fallOut(p: Person): void {
    const side: Side = p.x > (this.tube.left + this.tube.right) / 2 ? 1 : -1;
    // There's no edge to hang from while it's on the floor.
    if (this.tube.drop?.stage === 'floor') {
      this.spill(p, side, 6, -4);
      return;
    }
    this.release(p);
    const edge = endOf(this.tube, side);
    Object.assign(p, {
      mode: 'hang', hangSide: side, face: side === 1 ? -1 : 1, x: edge + side * RADIUS * 0.8, y: floorAt(edge, this.tube.meal) + RADIUS * 1.5, vx: 0, vy: 0,
      hopAsked: -Infinity, dropAt: this.now + HANG_SECONDS, climbAt: this.now + CLIMB_WAIT, wiggles: [], doing: null, reel: null,
    });
  }

  private climb(p: Person): void {
    const { hangSide: side } = p;
    // In through the split, if that end hasn't been bitten off yet.
    const x = endOf(this.tube, side) - side * RADIUS * (isOpen(this.tube, side) ? 0.6 : 1.8);
    const down = downIn(this.tube);
    const y = down === 1 ? floorIn(this.tube, x) - RADIUS - 2 : ceilingIn(this.tube, x) + RADIUS + 2;
    Object.assign(p, { mode: 'in', x, y, vx: -side * CLIMB_SPEED[0], vy: -CLIMB_SPEED[1] * down, air: 1, hopAsked: -Infinity });
  }

  // --- Being eaten ---

  private eat(): void {
    const gone = new Set(this.players.filter((p) => p.mode === 'hang' && this.now >= p.dropAt));
    // The eater's picked it up again, and left behind anyone who's still on the floor.
    if (this.tube.drop?.stage === 'pickup') for (const p of this.players) if (p.mode === 'floor') gone.add(p);
    const bite = this.plan.bites[this.bites];
    if (bite && this.clock >= bite.at - LEVEL) {
      this.bites += 1;
      for (const p of this.living) {
        const taken = p.mode === 'hang' ? p.hangSide === bite.side : bite.side === -1 ? p.x < bite.to : p.x > bite.from;
        // After the last bite there's nothing left to hang from.
        if (taken || bite.last) gone.add(p);
      }
      this.filling = this.filling.filter((f) => f.x < bite.from || f.x > bite.to);
      this.decoys = this.decoys.filter((d) => d.x < bite.from || d.x > bite.to);
      this.slime = this.slime.filter((s) => s.x < bite.from || s.x > bite.to);
      if (bite.side === -1) Object.assign(this.tube, { left: bite.to, leftOpen: true });
      else Object.assign(this.tube, { right: bite.from, rightOpen: true });
    }
    if (gone.size > 0) this.checkOver([...gone]);
  }

  /** `gone` were all eaten at the same moment. Then, if that leaves one or none, the round is over. */
  private checkOver(gone: Person[]): void {
    const before = this.eaten;
    for (const p of gone) {
      this.release(p);
      this.award(p, 'outlasted', before * OUTLAST_POINTS);
      this.decoys = this.decoys.filter((d) => d.owner !== p);
      for (const [id, at] of p.haunts) {
        const ghost = this.now - at <= HAUNT_SECONDS + LEVEL ? this.find(id) : undefined;
        if (ghost) this.award(ghost, 'haunted', HAUNT_POINTS);
      }
      // Ghosts go by the screen, whichever way up everyone else is.
      if (p.mode === 'in') p.y *= turnOf(this.tube.trouble);
      Object.assign(p, { mode: 'ghost', give: 1, vx: 0, vy: -6, nudgeAt: this.now + FIRST_NUDGE_WAIT, trickAt: this.now + FIRST_NUDGE_WAIT, stuck: false,
        holds: null, doing: null, reel: null });
    }
    this.eaten += gone.length;
    const left = this.living;
    if (left.length > 1) return;
    for (const p of left) this.award(p, 'outlasted', this.eaten * OUTLAST_POINTS);
    // Nobody left: whoever went together at the end shares being last.
    for (const p of left.length > 0 ? left : gone) this.award(p, 'last', LAST_POINTS);
    if (this.round >= this.rounds) this.show('done', DONE_SECONDS);
    else this.show('scores', SCORES_SECONDS);
  }

  private award(p: Person, why: 'outlasted' | 'last' | 'haunted', points: number): void {
    p[why] += points;
    p.score += points;
  }

  // --- What everyone sees ---

  view(): State {
    const { tube, plan } = this;
    const playing = this.phase === 'play';
    const next = plan.bites[this.bites];
    const bite = playing && next && this.clock >= next.warnAt ? next : null;
    const turn = playing && plan.turns.find((t) => this.clock >= t.at && this.clock < t.ends);
    const turning = turn ? (this.clock - turn.at) / (turn.ends - turn.at) : null;
    const drop = tube.drop && ({ stage: tube.drop.stage, left: round2(tube.drop.left) } satisfies Drop);
    return {
      phase: this.phase, meal: tube.meal, at: this.madeAt, clock: round2(this.clock), round: this.round, rounds: this.rounds,
      left: round2(tube.left), right: round2(tube.right), leftOpen: tube.leftOpen, rightOpen: tube.rightOpen, tilt: Math.round(tube.tilt * 1e4) / 1e4,
      mouth: this.mouth, turning: turning === null ? null : round2(turning), bites: this.bites,
      bite: bite && { side: bite.side, from: round2(bite.from), to: round2(bite.to), left: round2(Math.max(0, bite.at - this.clock)), last: bite.last },
      trouble: tube.trouble && { ...tube.trouble, x: round2(tube.trouble.x), left: round2(tube.trouble.left), force: round2(tube.trouble.force), sway: round2(tube.trouble.sway) }, drop,
      players: this.players.map((p) => ({
        id: p.id, food: p.food, ready: p.ready, x: round2(p.x), y: round2(p.y), vx: round2(p.vx), vy: round2(p.vy), face: p.face, air: round2(Math.min(1, p.air)),
        mode: p.mode, side: p.hangSide, grip: round2(p.grip), stuck: p.stuck, holds: p.holds?.id ?? null, hang: p.mode === 'hang' ? round2(Math.max(0, p.dropAt - this.now)) : 0,
        nudgeIn: p.mode === 'ghost' ? round2(Math.max(0, p.nudgeAt - this.now)) : 0,
        // Nobody's told which trick a raisin has until it's used.
        trick: p.food !== 'raisin' || p.shown ? this.trickOf(p) : null, trickIn: playing ? round2(Math.max(0, p.trickAt - this.now)) : 0, doing: p.doing,
        reels: p.reel?.who?.id ?? null, reel: p.reel && !p.reel.who ? [round2(p.reel.x), round2(p.reel.y)] as [number, number] : null,
        chill: p.mode === 'in' || p.mode === 'floor' ? round2(Math.max(0, p.chilledUntil - this.now)) : 0,
        flung: p.flung, spills: p.spills, nudged: p.nudged, chills: p.chills, slips: p.slips, hops: p.hops, pulls: p.pulls, shakes: p.shakes, tricks: p.tricks, score: p.score, outlasted: p.outlasted, last: p.last, haunted: p.haunted, seen: p.seen,
      })),
      filling: this.filling.map((f) => [f.n, f.kind, round2(f.x), round2(f.y), round2(f.size)]),
      slime: this.slime.map((s) => [s.n, s.owner, round2(s.x), round2(s.until - this.now)]),
      decoys: this.decoys.map((d) => [d.n, d.owner.id, round2(d.x), round2(d.y), d.face]),
    };
  }
}
