import { isMoving, momentAt } from './ghosts.ts';
import { ALL_SHUT, awayFrom, inside } from './house.ts';
import type { Mansion, Openings, Spot, Walks } from './house.ts';
import type { Match, Person } from './match.ts';
import { closest, speedWith } from './physics.ts';
import { DT, TICK_MS } from './shared.ts';
import { canReach, CHANDELIER_LANDS, isGoing } from './things.ts';
import type { Thing } from './things.ts';
import {
  CARRY_MOST, CHANDELIER_REACH, DASH_SECONDS, DASH_SPEED, GHOST_REACH, HARMLESS_SECONDS, PLAYER_RADIUS, ROUND_SECONDS,
} from './tuning.ts';

/**
 * A bot for one player. It fetches the treasure that's most worth the walk, takes it home, and dodges rivals'
 * ghosts by where they're about to be, which everyone can see from the trails. It's meant to be beaten: it walks
 * slower than people, sees living rivals late, and every so often it gets carried away and forgets to look out.
 * It has the odd go at a lever or rope, and some bots plan ahead and stand on a plate for their ghost to hold
 * down in later rounds.
 */

/** Seconds between a bot's decisions. */
const THINK_EVERY = 0.15;
/** How many ticks late it sees living rivals, at the least and most. Each bot has its own. */
const LATE = [3, 6] as const;
/** How fast it walks, as a share of full speed, at the least and most. Each bot has its own. */
const PACE = [0.66, 0.86] as const;
/** After picking something up or scoring it, it often dawdles for a moment, at the least and most. */
const DAWDLES = 0.5;
const DAWDLE = [0.3, 1] as const;
/** Every few seconds it either minds the ghosts and traps, or forgets about them. */
const MIND_LASTS = [1.5, 4] as const;
const FORGETS = 0.35;
/** It heads home with this many seconds to spare, at the least and most (random each round). Too few, and it's late. */
const SPARE = [-0.4, 3] as const;
/** How much the nearest rival being nearer puts it off a piece, and how much it likes to stick with the one it's after. */
const BEATEN = 0.45;
const STICKS = 1.35;
/** With something in its hands and home this close, it drops it off, in meters. */
const HOME_NEAR = 4;
/** In the dark it only notices treasure this close. */
const SEES_IN_DARK = 3;
/** Each time it thinks with a rival to dash into, or a thing to set off on one, it does it this often. */
const DASHES_AT = 0.3;
const DASHES_HOME = 0.05;
const TRAPS = 0.45;
/** How often in a round it means to set something off for no good reason, once it's within this walk of it. */
const MISCHIEF = 0.7;
const MISCHIEF_WALK = 6;
/** How many of them plan on the vault, and how long they stand on a plate. */
const PLANNERS = 0.25;
const PLATE_SECONDS = 9;

/** How far ahead it looks for ghosts, in ticks, and how much room it gives them. */
const LOOK_AHEAD = [3, 6, 9, 12] as const;
const ROOM = GHOST_REACH + 0.45;
/** How much danger counts against going the way it wants. */
const DREAD = 12;
/** Everything it thinks of doing next: standing still, or sixteen ways to go. */
const MOVES: readonly (readonly [number, number])[] = [
  [0, 0], ...Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const),
];

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

type Goal =
  | { kind: 'treasure'; id: number; at: Spot }
  | { kind: 'home' | 'plate' | 'mischief' | 'wait'; at: Spot };

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  private readonly late: number;
  private readonly pace: number;
  /** If it plans on the vault: when it stands on a plate, in seconds into the round. */
  private readonly plan: number | null;
  private round = 0;
  private spare = 0;
  /** The thing it means to go and set off this round, when, and how far it'll walk for it. */
  private mischief: { thing: number; at: number; walk: number } | null = null;
  private thinkAt = 0;
  private careful = true;
  private mindUntil = 0;
  private after: number | null = null;
  /** How many pieces it had picked up and scored when it last thought. */
  private busy = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.late = Math.round(this.between(LATE));
    this.pace = this.between(PACE);
    this.plan = random() < PLANNERS ? this.between([8, 14]) : null;
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  /** Call it once a tick, before the match's own tick. */
  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || match.phase !== 'play') return;
    if (match.round !== this.round) this.startRound(match);
    if (match.now < this.thinkAt || match.isOut(me)) return;
    this.thinkAt = match.now + THINK_EVERY * (0.7 + this.random() * 0.6);
    if (me.picked + me.scored > this.busy) {
      this.busy = me.picked + me.scored;
      if (this.random() < DAWDLES) {
        this.thinkAt = match.now + this.between(DAWDLE);
        match.steer(this.id, 0, 0, 0);
        return;
      }
    }
    if (match.now >= this.mindUntil) {
      this.mindUntil = match.now + this.between(MIND_LASTS);
      this.careful = this.random() >= FORGETS;
    }
    // Someone shut in the vault can still walk out of it.
    const openings: Openings = inside(me, match.mansion.vault) ? { ...match.openings, vault: true } : match.openings;
    const walks = match.mansion.walksFrom(me, openings);
    const goal = this.goal(match, me, walks);
    this.useThings(match, me, goal);
    const path = goal.kind === 'wait' ? [] : walks.path(goal.at);
    const next = this.nextSpot(match.mansion, me, path, goal.at, openings);
    const [x, z] = this.bestMove(match, me, next, openings);
    match.steer(this.id, x * this.pace, z * this.pace, 0);
    this.dash(match, me, goal, next, openings);
  }

  private startRound(match: Match): void {
    this.round = match.round;
    this.thinkAt = match.now + this.random() * 0.4;
    this.spare = this.between(SPARE);
    this.after = null;
    this.mischief = this.random() < MISCHIEF
      ? { thing: Math.floor(this.random() * match.mansion.things.length), at: this.between([3, ROUND_SECONDS - 8]), walk: MISCHIEF_WALK } : null;
  }

  /** A living rival, as this bot sees them: a little late, and guessing where they'll be `ahead` seconds from now. */
  private sees(p: Person, ahead = 0): Spot {
    const now = p.past[Math.min(this.late, p.past.length - 1)] ?? p;
    const before = p.past[Math.min(this.late + 1, p.past.length - 1)] ?? now;
    const ticks = this.late + (ahead * 1000) / TICK_MS;
    return { x: now.x + (now.x - before.x) * ticks, z: now.z + (now.z - before.z) * ticks };
  }

  // --- Where to go ---

  private goal(match: Match, me: Person, walks: Walks): Goal {
    const home = match.doorOf(me);
    const speed = (pieces: number) => speedWith(pieces) * this.pace;
    const left = ROUND_SECONDS - match.played * DT;
    const homeWalk = walks.to(home);
    const goHome: Goal = { kind: 'home', at: home };
    const holding = me.carrying.length;
    if (holding > 0 && (holding >= CARRY_MOST || homeWalk < HOME_NEAR || left - homeWalk / speed(holding) < this.spare)) return goHome;

    const plate = this.plateToHold(match, me, walks);
    if (plate) return plate;
    if (this.mischief && holding === 0 && match.played * DT > this.mischief.at) {
      const thing = match.mansion.things[this.mischief.thing]!;
      if (!isGoing(match.house.things[this.mischief.thing]) && walks.to(beside(match.mansion, thing, me)) < this.mischief.walk) return { kind: 'mischief', at: beside(match.mansion, thing, me) };
    }

    const dark = match.mansion.things.flatMap((t, i) => (t.kind === 'lights' && isGoing(match.house.things[i]) ? [t.room] : []));
    let best: Goal | null = null;
    let bestWorth = 0;
    for (const piece of match.treasure) {
      const walk = walks.to(piece);
      if (walk === Infinity || (walk > SEES_IN_DARK && dark.includes(match.mansion.roomAt(piece)))) continue;
      // Not if there isn't time to get it home.
      if (walk / speed(holding) + far(piece, home) / speed(holding + 1) > left - Math.max(0, this.spare)) continue;
      const beaten = match.players.some((p) => p !== me && !match.isOut(p) && p.carrying.length < CARRY_MOST && far(this.sees(p), piece) < walk - 0.5);
      const worth = (piece.worth / (walk + 2.5)) * (beaten ? BEATEN : 1) * (piece.id === this.after ? STICKS : 1);
      if (worth > bestWorth) [best, bestWorth] = [{ kind: 'treasure', id: piece.id, at: piece }, worth];
    }
    this.after = best?.kind === 'treasure' ? best.id : null;
    if (best) return best;
    if (holding > 0) return goHome;
    // Nothing left to fetch, so it makes a nuisance of itself instead.
    if (!this.mischief || this.mischief.walk < Infinity || isGoing(match.house.things[this.mischief.thing])) {
      this.mischief = { thing: Math.floor(this.random() * match.mansion.things.length), at: 0, walk: Infinity };
    }
    return { kind: 'wait', at: me };
  }

  /**
   * Some bots stand on one plate, and then on the other at the same time in the next round. After that their
   * ghosts open the vault for them (and for everyone else).
   */
  private plateToHold(match: Match, me: Person, walks: Walks): Goal | null {
    if (this.plan === null || match.round > 2 || me.carrying.length > 0) return null;
    const time = match.played * DT;
    const { plates } = match.mansion;
    const plate = plates[(match.round + me.door) % plates.length]!;
    const arrives = time + walks.to(plate) / (speedWith(0) * this.pace);
    return arrives >= this.plan && time < this.plan + PLATE_SECONDS ? { kind: 'plate', at: plate } : null;
  }

  // --- Getting there ---

  /** The furthest spot along the path it can walk straight to. */
  private nextSpot(mansion: Mansion, me: Person, path: readonly Spot[], end: Spot, openings: Openings): Spot {
    if (path.length === 0) return end;
    const ahead = [...path.slice(0, 9), ...(path.length < 9 ? [end] : [])];
    return ahead.findLast((spot) => isStraight(mansion, me, spot, openings)) ?? path[0]!;
  }

  /** Of a few steps it could take, the one that gets nearest the next spot without meeting a ghost or a trap. */
  private bestMove(match: Match, me: Person, next: Spot, openings: Openings): readonly [number, number] {
    const away = far(me, next);
    const speed = speedWith(me.carrying.length) * this.pace;
    const straight: [number, number] = away < 0.15 ? [0, 0] : [(next.x - me.x) / away, (next.z - me.z) / away];
    if (!this.careful) return straight;
    let best: readonly [number, number] = straight;
    let bestCost = Infinity;
    for (const move of [straight, ...MOVES]) {
      let danger = 0;
      let was: Spot = me;
      for (const ticks of LOOK_AHEAD) {
        const at = { x: me.x + move[0] * speed * ticks * DT, z: me.z + move[1] * speed * ticks * DT };
        match.mansion.pushOut(at, openings);
        danger += this.danger(match, me, was, at, ticks) / ticks;
        was = at;
      }
      // Going the right way is best, then standing still, then going the wrong way.
      const cost = Math.hypot(move[0] - straight[0], move[1] - straight[1]) + danger * DREAD;
      if (cost < bestCost - 1e-6) [best, bestCost] = [move, cost];
    }
    return best;
  }

  /** How bad it'd be to walk from one spot to another over the ticks up to `ahead` from now: 0 is not at all. */
  private danger(match: Match, me: Person, from: Spot, to: Spot, ahead: number): number {
    let worst = 0;
    const tick = match.played + ahead;
    if (!match.isSafe(me) && tick * DT > HARMLESS_SECONDS) {
      for (const ghost of match.ghosts) {
        if (ghost.owner === me.id || !isMoving(ghost, tick)) continue;
        const [a, b] = [momentAt(ghost, tick - LOOK_AHEAD[0]), momentAt(ghost, tick)];
        if (a && b) worst = Math.max(worst, 1 - closest(from, to, a, b) / ROOM);
      }
    }
    match.mansion.things.forEach((thing, i) => {
      const ticks = match.house.things[i];
      if (!isGoing(ticks)) return;
      if (thing.kind === 'trapdoor' && inside(to, grown(thing.hole))) worst = Math.max(worst, 1);
      if (thing.kind === 'chandelier' && ticks! < CHANDELIER_LANDS) worst = Math.max(worst, 1 - far(to, thing.at) / (CHANDELIER_REACH + 0.4));
    });
    return worst;
  }

  // --- Buttons ---

  /** Dashes into rivals who've something to lose, and now and then just to get home quicker. */
  private dash(match: Match, me: Person, goal: Goal, next: Spot, openings: Openings): void {
    if (me.dash || me.readyAt > match.now) return;
    const reach = DASH_SPEED * DASH_SECONDS;
    for (const p of match.players) {
      if (p === me || p.carrying.length === 0 || match.isOut(p) || match.isSafe(p)) continue;
      const there = this.sees(p, 0.1);
      const away = far(me, there);
      if (away > reach * 0.9 || away < 0.2 || !isStraight(match.mansion, me, there, openings) || this.random() >= DASHES_AT) continue;
      match.dash(this.id, there.x - me.x, there.z - me.z);
      return;
    }
    if (goal.kind === 'home' && far(me, next) > reach + 0.5 && this.random() < DASHES_HOME) match.dash(this.id, next.x - me.x, next.z - me.z);
  }

  /** Sets something off if a rival's about to be in the way of it, or if that's what it came for. */
  private useThings(match: Match, me: Person, goal: Goal): void {
    match.mansion.things.forEach((thing, i) => {
      if (isGoing(match.house.things[i]) || !canReach(match.mansion, me, thing)) return;
      if (goal.kind === 'mischief' && this.mischief?.thing === i) {
        this.mischief = null;
        match.use(this.id, i);
      } else if (match.players.some((p) => p !== me && !match.isOut(p) && this.wouldCatch(thing, p)) && this.random() < TRAPS) {
        match.use(this.id, i);
      }
    });
  }

  private wouldCatch(thing: Thing, p: Person): boolean {
    if (thing.kind === 'trapdoor') return inside(this.sees(p, 0.4), thing.hole);
    if (thing.kind === 'chandelier') return far(this.sees(p, 0.6), thing.at) < CHANDELIER_REACH * 0.8;
    return false;
  }
}

/** A trapdoor's hole and a bit more. */
const grown = (b: { x0: number; x1: number; z0: number; z1: number }) => ({ x0: b.x0 - 0.2, x1: b.x1 + 0.2, z0: b.z0 - 0.2, z1: b.z1 + 0.2 });

/** Somewhere to stand to use a thing, on this side of it. */
function beside(mansion: Mansion, thing: Thing, me: Spot): Spot {
  const spot = { x: thing.x, z: thing.z };
  if (thing.kind === 'passage') {
    const along = mansion.passages[thing.passage]!.upright ? 'x' : 'z';
    spot[along] += (me[along] < thing[along] ? -1 : 1) * 0.9;
  }
  mansion.pushOut(spot, ALL_SHUT);
  return spot;
}

/** Whether someone could walk between two spots in a straight line. */
function isStraight(mansion: Mansion, from: Spot, to: Spot, openings: Openings): boolean {
  const solid = mansion.solid(openings);
  const steps = Math.ceil(far(from, to) / 0.15);
  for (let i = 1; i <= steps; i++) {
    const at = { x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps };
    if (solid.some((b) => awayFrom(at, b) < PLAYER_RADIUS - 0.06)) return false;
  }
  return true;
}

