import { autoDrive, steerTo } from './driver.ts';
import { clearLane } from './history.ts';
import { cellAt } from './lawn.ts';
import { fromMower, racing } from './match.ts';
import type { Match, Mower } from './match.ts';
import { angleTo, chargeLevel, clamp } from './physics.ts';
import type { Track } from './track.ts';
import { BOX_REACH, DRIFT_BEND, DRIFT_SPEED, DRIFT_TURN, HALF_WIDTH, TOP_SPEED, WALL_THICK } from './tuning.ts';
import { animalSpan, vines } from './wild.ts';

/**
 * A computer player. It uses the same controls as everyone else and plays by the same rules.
 * A few times a second it scores the lanes ahead (what's in the way, what's worth driving over,
 * where the grass is fresh) and picks one. Then it steers for it, slides round the bends, and
 * uses what it's holding when there's somebody to use it on.
 *
 * `skill` goes from 0 to about 1. A better bot drives closer to flat out, takes a tighter line, sees
 * trouble sooner, steers straighter, and slides and takes the shortcut more often. How good the
 * worst and the best are depends on the bot skill the host picked. How fast it goes never depends on where people are.
 */

/** How good the bots are: the host picks it in the lobby (`botSkill` in manifest.ts). */
export type BotSkill = 'easy' | 'normal' | 'hard';
/** The one the host picked, from the lobby's options. Anything it doesn't know is Normal. */
export function botSkillOf(options: Readonly<Record<string, string>>): BotSkill {
  const picked = options.botSkill;
  return picked === 'easy' || picked === 'hard' ? picked : 'normal';
}

type Range = readonly [from: number, to: number];
export interface Level {
  /** The `skill` of the worst bot and of the best. */
  skill: Range;
  /** The share of top speed the worst and the best keep to. Over 1 is never letting off: nobody goes faster than top speed without a boost. */
  pace: Range;
  /** How the rest are spread between those two: 1 is evenly, more than that puts more of them near the slow end, and less near the fast one. */
  curve: number;
  /** Seconds they hold an item before they look for a good moment to use it. */
  waits: Range;
  /** How full its bag has to be for it to spray. */
  bag: number;
  /** Seconds between one spray of clippings and the next, at least. */
  rests: Range;
  /** Whether they save an item that gives a boost until they aren't already boosting. */
  saves: boolean;
}
/** What the host's pick changes: only how well they play. Their mowers, boosts and items are the same as everybody's at every one of them. */
export const BOT_SKILLS: Record<BotSkill, Level> = {
  // For first-timers and young kids.
  easy: { skill: [0, 1], pace: [0.73, 0.97], curve: 1.6, waits: [2, 9], bag: 0.5, rests: [22, 48], saves: false },
  normal: { skill: [0.28, 1.08], pace: [0.73, 1], curve: 0.9, waits: [1, 5], bag: 0.4, rests: [22, 48], saves: true },
  // For people who know the tracks.
  hard: { skill: [0.65, 1.2], pace: [0.78, 1.02], curve: 0.5, waits: [0, 1.5], bag: 0.3, rests: [14, 32], saves: true },
};

/** Seconds after which they use an item whatever's going on. */
const LONGEST_HELD = 14;
/** How often any of the bots mean to mow each kind of spot. The more bots there are, the less each one wants to, so history can go either way. */
const MOWS = { sapling: 0.6, flowers: 0.3, hedge: 0.5, nest: 0.4, weed: 0.4 } as const;
const LANES = Array.from({ length: 13 }, (_, i) => (i - 6) * 1.9);

/** How good each of this many bots is for its level, spread evenly from 0 (the worst) to 1 (the best), in no special order. */
export function spreadSkills(count: number, random: () => number = Math.random): number[] {
  const skills = Array.from({ length: count }, (_, i) => clamp((i + 0.5) / count + (random() - 0.5) * 0.14, 0, 1));
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [skills[i], skills[j]] = [skills[j]!, skills[i]!];
  }
  return skills;
}

export class Bot {
  readonly id: string;
  readonly level: BotSkill;
  readonly skill: number;
  /** What its level says. */
  private ways: Level;
  /** The share of top speed it keeps to. */
  private pace: number;
  private random: () => number;
  /** How many bots there are. */
  private pack: number;
  private n = 0;
  private lane = 0;
  /** Seconds until it looks again, and until it's ready to use what it's holding. */
  private look = 0;
  private wait = 0;
  /** Seconds until it'll spray again, so nobody's driving through clippings all race. */
  private rest = 0;
  /** How long it's been holding the same thing. */
  private held = 0;
  /** What it's made up its mind about for this race, and this age. */
  private race = -1;
  private age = -1;
  private mows = new Set<number>();
  private cuts = false;
  /** How much it cares about fresh grass, 0 to 1, and which lane it likes when there's nothing in it. */
  private greed: number;
  private likes: number;
  private wobble: number;

  /** `rank` is how good it is for its level, from `spreadSkills`. */
  constructor(id: string, rank: number, pack: number, random: () => number = Math.random, level: BotSkill = 'normal') {
    this.id = id;
    this.level = level;
    this.ways = BOT_SKILLS[level];
    const { skill, pace, curve } = this.ways;
    this.skill = skill[0] + (skill[1] - skill[0]) * rank;
    this.pace = pace[0] + (pace[1] - pace[0]) * rank ** curve;
    this.pack = pack;
    this.random = random;
    this.greed = random();
    this.likes = (random() * 2 - 1) * 6;
    this.wobble = random() * 10;
  }

  /** Call every tick, before the match's own. */
  think(match: Match, dt: number): void {
    const m = match.mower(this.id);
    if (!m || match.phase !== 'play') return;
    this.decide(match);
    if (!racing(m)) {
      match.steer(this.id, 0, 1, false, ++this.n);
      return;
    }
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.35 - this.skill * 0.2;
      this.lane = this.pickLane(match, m);
      if (m.bag > this.ways.bag && this.rest <= 0 && this.behind(match, m, 11)) {
        match.spray(this.id);
        this.rest = this.between(this.ways.rests);
      }
    }
    this.rest -= dt;
    this.useItem(match, m, dt);
    this.drive(match, m);
  }

  private between([from, to]: Range): number {
    return from + this.random() * (to - from);
  }

  /** Makes up its mind about the race's spots, and each age's shortcut. */
  private decide(match: Match): void {
    if (this.race !== match.race) {
      this.race = match.race;
      this.age = -1;
      this.mows = new Set(match.course.spots.flatMap((spot, i) => (this.random() < 1 - (1 - MOWS[spot.kind]) ** (1 / this.pack) ? [i] : [])));
    }
    if (this.age === match.age) return;
    this.age = match.age;
    this.cuts = this.random() < 0.1 + this.skill * 0.7;
  }

  private drive(match: Match, m: Mower): void {
    const { ground, history } = match;
    const { track } = match.course;
    const wander = Math.sin(match.clock * 1.7 + this.wobble) * 0.16 * (1 - this.skill);
    const gas = m.boost <= 0 && m.speed > TOP_SPEED * this.pace ? 0 : 1;
    if (this.cuts && ground.open && track.gap(m.s, track.cut.s0) < 34 && track.gap(m.s, track.cut.s1) > 4) {
      const { steer, gas: slow } = autoDrive(m, m.s, ground, history, { cut: true, mow: this.mows });
      match.steer(this.id, steer + wander, Math.min(gas, slow), false, ++this.n);
      return;
    }
    const goal = track.pointAt(m.s + 9 + Math.max(8, m.speed) * 0.4, this.lane);
    // Positive is to the left.
    const off = angleTo(m.yaw, Math.atan2(goal.x - m.x, goal.z - m.z));
    const bend = this.bend(track, m.s, 40);
    if (m.drift !== 0) {
      // Right when it slides right: hold the slide on the line, and let go once it's pointing past it.
      const need = -off * m.drift * 2.6;
      const over = need < -0.25 || (need < 0.35 && chargeLevel(m.charge) > 0) || -bend * m.drift < 0.15;
      match.steer(this.id, clamp((need - DRIFT_TURN) / DRIFT_BEND, -1, 1) * m.drift, 1, !over, ++this.n);
      return;
    }
    const steer = steerTo(m, goal.x, goal.z) + wander;
    const slides = this.skill > 0.35 && m.speed > DRIFT_SPEED + 4 && Math.abs(bend) > 0.72 && Math.sign(-bend) === Math.sign(steer) && Math.abs(steer) > 0.45;
    match.steer(this.id, steer, gas, slides, ++this.n);
  }

  /** How far the track turns over the next bit, in radians. Positive is left. */
  private bend(track: Track, s: number, over: number): number {
    return angleTo(track.center(s + 4).yaw, track.center(s + 4 + over).yaw);
  }

  /** The best lane for the next second or two. */
  private pickLane(match: Match, m: Mower): number {
    const { ground, history, clock } = match;
    const { spots, track, ponds, pickups, nest, weed } = match.course;
    const { s } = m;
    const speed = Math.max(12, m.speed);
    const sight = 26 + this.skill * 26;
    // Things that make lanes better or worse: from one side to the other, and by how much.
    const marks: [from: number, to: number, cost: number][] = [];
    const near = (at: number, sight: number, past = 4) => {
      const away = track.gap(s, at);
      return away > -past && away < sight;
    };

    for (const wall of ground.walls) {
      const { side, wide, s: at } = spots[wall.spot]!;
      if (near(at, 52, WALL_THICK + 2)) marks.push([side - wide - 2.4, side + wide + 2.4, 900]);
    }
    for (const strip of ground.strips) {
      const { side, s: at } = spots[strip.spot]!;
      if (near(at, 40, 0)) marks.push([side - strip.wide, side + strip.wide, -14 - this.skill * 14]);
    }
    // Whatever's inside is as much of a surprise to a bot as to anyone.
    for (const box of match.boxes) if (box.gone <= 0 && near(box.s, 40, 0)) marks.push([box.side - BOX_REACH, box.side + BOX_REACH, -14 - this.skill * 14]);
    spots.forEach((spot, i) => {
      if (spot.kind === 'sapling' || spot.age !== ground.age || history[i] || !near(spot.s, 46)) return;
      marks.push([spot.side - spot.wide - 2.6, spot.side + spot.wide + 2.6, this.mows.has(i) ? -45 : 120]);
    });
    for (const pond of ponds) if (near(pond.s, 45, 14) && m.hover <= 0) marks.push(pond.side < 0 ? [-HALF_WIDTH, -1.5, 400] : [1.5, HALF_WIDTH, 400]);
    if (near(spots[nest]!.s, sight, 3)) {
      const span = animalSpan(ground, clock + Math.max(0, track.gap(s, spots[nest]!.s)) / speed);
      if (span) marks.push([span[0] - 2.2, span[1] + 2.2, 300]);
    }
    if (m.hover <= 0 && near(spots[weed]!.s, sight + 7, 9) && vines(ground, clock).length > 0) marks.push(spots[weed]!.side < 0 ? [-HALF_WIDTH, 2.5, 300] : [-2.5, HALF_WIDTH, 300]);
    for (const t of match.things) {
      if (t.by === this.id || Math.hypot(t.x - m.x, t.z - m.z) > sight * 0.7) continue;
      const at = track.locate(t.x, t.z, s);
      if (near(at.s, sight, 0)) marks.push([at.side - 3.4, at.side + 3.4, 20 + this.skill * 60]);
    }
    if (!m.held) {
      pickups.forEach((at, i) => {
        if (match.pickups[i] === 0 && near(at.s, 42, 0)) marks.push([at.side - 1.8, at.side + 1.8, -26]);
      });
    }
    for (const o of match.mowers) {
      // Go round anyone slower.
      if (o === m || !racing(o) || o.speed > m.speed + 1 || !near(o.s, 15, -1)) continue;
      const { side } = track.locate(o.x, o.z, o.s);
      marks.push([side - 3.2, side + 3.2, 16]);
    }

    // The inside of the bend is shorter.
    const inside = clamp(-this.bend(track, s, 60) * 9, -9, 9) * (0.35 + this.skill * 0.65);
    const line = clamp(clearLane(ground, s) * 0.4 + inside + this.likes * (1.1 - this.skill), -11, 11);
    let best = this.lane;
    let least = Infinity;
    for (const lane of LANES) {
      let cost = Math.abs(lane - line) * 1.6 + Math.abs(lane - this.lane) * 0.7;
      for (const [from, to, much] of marks) if (lane > from && lane < to) cost += much;
      let fresh = 0;
      for (const d of [14, 20, 26]) {
        const at = track.pointAt(s + d, lane);
        const cell = cellAt(at.x, at.z);
        if (cell >= 0 && match.lawn.cutBy[cell] === 0) fresh++;
      }
      cost -= fresh * 5 * this.greed;
      if (cost < least) [best, least] = [lane, cost];
    }
    return best;
  }

  private useItem(match: Match, m: Mower, dt: number): void {
    if (!m.held) {
      this.held = 0;
      this.wait = this.between(this.ways.waits);
      return;
    }
    this.held += dt;
    this.wait -= dt;
    if (this.wait > 0 || m.hurt > 0) return;
    // Nobody hangs on to one forever.
    if (this.held > LONGEST_HELD || this.worthIt(match, m)) match.use(this.id);
  }

  private worthIt(match: Match, m: Mower): boolean {
    // An egg and a hose are the only ones that don't.
    if (this.ways.saves && m.boost > 0 && m.held !== 'egg' && m.held !== 'hose') return false;
    const straight = Math.abs(this.bend(match.course.track, m.s, 40)) < 0.5;
    const inFront = (reach: number, wide: number) => match.mowers.some((o) => {
      if (o === m || !racing(o) || o.safe > 0) return false;
      const { ahead, right } = fromMower(m, o.x, o.z);
      return ahead > 2 && ahead < reach && Math.abs(right) < wide;
    });
    switch (m.held) {
      case 'egg': return this.behind(match, m, 30);
      case 'lance': return inFront(16, 3.5);
      case 'lasso': return (match.ahead(m, 45)?.safe ?? 1) <= 0;
      case 'hose': return inFront(17, 3);
      default: return straight;
    }
  }

  /** Whether someone's close behind, and more or less in its tracks. */
  private behind(match: Match, m: Mower, reach: number): boolean {
    return match.mowers.some((o) => {
      if (o === m || !racing(o) || o.safe > 0) return false;
      const { ahead, right } = fromMower(m, o.x, o.z);
      return ahead < -3 && ahead > -reach && Math.abs(right) < 4;
    });
  }
}
