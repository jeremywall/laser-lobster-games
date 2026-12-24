import { awardsFor } from './awards.ts';
import type { Award } from './awards.ts';
import { boxesIn, openBox, placeBoxes, takes } from './boxes.ts';
import type { BoostKind, Box, BoxGroup } from './boxes.ts';
import { COURSES } from './courses.ts';
import type { Course } from './courses.ts';
import { autoDrive } from './driver.ts';
import { outfitFor } from './garage.ts';
import type { Outfit } from './garage.ts';
import { fromSpot, groundFor, inPond, LAST_AGE, noHistory, safeSpot, youngSpots } from './history.ts';
import type { Ground } from './history.ts';
import { itemFor, THINGS } from './items.ts';
import type { Harm, ItemKind, Thing, ThingKind } from './items.ts';
import { Lawn } from './lawn.ts';
import { clamp, collide, HURTS, knock, newBody, stepMower } from './physics.ts';
import type { Body, Drive } from './physics.ts';
import type { LawnView, MowerView, Result, State } from './shared.ts';
import {
  BABY_SECONDS, BAG_FULL, BAG_LEAST, BOX_BOOST, BOX_SECONDS, BREAK_SECONDS, BUMP_FELT, DECK, DONE_SECONDS, DUNK_SECONDS, EGG_REACH, GOLD, GRASS_POINTS, HALF_WIDTH,
  HATCH_SECONDS, HEDGE_SLOW, HOSE_REACH, HOSE_SECONDS, HOVER_SECONDS, HURT_SECONDS, LANCE_REACH, LANCE_SECONDS, LANCE_SHOVE, LASSO_PULL,
  LASSO_REACH, LASSO_SECONDS, LAST_CHANCE_SECONDS, MAX_AGE_SECONDS, PICK_SECONDS, PICKUP_REACH, PICKUP_SECONDS, PLACE_POINTS, POST_SECONDS, PUDDLE_AHEAD,
  PUDDLE_EVERY, PUDDLE_RADIUS, PUDDLE_SECONDS, PUFF_EVERY, PUFF_RADIUS, PUFF_SECONDS, READY_SECONDS, RELEASE_GAP, SAFE_SECONDS,
  SET_SECONDS, SPOT_REACH, SPRAY_SECONDS, STORM_SECONDS, STUCK_DISTANCE, STUCK_SECONDS, TICK_MS,
} from './tuning.ts';
import { partyFor, touching } from './wild.ts';

const DT = TICK_MS / 1000;

export interface Mower extends Body {
  id: string;
  /** Their number in `Match.crew`, which the lawn uses. */
  number: number;
  /** Which mower and which dad. Kept from race to race. */
  outfit: Outfit;
  drive: Drive;
  /** The last `n` we got from their browser. */
  seen: number;
  /** How far round this lap they've got, in units. It starts a bit below zero, behind the line, and driving backward takes it down. */
  progress: number;
  /** Where on the lap they were last tick, so the next tick knows how far they went. */
  s: number;
  /** Their place in the line after the last storm, from 0, and seconds from Go until it's their turn. */
  slot: number;
  hold: number;
  dunk: number;
  bumps: number;
  hit: number;
  /** Squares of grass cut, all race. */
  cut: number;
  /** Seconds into the race when they finished, or -1. */
  finishedAt: number;
  /** Seconds until something can hit them again. It covers the time they're held up too. */
  safe: number;
  hits: number;
  what: Harm | '';
  by: string;
  /** For the awards: times they've got someone else, and falls in the pond. */
  got: number;
  splashes: number;
  spraying: boolean;
  /** Boost boxes taken this race, and what was in the last. */
  boxes: number;
  prize: BoostKind | '';
  /** Where they were before this tick, so nobody jumps over a box between two. */
  from: { x: number; z: number };
  held: ItemKind | null;
  gold: boolean;
  joust: number;
  hose: number;
  /** A lasso in use: who's on it (null for a fence post), where that is, and seconds left. */
  rope: { to: string | null; x: number; z: number; left: number } | null;
  /** Seconds since the last puff of clippings, and the last puddle. */
  puffed: number;
  watered: number;
  /** For spotting someone who's stuck: where they were, and how long they've been trying to leave. */
  stuck: { x: number; z: number; time: number };
}

/** On the track and in charge of their own mower. */
export const racing = (m: Mower) => m.hold <= 0 && m.dunk <= 0 && m.finishedAt < 0;

/** Where something is from a mower: how far ahead of it, and how far to its right. */
export function fromMower(m: Body, x: number, z: number): { ahead: number; right: number } {
  const [dx, dz] = [x - m.x, z - m.z];
  const [fx, fz] = [Math.sin(m.yaw), Math.cos(m.yaw)];
  return { ahead: dx * fx + dz * fz, right: dx * -fz + dz * fx };
}

export class Match {
  phase: State['phase'] = 'pick';
  /** Which race this is, from 0. */
  race = 0;
  /** The track each race is on, as numbers into COURSES. There are as many races as there are of these. */
  readonly picks: readonly number[];
  course: Course;
  age = 0;
  /** Seconds left in `pick`, `ready`, `storm`, `set` and `done`; seconds since this age began in `play`. */
  clock = PICK_SECONDS;
  /** Seconds of racing in all this race, without the storms. */
  raced = 0;
  /** When the current tick was due, in ms since the round began. Set by the server's pace. */
  madeAt = 0;
  finished = false;
  /** Everyone who started, so the lawn can call them by number. */
  readonly crew: string[];
  mowers: Mower[] = [];
  /** Who mowed each spot, or null. */
  history: (string | null)[];
  ground: Ground;
  lawn: Lawn;
  lastChance = -1;
  results: Result[] | null = null;
  awards: Award[] | null = null;
  /** Points from all the races so far. */
  readonly sums = new Map<string, number>();
  /** Seconds until each of the track's pick-ups is back, or 0 if it's there. */
  pickups: number[] = [];
  /** Where this age's boost boxes are, and seconds until each is back, or 0 if it's there. */
  groups: BoxGroup[] = [];
  boxes: (Box & { gone: number })[] = [];
  things: Thing[] = [];
  private random: () => number;
  private ticks = 0;
  private count = 0;
  /** How many were in the line after the last storm. */
  private line = 0;
  /** How much of the log each player has been sent, for `news`. */
  private sent = new Map<string, number>();

  /** `random` is for the boost boxes: where they are, and what's inside. */
  constructor(ids: string[], picks: readonly number[] = [0], random: () => number = Math.random) {
    this.random = random;
    this.crew = [...ids];
    this.picks = picks;
    this.course = COURSES[picks[0]!]!;
    this.history = noHistory(this.course);
    this.ground = groundFor(this.course, 0, this.history);
    this.lawn = new Lawn(this.ground);
    this.lineUp(ids);
    this.phase = 'pick';
    this.clock = PICK_SECONDS;
  }

  get races(): number {
    return this.picks.length;
  }

  /** Everyone on the grid of this race's track, the first of them in front, with a fresh history. */
  private lineUp(ids: string[]): void {
    this.phase = 'ready';
    this.clock = READY_SECONDS;
    this.age = 0;
    this.raced = 0;
    this.lastChance = -1;
    this.results = this.awards = null;
    this.course = COURSES[this.picks[this.race]!]!;
    this.history = noHistory(this.course);
    this.newGround();
    const { track } = this.course;
    const before = new Map(this.mowers.map((m) => [m.id, m]));
    this.mowers = ids.map((id, slot) => {
      const at = track.gridSpot(slot);
      const { s } = track.locate(at.x, at.z);
      const number = this.crew.indexOf(id);
      return {
        ...newBody(at), id, number, outfit: before.get(id)?.outfit ?? outfitFor(number), drive: { steer: 0, gas: 0, drift: false }, seen: before.get(id)?.seen ?? 0, progress: track.gap(0, s), s,
        slot, hold: 0, dunk: 0, bumps: 0, hit: 0, cut: 0, finishedAt: -1, safe: 0, hits: 0, what: '', by: '', got: 0, splashes: 0, spraying: false,
        boxes: 0, prize: '', from: { x: at.x, z: at.z },
        held: null, gold: false, joust: 0, hose: 0, rope: null, puffed: 0, watered: 0, stuck: { x: at.x, z: at.z, time: 0 },
      };
    });
  }

  /** The track for the age it is now, with all its grass and pick-ups, and boost boxes in new places. */
  private newGround(): void {
    this.ground = groundFor(this.course, this.age, this.history);
    this.lawn = new Lawn(this.ground);
    this.sent.clear();
    this.things = [];
    this.pickups = this.course.pickups.map(() => 0);
    this.putBoxes(placeBoxes(this.ground, this.random, this.groups));
  }

  /** Puts out these groups of boost boxes, all of them there. */
  putBoxes(groups: BoxGroup[]): void {
    this.groups = groups;
    this.boxes = boxesIn(this.course, groups).map((box) => ({ ...box, gone: 0 }));
  }

  mower(id: string): Mower | undefined {
    return this.mowers.find((m) => m.id === id);
  }

  steer(id: string, steer: number, gas: number, drift: boolean, n: number): void {
    const m = this.mower(id);
    if (!m) return;
    m.drive = { steer: clamp(steer, -1, 1), gas: clamp(gas, -1, 1), drift };
    m.seen = n;
  }

  /** Changes someone's mower and dad, until the first race's countdown is over. */
  dress(id: string, outfit: Outfit): void {
    const m = this.mower(id);
    if (m && this.race === 0 && (this.phase === 'pick' || this.phase === 'ready')) m.outfit = [...outfit];
  }

  leave(id: string): void {
    this.mowers = this.mowers.filter((m) => m.id !== id);
    this.sent.delete(id);
    this.sums.delete(id);
  }

  /** Everyone, from the front. Those who have finished come first, in the order they did. */
  order(): Mower[] {
    // Still waiting in line means behind everyone who's set off.
    const far = (m: Mower) => m.progress - m.hold * this.course.track.length;
    return [...this.mowers].sort((a, b) => {
      if (a.finishedAt >= 0 && b.finishedAt >= 0) return a.finishedAt - b.finishedAt;
      if (a.finishedAt >= 0 || b.finishedAt >= 0) return a.finishedAt >= 0 ? -1 : 1;
      return far(b) - far(a);
    });
  }

  /** Whoever has the most points of those still here. More than one is a tie. */
  winnerIds(): string[] {
    const here = (this.results ?? []).filter((r) => this.mower(r.id));
    const best = Math.max(...here.map((r) => r.sum));
    return here.filter((r) => r.sum === best).map((r) => r.id);
  }

  tick(): void {
    if (this.finished) return;
    this.ticks++;
    if (this.phase !== 'play') {
      this.clock -= DT;
      if (this.clock > 1e-9) return;
      if (this.phase === 'pick') {
        this.phase = 'ready';
        this.clock = READY_SECONDS;
      } else if (this.phase === 'ready') {
        this.phase = 'play';
        this.clock = 0;
      } else if (this.phase === 'storm') this.nextAge();
      else if (this.phase === 'set') {
        this.phase = 'play';
        this.clock = 0;
        for (const m of this.mowers) this.queue(m);
      } else if (this.race + 1 < this.races) {
        this.race++;
        // Whoever came last starts at the front.
        this.lineUp(this.order().reverse().map((m) => m.id));
      } else this.finished = true;
      return;
    }

    this.clock += DT;
    this.raced += DT;
    // Take turns at going first, so nobody always wins a square they both reached at once.
    const n = this.mowers.length;
    const turns = this.mowers.map((_, i) => this.mowers[(i + this.ticks) % n]!);
    for (const m of turns) this.move(m);
    this.bump();
    for (const m of turns) if (racing(m)) this.work(m);
    this.touch(turns);

    const leader = this.mowers.reduce<Mower | null>((best, m) => (!best || m.progress > best.progress ? m : best), null);
    const late = this.clock >= MAX_AGE_SECONDS;
    if (this.age < LAST_AGE) {
      if (late || (leader && leader.progress >= this.course.track.length)) {
        this.phase = 'storm';
        this.clock = STORM_SECONDS;
      }
      return;
    }
    if (this.lastChance > 0) this.lastChance = Math.max(0, this.lastChance - DT);
    else if (this.lastChance < 0 && this.mowers.some((m) => m.finishedAt >= 0)) this.lastChance = LAST_CHANCE_SECONDS;
    if (late || this.lastChance === 0 || this.mowers.every((m) => m.finishedAt >= 0)) this.end();
  }

  private move(m: Mower): void {
    m.from = { x: m.x, z: m.z };
    if (m.hold > 0) {
      m.hold = Math.max(0, m.hold - DT);
      if (m.hold < 1e-9) m.hold = 0;
      this.queue(m);
      return;
    }
    if (m.dunk > 0) {
      m.dunk = Math.max(0, m.dunk - DT);
      if (m.dunk < 1e-9) {
        m.dunk = 0;
        this.putBack(m);
      }
      return;
    }
    const over = m.finishedAt >= 0;
    // Over the line, the mower rolls on by itself.
    const drive = over ? { ...autoDrive(m, m.s, this.ground, this.history), gas: m.speed > 12 ? 0 : 0.6 } : m.drive;
    const { x, z } = m;
    const s = stepMower(m, drive, this.ground, DT, m.s);
    m.progress += this.course.track.gap(m.s, s);
    m.s = s;
    m.safe = ran(m.safe);
    if (over) return;

    const fresh = this.lawn.mow(m.number, x, z, m.x, m.z, DECK);
    m.cut += fresh;
    if (!m.spraying) m.bag = Math.min(1, m.bag + fresh / BAG_FULL);
    for (const i of youngSpots(this.course, this.age, this.history)) {
      if (fromSpot(this.course, i, m.x, m.z) > SPOT_REACH) continue;
      this.history[i] = m.id;
      if (this.course.spots[i]!.kind === 'hedge') m.speed *= 1 - HEDGE_SLOW;
    }
    if (inPond(this.course, m.x, m.z) && m.hover <= 0) {
      m.dunk = DUNK_SECONDS;
      m.splashes++;
      this.stop(m);
      return;
    }
    const lap = this.course.track.length;
    if (this.age === LAST_AGE && m.progress >= lap) {
      // The moment they crossed, so two in the same tick are still told apart.
      m.finishedAt = Math.max(0, this.raced - Math.min(DT, (m.progress - lap) / Math.max(1, Math.abs(m.speed))));
      this.stop(m, m.speed);
      return;
    }
    if (Math.hypot(m.x - m.stuck.x, m.z - m.stuck.z) > STUCK_DISTANCE) m.stuck = { x: m.x, z: m.z, time: 0 };
    else if (Math.abs(drive.gas) > 0.2) m.stuck.time += DT;
    if (m.stuck.time >= STUCK_SECONDS) this.putBack(m);
  }

  /** Ends everything they were in the middle of. What's in the bag and in their hand stays. */
  private stop(m: Mower, speed = 0): void {
    m.kx = m.kz = m.drift = m.charge = m.boost = m.rocket = m.hover = m.hurt = m.how = m.joust = m.hose = 0;
    m.speed = speed;
    m.spraying = false;
    m.rope = null;
  }

  /** Back on the track, at or just behind where they left it. */
  private putBack(m: Mower): void {
    const { track } = this.course;
    const at = safeSpot(this.ground, this.history, m.s);
    this.stop(m);
    m.x = at.x;
    m.z = at.z;
    m.yaw = at.yaw;
    m.progress += track.gap(m.s, at.s);
    m.s = track.locate(at.x, at.z, at.s).s;
    m.safe = Math.max(m.safe, SAFE_SECONDS);
    m.from = { x: m.x, z: m.z };
    m.stuck = { x: m.x, z: m.z, time: 0 };
  }

  /** Mowers bounce off each other like bumper cars (`collide` in physics.ts). Finished ones are out of the way. */
  private bump(): void {
    const here = this.mowers.filter(racing);
    for (let i = 0; i < here.length; i++) {
      for (let j = i + 1; j < here.length; j++) {
        const [a, b] = [here[i]!, here[j]!];
        // Someone with a lance goes straight through, and `work` throws the other one aside.
        if (a.joust > 0 !== b.joust > 0) continue;
        // On the ends of a lasso, one's pulled past the other instead of into them.
        if (a.rope?.to === b.id || b.rope?.to === a.id) continue;
        const hit = collide(a, b);
        if (hit < BUMP_FELT) continue;
        for (const m of [a, b]) {
          m.bumps++;
          m.hit = hit;
          m.drift = m.charge = 0;
        }
      }
    }
  }

  // --- Clippings and items ---

  /**
   * Something hits a mower: they're held up for a second, and then safe from everything for two.
   * Returns false, and does nothing, if they're still safe from the last thing.
   */
  hurt(m: Mower, how: number, what: Harm, by = ''): boolean {
    if (!racing(m) || m.safe > 0) return false;
    m.hurt = HURT_SECONDS;
    m.how = how;
    m.safe = HURT_SECONDS + SAFE_SECONDS;
    m.hits++;
    m.what = what;
    m.by = by;
    const culprit = by && this.mower(by);
    if (culprit) culprit.got++;
    m.boost = m.rocket = m.joust = m.hose = m.drift = m.charge = 0;
    m.rope = null;
    return true;
  }

  /** Empties the bag of clippings out of the back. */
  spray(id: string): void {
    const m = this.mower(id);
    if (!m || this.phase !== 'play' || !racing(m) || m.spraying || m.hurt > 0 || m.bag < BAG_LEAST) return;
    m.spraying = true;
    m.puffed = PUFF_EVERY;
  }

  /** Uses the item they're holding. */
  use(id: string): void {
    const m = this.mower(id);
    if (!m || this.phase !== 'play' || !racing(m) || !m.held || m.hurt > 0) return;
    const { held } = m;
    const more = m.gold ? GOLD : 1;
    m.held = null;
    if (held === 'egg') {
      // A golden one is a pair.
      for (const right of m.gold ? [-2.2, 2.2] : [0]) this.leaveThing('egg', m, -3.4, right, HATCH_SECONDS);
    } else if (held === 'lance') {
      m.joust = LANCE_SECONDS * more;
      m.boost = Math.max(m.boost, m.joust);
    } else if (held === 'hover') {
      m.hover = HOVER_SECONDS * more;
      m.boost = Math.max(m.boost, m.hover);
    } else if (held === 'hose') {
      m.hose = HOSE_SECONDS * more;
      m.watered = PUDDLE_EVERY;
    } else {
      const to = this.ahead(m, LASSO_REACH);
      const post = this.course.track.pointAt(m.s + 26, HALF_WIDTH + 0.6);
      m.rope = { to: to?.id ?? null, x: to?.x ?? post.x, z: to?.z ?? post.z, left: (to ? LASSO_SECONDS : POST_SECONDS) * more };
      m.boost = Math.max(m.boost, m.rope.left);
      if (to) this.hurt(to, HURTS.slow, 'lasso', m.id);
    }
    m.gold = false;
  }

  /** The next person in front of them who's still racing, if they're within reach. */
  ahead(m: Mower, reach: number): Mower | null {
    let best: Mower | null = null;
    for (const o of this.mowers) {
      if (o === m || !racing(o) || o.progress <= m.progress || o.progress > m.progress + reach) continue;
      if (!best || o.progress < best.progress) best = o;
    }
    return best;
  }

  /** Leaves something this far in front of a mower (or behind it) and to its right. With `onLawn`, not past the edge of the track. */
  private leaveThing(kind: ThingKind, m: Mower, ahead: number, right: number, left: number, onLawn = false): void {
    const [fx, fz] = [Math.sin(m.yaw), Math.cos(m.yaw)];
    const [x, z] = [m.x + fx * ahead - fz * right, m.z + fz * ahead + fx * right];
    const { track } = this.course;
    if (onLawn && Math.abs(track.locate(x, z, m.s).side) > HALF_WIDTH && !(this.ground.open && track.inCut(x, z))) return;
    this.things.push({ id: ++this.count, kind, x, z, by: m.id, old: 0, left });
  }

  /** Whether they're in the back half, who get better things. */
  private trailing(m: Mower): boolean {
    return this.order().indexOf(m) >= Math.ceil(this.mowers.length / 2);
  }

  /** Whatever a mower has on the go this tick: boost boxes, pick-ups, spraying, and items being used. */
  private work(m: Mower): void {
    // Like a boost strip, a box does nothing for anyone who's being held up.
    if (m.hurt <= 0) for (const box of this.boxes) {
      if (box.gone > 0 || !takes(box, m.from, m)) continue;
      box.gone = BOX_SECONDS;
      m.boxes++;
      m.prize = openBox(this.trailing(m), this.random);
      m.boost = Math.max(m.boost, BOX_BOOST[m.prize]);
      if (m.prize === 'rocket') m.rocket = BOX_BOOST.rocket;
    }

    if (!m.held) this.course.pickups.forEach((at, i) => {
      if (this.pickups[i]! > 0 || m.held || Math.hypot(at.x - m.x, at.z - m.z) > PICKUP_REACH) return;
      this.pickups[i] = PICKUP_SECONDS;
      m.held = itemFor(this.age);
      // The back half get the golden ones.
      m.gold = this.trailing(m);
    });

    if (m.spraying) {
      m.bag = Math.max(0, m.bag - DT / SPRAY_SECONDS);
      for (m.puffed += DT; m.puffed >= PUFF_EVERY; m.puffed -= PUFF_EVERY) this.leaveThing('puff', m, -3, 0, PUFF_SECONDS);
      if (m.bag <= 1e-9) {
        m.bag = 0;
        m.spraying = false;
      }
    }

    if (m.joust > 0) {
      m.joust = ran(m.joust);
      for (const o of this.mowers) {
        if (o === m || Math.hypot(o.x - m.x, o.z - m.z) > LANCE_REACH) continue;
        const { ahead, right } = fromMower(m, o.x, o.z);
        if (ahead < -1 || !this.hurt(o, HURTS.spin, 'lance', m.id)) continue;
        // Out to whichever side of the lance they're on.
        const side = (right < 0 ? -1 : 1) * LANCE_SHOVE;
        knock(o, -Math.cos(m.yaw) * side, Math.sin(m.yaw) * side);
      }
    }

    if (m.hose > 0) {
      m.hose = ran(m.hose);
      for (const o of this.mowers) {
        if (o === m) continue;
        const { ahead, right } = fromMower(m, o.x, o.z);
        if (ahead > 0 && ahead < HOSE_REACH && Math.abs(right) < 1.6 + ahead * 0.12) this.hurt(o, HURTS.slide, 'hose', m.id);
      }
      for (m.watered += DT; m.watered >= PUDDLE_EVERY; m.watered -= PUDDLE_EVERY) this.leaveThing('puddle', m, PUDDLE_AHEAD, 0, PUDDLE_SECONDS, true);
    }

    if (m.rope) {
      const to = m.rope.to === null ? null : this.mower(m.rope.to);
      if (to) Object.assign(m.rope, { x: to.x, z: to.z });
      m.rope.left -= DT;
      const away = Math.hypot(m.rope.x - m.x, m.rope.z - m.z);
      if (to && away > 6) {
        m.kx += ((to.x - m.x) / away) * LASSO_PULL * DT;
        m.kz += ((to.z - m.z) / away) * LASSO_PULL * DT;
      }
      // Let go of anyone who's left, splashed, finished, or been passed.
      if (m.rope.left <= 0 || (m.rope.to !== null && (!to || !racing(to) || m.progress > to.progress + 4))) m.rope = null;
    }
  }

  /** Things on the track, wild or left there, get older, and get whoever drives into them. */
  private touch(turns: Mower[]): void {
    this.pickups = this.pickups.map(ran);
    for (const box of this.boxes) box.gone = ran(box.gone);
    for (const m of turns) {
      if (m.safe > 0 || !racing(m)) continue;
      const wild = touching(this.ground, this.clock, m.x, m.z);
      if (wild === 'animal') this.hurt(m, HURTS.spin, (['herd', 'dragon', 'chickens'] as const)[partyFor(this.ground.nest)]!);
      else if (wild === 'vine' && m.hover <= 0) this.hurt(m, HURTS.slow, 'vines');
    }
    const gone = new Set<Thing>();
    for (const t of this.things) {
      t.old += DT;
      t.left -= DT;
      if (t.left <= 1e-9) {
        if (t.kind === 'egg') Object.assign(t, { kind: 'baby', left: BABY_SECONDS });
        else gone.add(t);
        continue;
      }
      for (const m of turns) {
        // Floating goes over anything lying on the ground, but not a cloud.
        if (m.id === t.by || gone.has(t) || (m.hover > 0 && t.kind !== 'puff')) continue;
        const reach = t.kind === 'puff' ? PUFF_RADIUS : t.kind === 'puddle' ? PUDDLE_RADIUS : EGG_REACH;
        if (Math.hypot(t.x - m.x, t.z - m.z) > reach) continue;
        if (t.kind === 'puff') this.hurt(m, HURTS.slow, 'clippings', t.by);
        else if (t.kind === 'puddle') this.hurt(m, HURTS.slide, 'hose', t.by);
        else if (this.hurt(m, HURTS.spin, 'egg', t.by)) gone.add(t);
      }
    }
    if (gone.size > 0) this.things = this.things.filter((t) => !gone.has(t));
  }

  // --- From one age, or race, to the next ---

  /** The storm clears, and everyone's at the start line of the next age, in their order, for the countdown. */
  private nextAge(): void {
    const order = this.order();
    this.age++;
    this.phase = 'set';
    this.clock = SET_SECONDS;
    this.newGround();
    this.line = order.length;
    order.forEach((m, slot) => {
      this.stop(m);
      Object.assign(m, { dunk: 0, safe: 0, slot, hold: slot * RELEASE_GAP });
      this.queue(m);
    });
  }

  /** Puts someone where they should be in the line after a storm. Those whose turn it is set off over the start line, at speed. */
  private queue(m: Mower): void {
    const { track } = this.course;
    // Before Go, even the first is sitting still.
    const { x, z, yaw, behind, speed } = track.queueSpot(m.slot, this.line, this.phase === 'set' ? Infinity : m.hold);
    Object.assign(m, { x, z, yaw, speed, s: track.wrap(-behind), progress: 0 - behind });
    m.from = { x, z };
    m.stuck = { x, z, time: 0 };
  }

  private end(): void {
    this.phase = 'done';
    this.clock = this.race + 1 < this.races ? BREAK_SECONDS : DONE_SECONDS;
    this.things = [];
    this.awards = awardsFor(this.mowers.map((m) => ({ ...m, mowed: this.history.filter((by) => by === m.id).length })));
    const order = this.order();
    this.results = order
      .map((m, i) => {
        const forPlace = PLACE_POINTS[i] ?? 0;
        // The same amount of grass is the same bonus.
        const more = this.mowers.filter((o) => o.cut > m.cut).length;
        const forGrass = m.cut > 0 ? GRASS_POINTS[more] ?? 0 : 0;
        const total = forPlace + forGrass;
        const sum = (this.sums.get(m.id) ?? 0) + total;
        this.sums.set(m.id, sum);
        return { id: m.id, place: i + 1, cut: m.cut, forPlace, forGrass, total, sum };
      })
      .sort((a, b) => b.sum - a.sum || a.place - b.place);
  }

  // --- What browsers are told ---

  /** Their browser says it only has the first `have` squares, so the next state starts from there. */
  missed(id: string, have: number): void {
    if (this.mower(id) && Number.isSafeInteger(have) && have >= 0 && have <= this.lawn.log.length) this.sent.set(id, have);
  }

  /** The lawn since the last state this player was sent, or the next part of it if there's a lot. The lobby sends every view it asks for, once and in order. */
  private news(id: string): LawnView {
    const from = this.sent.get(id) ?? 0;
    const { rev, cuts } = this.lawn.since(from);
    this.sent.set(id, rev);
    return { from, rev, cuts };
  }

  view(playerId: string): State {
    const mowers: MowerView[] = this.mowers.map((m) => ({
      id: m.id, outfit: m.outfit, x: round(m.x), z: round(m.z), yaw: round(m.yaw, 200), speed: round(m.speed), kx: round(m.kx), kz: round(m.kz),
      drift: m.drift, charge: round(m.charge), boost: round(m.boost), rocket: round(m.rocket), boxes: m.boxes, prize: m.prize, hover: round(m.hover), hurt: round(m.hurt), how: m.how, safe: round(m.safe),
      hits: m.hits, what: m.what, by: m.by, bag: round(m.bag, 100), spray: m.spraying ? 1 : 0, held: m.held ?? '', gold: m.gold ? 1 : 0,
      joust: round(m.joust), hose: round(m.hose), rope: m.rope ? [m.rope.to ?? '', round(m.rope.x), round(m.rope.z)] : null,
      hold: round(m.hold), dunk: round(m.dunk), bumps: m.bumps, hit: round(m.hit, 10), place: 0, cut: m.cut,
      finished: m.finishedAt >= 0 ? round(m.finishedAt, 100) : -1, seen: m.seen,
    }));
    this.order().forEach((m, i) => { mowers.find((v) => v.id === m.id)!.place = i + 1; });
    return {
      phase: this.phase, at: this.madeAt, race: this.race, races: this.races, track: this.course.number, age: this.age, clock: round(this.clock, 100),
      lastChance: this.lastChance < 0 ? -1 : round(this.lastChance, 10),
      mowers, spots: [...this.history], pickups: this.pickups.map((n) => (n > 0 ? 0 : 1)).join(''),
      groups: this.groups, boxes: this.boxes.map((box) => (box.gone > 0 ? 0 : 1)).join(''),
      things: this.things.map((t) => [t.id, THINGS.indexOf(t.kind), round(t.x, 10), round(t.z, 10)]),
      lawn: this.news(playerId), crew: this.crew, results: this.results, awards: this.awards,
    };
  }
}

/** A countdown, a tick later. */
function ran(seconds: number): number {
  return seconds <= DT + 1e-9 ? 0 : seconds - DT;
}

function round(n: number, by = 20): number {
  // Adding 0 turns -0 into 0.
  return Math.round(n * by) / by + 0;
}
