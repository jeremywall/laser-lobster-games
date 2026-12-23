import { fromString, GRANNY, headOf, KITES, nestAt, PEOPLE, SPOTS, stringOf } from './beach.ts';
import { landing, splatOf } from './bombs.ts';
import type { Gull, Match, Snack } from './match.ts';
import { angleTo, clamp, PERCH, STILL } from './physics.ts';
import type { Body, Fly } from './physics.ts';
import { isBig, SNACKS } from './snacks.ts';
import type { SnackKind } from './snacks.ts';
import { CRUISE, HEAVY_SLOW, LAND_HIGH, LAND_REACH, ROB_SECONDS, RUSH_SECONDS, RUSH_TIMES, TICK_MS } from './tuning.ts';

/**
 * A computer player. It uses the same controls as everyone else and plays by the same rules.
 * A couple of times a second it looks for the best thing to do (a snack it can get home in time, a nest worth robbing,
 * somebody to knock a snack out of), and then it flies there. It never picks on anybody who's just been picked on.
 *
 * `skill` goes from 0 to 1. A better bot flies straighter and faster, looks more often, and gets out of the way of the water.
 */

interface Place { x: number; y: number; z: number }
type Goal =
  | { what: 'snack'; id: number }
  | { what: 'rob' | 'bump'; id: string }
  | { what: 'bomb'; person: number };

/** Gives up on whatever it's after when it's taken this long. */
const PATIENCE = { snack: 9, rob: 10, bump: 6, bomb: 7 } as const;
/** How long between robberies and between bumps, and up to this much more. */
const ROB_REST = [28, 26] as const;
const BUMP_REST = [9, 14] as const;
/** How often it means to drop a small snack on somebody instead of taking it home. */
const BOMBER = 0.3;

const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Skills for this many bots, spread evenly from poor to good, in no special order. */
export function spreadSkills(count: number, random: () => number = Math.random): number[] {
  const skills = Array.from({ length: count }, (_, i) => clamp((i + 0.5) / count + (random() - 0.5) * 0.14, 0, 1));
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [skills[i], skills[j]] = [skills[j]!, skills[i]!];
  }
  return skills;
}

/** The controls that take a gull to somewhere. It slows down and comes round again if it's too close to turn. */
export function flyTo(b: Body, to: Place): Fly {
  const far = flat(to, b);
  const off = angleTo(b.yaw, Math.atan2(to.x - b.x, to.z - b.z));
  const sharp = Math.abs(off) > 0.5;
  // Inside its own turning circle it flies on a bit first.
  const past = far < 9 && Math.abs(off) > 1.2;
  return {
    steer: past ? 0 : clamp(-off * 3, -1, 1), push: sharp ? -1 : 0, flap: b.y < to.y - 0.4, dive: b.y > to.y + Math.max(1.2, far * 0.6),
  };
}

/** Seconds to get a snack this heavy from there to a nest. */
export function tripHome(from: { x: number; z: number }, slot: number, kind: SnackKind): number {
  return flat(from, nestAt(slot)) / (CRUISE * (1 - HEAVY_SLOW * SNACKS[kind]!.weight)) + 1.2;
}

/** Where a gull will be in a moment if it doesn't turn. */
const soon = (g: Gull, seconds: number): Place => ({ x: g.x + Math.sin(g.yaw) * g.speed * seconds, y: Math.max(0.9, g.y + g.vy * seconds), z: g.z + Math.cos(g.yaw) * g.speed * seconds });

export class Bot {
  readonly id: string;
  readonly skill: number;
  private readonly random: () => number;
  private goal: Goal | null = null;
  /** Seconds it's been after that, and until it looks again. */
  private spent = 0;
  private look = 0;
  private robRest: number;
  private bumpRest: number;
  /** Whatever it had last time, and whether it means to drop it on someone. */
  private had: SnackKind | null = null;
  private bombs = false;
  /** Snacks it's given up on. */
  private shy = new Map<number, number>();
  /** Which way it's dodging the water, or 0 if it hasn't noticed, or null if nobody's aiming at it. */
  private dodge: number | null = null;
  /** Which way it's turning to miss a kite string, or 0, or null if there isn't one in the way. */
  private swerve: number | null = null;
  private round = -1;
  private time = 0;
  private readonly wobble: number;

  constructor(id: string, skill: number, random: () => number = Math.random) {
    this.id = id;
    this.skill = skill;
    this.random = random;
    this.robRest = this.rest(ROB_REST);
    this.bumpRest = this.rest(BUMP_REST);
    this.wobble = random() * 10;
  }

  private rest([least, more]: readonly [number, number]): number {
    return least + this.random() * more;
  }

  /** Call every tick, before the match's own. */
  think(match: Match, dt: number): void {
    const g = match.gull(this.id);
    if (!g || match.phase !== 'play') return;
    if (this.round !== match.round) {
      this.round = match.round;
      this.goal = this.had = null;
      this.shy.clear();
    }
    this.time += dt;
    this.look -= dt;
    this.spent += dt;
    this.robRest -= dt;
    this.bumpRest -= dt;
    if (g.held !== this.had) {
      this.had = g.held;
      this.goal = null;
      this.look = 0;
      this.bombs = g.held !== null && !isBig(g.held) && (this.random() < BOMBER || !this.canGetHome(match, g, g.held));
    }
    const fly = g.tumble > 0 ? STILL : g.sit >= 0 ? this.turnHome(g) : g.held !== null ? this.carry(match, g, g.held) : this.passing(match, g, this.hunt(match, g));
    match.steer(this.id, this.dodged(match, this.pastStrings(match, g, this.imperfect(g, fly))), 0);
  }

  private aim(goal: Goal | null): void {
    this.goal = goal;
    this.spent = 0;
  }

  private canGetHome(match: Match, g: Gull, kind: SnackKind): boolean {
    return tripHome(g, g.nest, kind) + 1 < match.clock;
  }

  // --- With something in its beak ---

  private carry(match: Match, g: Gull, kind: SnackKind): Fly {
    const home = nestAt(g.nest);
    if (this.bombs) {
      if (this.wouldHit(match, g, kind)) {
        match.drop(this.id);
        return STILL;
      }
      if (this.goal?.what !== 'bomb' || match.isCross(this.goal.person)) this.aim(this.somebody(match, g));
      // Taking too long: it might as well go home, if it can.
      if (this.spent > PATIENCE.bomb && this.canGetHome(match, g, kind)) this.bombs = false;
      if (this.goal?.what === 'bomb') {
        const at = match.person(this.goal.person);
        return flyTo(g, { ...at, y: at.y + 5.5 + (this.wobble % 2) });
      }
    }
    return flyTo(g, { ...home, y: home.y + 0.5 });
  }

  /** Someone nearby, and more or less in front, to drop it on. */
  private somebody(match: Match, g: Gull): Goal | null {
    let best = -1;
    let least = Infinity;
    PEOPLE.forEach((p, i) => {
      if (match.isCross(i) || !match.here(i) || p.stance === 'serve') return;
      const at = match.person(i);
      const far = flat(at, g);
      const cost = far + Math.abs(angleTo(g.yaw, Math.atan2(at.x - g.x, at.z - g.z))) * 8;
      // Room to get above them first.
      if (far > 10 && cost < least) [best, least] = [i, cost];
    });
    return best < 0 ? null : { what: 'bomb', person: best };
  }

  private wouldHit(match: Match, g: Gull, kind: SnackKind): boolean {
    const { touches, path } = landing(g, kind);
    const reach = splatOf(kind).people * (0.5 + this.skill * 0.3);
    const end = touches[0]!;
    if (PEOPLE.some((p, i) => {
      if (match.isCross(i) || !match.here(i)) return false;
      const at = match.person(i);
      return end.y < at.y + headOf(p, at.afloat > 0.5) + 1 && flat(at, end) < reach;
    })) return true;
    return match.gulls.some((o) => !match.mates(o, g) && o.peace <= 0 && o.safe <= 0 && o.tumble <= 0 && path.some((at, i) => {
      const then = soon(o, ((i + 1) * TICK_MS) / 1000);
      return flat(then, at) < 1.6 && Math.abs(then.y - at.y) < 1.2;
    }));
  }

  // --- With an empty beak ---

  private hunt(match: Match, g: Gull): Fly {
    if (this.goal && this.spent > PATIENCE[this.goal.what]) {
      if (this.goal.what === 'snack') this.shy.set(this.goal.id, this.time + 6);
      this.aim(null);
    }
    if (this.look <= 0 || !this.goal) {
      this.look = 0.9 - this.skill * 0.5;
      const goal = this.pick(match, g);
      if (goal?.what !== this.goal?.what || (goal && 'id' in goal ? goal.id : -1) !== (this.goal && 'id' in this.goal ? this.goal.id : -1)) this.aim(goal);
    }
    const { goal } = this;
    if (goal?.what === 'snack') {
      const snack = match.snacks.find((s) => s.id === goal.id);
      if (snack) return flyTo(g, match.whereIs(snack));
    }
    if (goal?.what === 'rob') {
      const owner = match.gull(goal.id);
      if (owner && owner.haul.length > 0) {
        const nest = nestAt(owner.nest);
        const fly = flyTo(g, { ...nest, y: nest.y + PERCH + 0.6 });
        // It has to let go to land.
        return flat(g, nest) < 5 && g.y > nest.y - 0.8 ? { ...fly, flap: false } : fly;
      }
    }
    if (goal?.what === 'bump') {
      const o = match.gull(goal.id);
      if (o && o.tumble <= 0 && (o.held !== null || o.sit >= 0)) return this.pounce(g, o);
    }
    this.look = 0;
    // Nothing to do: potter about over the sand.
    return flyTo(g, { x: Math.sin(this.time * 0.3 + this.wobble) * 35, y: 8, z: -10 });
  }

  /** Flaps over anybody else's nest on the way past, so it doesn't land in it by mistake. */
  private passing(match: Match, g: Gull, fly: Fly): Fly {
    if (this.goal?.what === 'rob' || fly.dive) return fly;
    const near = match.gulls.some((o) => !match.mates(o, g) && o.haul.length > 0 && flat(g, nestAt(o.nest)) < LAND_REACH + 1.5 && Math.abs(g.y - nestAt(o.nest).y - PERCH) < LAND_HIGH + 1);
    return near ? { ...fly, flap: true } : fly;
  }

  /** Over the top of somebody, and then down. */
  private pounce(g: Gull, o: Gull): Fly {
    const far = flat(g, o);
    const at = soon(o, Math.min(1, far / 22));
    const above = g.y - o.y;
    const fly = flyTo(g, { ...at, y: o.y + 5 });
    if (far < 7 && above > 1) return { ...fly, push: 1, flap: false, dive: true };
    return { ...fly, push: 1, dive: false };
  }

  /** The best thing to do from here, or null if there's nothing at all. */
  private pick(match: Match, g: Gull): Goal | null {
    let best: Goal | null = null;
    let most = 0;
    const consider = (goal: Goal, worth: number) => {
      // Sticking with what it's doing, unless something's a good bit better.
      const same = this.goal?.what === goal.what && 'id' in this.goal && 'id' in goal && this.goal.id === goal.id;
      const value = worth * (same ? 1.4 : 1);
      if (value > most) [best, most] = [goal, value];
    };
    const pays = (points: number, seconds: number) => (seconds > match.clock - 0.8 ? 0 : (points * (match.clock - seconds < RUSH_SECONDS ? RUSH_TIMES : 1)) / (seconds + 1));

    for (const s of match.snacks) {
      if ((this.shy.get(s.id) ?? 0) > this.time) continue;
      const at = match.whereIs(s);
      const there = this.flight(g, at);
      const worth = pays(SNACKS[s.kind]!.points, there + tripHome(at, g.nest, s.kind));
      // Too late to take it home, but not to drop it on someone.
      consider({ what: 'snack', id: s.id }, (worth || (isBig(s.kind) || there + 3 > match.clock ? 0 : 0.01 / (there + 1))) * this.fancy(match, g, s, at));
    }
    if (this.robRest <= 0 || this.goal?.what === 'rob') {
      for (const o of match.gulls) {
        if (match.mates(o, g) || o.peace > 0 || o.haul.length === 0 || g.robWait.has(o.nest)) continue;
        const points = Math.max(...o.haul.map((h) => SNACKS[h.kind]!.points));
        const nest = nestAt(o.nest);
        const kind = o.haul.find((h) => SNACKS[h.kind]!.points === points)!.kind;
        consider({ what: 'rob', id: o.id }, pays(points, this.flight(g, nest) + ROB_SECONDS + tripHome(nest, g.nest, kind)) * 0.7);
      }
    }
    // Somebody's in its nest! Or somebody's just asking to be bumped.
    const thief = match.gulls.find((o) => o !== g && o.sit === g.nest);
    // With flockmates about, only the nearest of them goes.
    if (thief && flat(thief, g) < 40 && !match.gulls.some((o) => o !== g && match.mates(o, g) && flat(o, thief) < flat(g, thief))) consider({ what: 'bump', id: thief.id }, 3 + this.skill);
    if (this.bumpRest <= 0 || this.goal?.what === 'bump') {
      for (const o of match.gulls) {
        if (match.mates(o, g) || o.held === null || o.peace > 0 || o.safe > 0 || o.tumble > 0 || flat(o, g) > 24 || o.y > g.y + 3) continue;
        consider({ what: 'bump', id: o.id }, pays(SNACKS[o.held]!.points, this.flight(g, o) + 2 + tripHome(o, g.nest, o.held)) * 0.9);
      }
    }
    const chosen = best as Goal | null;
    if (chosen?.what === 'rob' && this.goal?.what !== 'rob') this.robRest = this.rest(ROB_REST) + PATIENCE.rob;
    if (chosen?.what === 'bump' && this.goal?.what !== 'bump') this.bumpRest = this.rest(BUMP_REST) + PATIENCE.bump;
    return chosen;
  }

  /** Seconds to somewhere, with more if it has to turn round. */
  private flight(g: Gull, to: { x: number; z: number }): number {
    return flat(g, to) / CRUISE + Math.abs(angleTo(g.yaw, Math.atan2(to.x - g.x, to.z - g.z))) * 0.35;
  }

  /** How much it likes the look of a snack, apart from what it's worth. */
  private fancy(match: Match, g: Gull, s: Snack, at: Place): number {
    let likes = 0.8 + 0.4 * Math.abs(Math.sin(s.id * 12.9 + this.wobble));
    const mine = flat(g, at);
    // Somebody else will get there first.
    if (match.gulls.some((o) => o !== g && o.held === null && o.sit < 0 && flat(o, at) < mine - 2)) likes *= 0.5;
    if (s.spot >= 0 && flat(SPOTS[s.spot]!.held ? at : SPOTS[s.spot]!, PEOPLE[GRANNY]!) < 5 && match.trouble.granny.mode !== 'doze') likes *= 0.3 + 0.3 * this.random();
    return likes;
  }

  // --- Flying ---

  /** Sitting in somebody's nest, it turns to face its own. */
  private turnHome(g: Gull): Fly {
    const home = nestAt(g.nest);
    return { ...STILL, steer: clamp(-angleTo(g.yaw, Math.atan2(home.x - g.x, home.z - g.z)) * 3, -1, 1) };
  }

  private imperfect(g: Gull, fly: Fly): Fly {
    if (g.tumble > 0 || g.sit >= 0) return fly;
    const wander = Math.sin(this.time * 1.9 + this.wobble) * 0.3 * (1 - this.skill);
    return { ...fly, steer: clamp(fly.steer + wander, -1, 1), push: fly.push !== 0 ? fly.push : this.skill * 1.5 - 0.8 };
  }

  /** Turns away from a kite string that's just ahead, if it notices. */
  private pastStrings(match: Match, g: Gull, fly: Fly): Fly {
    if (g.safe > 0 || g.sit >= 0) return fly;
    const line = KITES.filter((k) => match.here(k.who)).map((k) => stringOf(k, match.time, match.wave)).find((l) => [0.2, 0.4, 0.6, 0.8].some((t) => fromString(l, soon(g, t)) < 1.7));
    if (!line) {
      this.swerve = null;
      return fly;
    }
    if (this.swerve === null) {
      // Whichever way misses it by more.
      const miss = (way: number) => fromString(line, soon({ ...g, yaw: g.yaw - way * 0.7 }, 0.7));
      this.swerve = this.random() < 0.35 + this.skill * 0.6 ? (miss(1) > miss(-1) ? 1 : -1) : 0;
    }
    return this.swerve === 0 ? fly : { ...fly, steer: this.swerve };
  }

  /** Turns hard when the kid's aiming at it, if it notices. */
  private dodged(match: Match, fly: Fly): Fly {
    if (match.trouble.kid.target !== this.id) {
      this.dodge = null;
      return fly;
    }
    this.dodge ??= this.random() < 0.2 + this.skill * 0.6 ? (this.random() < 0.5 ? 1 : -1) : 0;
    return this.dodge === 0 || match.trouble.kid.left > 0.7 ? fly : { ...fly, steer: this.dodge, push: -1 };
  }
}
