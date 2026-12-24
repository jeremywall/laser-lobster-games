import type { Match, Person } from './match.ts';
import { clamp, EDGE_X, EDGE_Z, pushOut } from './places.ts';
import type { Block, Place, Spot } from './places.ts';
import { speedWith } from './physics.ts';
import { TICK_MS } from './shared.ts';
import { gapTo, inShade, nearestOn, playerShadow } from './sun.ts';
import { FOOT_REACH, HOP_SECONDS, PLAYER_RADIUS } from './tuning.ts';

/**
 * A bot for one player. It runs for the nearest shadow and stomps on it, keeps its own shadow away from
 * rivals, slips into the shade for a moment when someone's after it, and fetches power-ups. It's meant to be
 * beaten: it sees everyone a little late, takes a moment to press, and sometimes forgets its own shadow.
 */

/** Seconds between a bot's decisions. */
const THINK_EVERY = 0.15;
/** How many ticks late it sees rivals, at the least and most. Each bot has its own. */
const LATE = [2, 5] as const;
/** How long it takes to press once it's on a shadow, at the least and most (random each time). */
const PRESS = [0.2, 0.7] as const;
/** How fast it runs, as a share of full speed, at the least and most. Each bot has its own, so people can outrun them. */
const PACE = [0.72, 0.9] as const;
/** Every few seconds it either minds its own shadow or gets carried away and forgets it. */
const MIND_LASTS = [1.5, 4] as const;
const FORGETS = 0.4;
/** A rival this close to being able to stomp its shadow is a worry, in meters, and how much that counts against the hunt. */
const WORRY = 2;
const WORRY_WORTH = 2;
/** How often it runs for the shade when it's worried and there's some near, and how long it hides there. */
const SHY = 0.5;
const HIDE_LASTS = [0.6, 1.8] as const;
const SHADE_NEAR = 6;
/** It leaves the shade with this much shade time left, so it seldom gets caught glowing. */
const SHADE_KEPT = 0.5;
/** How often it fancies a power-up that's appeared. It leaves it if this many rivals are nearer, or a shadow is this close. */
const FANCIES = 0.6;
const POWER_QUEUE = 2;
const PREY_CLOSE = 1.2;

/** With its shade time used up, it goes this far out of its way to stand in the sun. */
const SUN_WORTH = 1;

/** How far ahead it imagines each step, in seconds. */
const LOOK_AHEAD = 0.35;
/** How far round a building's corners it walks. */
const CORNER = PLAYER_RADIUS + 0.25;
/** Everything it thinks of doing next: standing still, and eight ways at a walk or sixteen at a run. */
const MOVES: [number, number][] = [
  [0, 0],
  ...Array.from({ length: 8 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 4) * 0.4, Math.sin((i * Math.PI) / 4) * 0.4]),
  ...Array.from({ length: 16 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]),
];

const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  readonly id: string;
  private readonly random: () => number;
  private readonly late: number;
  private readonly pace: number;
  private thinkAt = 0;
  private careful = true;
  private mindUntil = 0;
  private preyId: string | null = null;
  /** The last power-up it saw, and whether it wants it. */
  private powerUp: Spot | null = null;
  private fancies = false;
  /** When it will press, having found itself on a shadow. */
  private pressAt: number | null = null;
  /** The shade it's running for or standing in, and when it will leave. */
  private hideout: Spot | null = null;
  private hideUntil = 0;
  /** When it will next think about hiding, so it doesn't keep changing its mind. */
  private shyAt = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.late = Math.round(this.between(LATE));
    this.pace = this.between(PACE);
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me) return;
    if (match.phase !== 'play') {
      this.pressAt = this.hideout = this.preyId = null;
      return;
    }
    this.press(match, me);
    if (match.now < this.thinkAt) return;
    this.thinkAt = match.now + THINK_EVERY * (0.7 + this.random() * 0.6);
    if (match.now >= this.mindUntil) {
      this.mindUntil = match.now + this.between(MIND_LASTS);
      this.careful = this.random() >= FORGETS;
    }
    const goal = this.goal(match, me);
    const [x, z] = this.bestMove(match, me, goal);
    match.steer(this.id, x * this.pace, z * this.pace, 0);
  }

  /** A rival as this bot sees them: a little late, and guessing where they'll be `ahead` seconds from now. */
  private sees(p: Person, ahead: number): Spot {
    const now = p.past[Math.min(this.late, p.past.length - 1)] ?? p;
    const before = p.past[Math.min(this.late + 1, p.past.length - 1)] ?? now;
    const ticks = (ahead * 1000) / TICK_MS;
    return { x: now.x + (now.x - before.x) * ticks, z: now.z + (now.z - before.z) * ticks };
  }

  /** Stomps a moment after finding itself on a shadow, even if that shadow has just slipped away. */
  private press(match: Match, me: Person): void {
    if (me.landsAt !== null || me.stumbleUntil > match.now) {
      this.pressAt = null;
    } else if (this.pressAt !== null) {
      if (match.now < this.pressAt) return;
      this.pressAt = null;
      match.stomp(this.id);
    } else if (me.readyAt <= match.now && match.players.some((p) => p !== me && this.isOn(match, me, p))) {
      this.pressAt = match.now + this.between(PRESS);
    }
  }

  private isOn(match: Match, me: Person, p: Person): boolean {
    if (match.isHidden(p) || p.safeUntil > match.now + HOP_SECONDS) return false;
    return gapTo(playerShadow(this.sees(p, 0), match.sun, p.grown), me) <= FOOT_REACH;
  }

  // --- Where to go ---

  private goal(match: Match, me: Person): Spot {
    const hideout = this.hide(match, me);
    if (hideout) return hideout;
    const prey = this.prey(match, me);
    const { powerUp } = match;
    if (powerUp) {
      if (powerUp !== this.powerUp) {
        this.powerUp = powerUp;
        this.fancies = this.random() < FANCIES;
      }
      const away = far(me, powerUp);
      const nearer = match.players.filter((p) => far(p, powerUp) < away).length;
      if (this.fancies && nearer < POWER_QUEUE && (!prey || prey.away > PREY_CLOSE)) return powerUp;
    }
    return prey?.at ?? me;
  }

  /** The nearest shadow, counting ones that can't be stomped yet as further away. It sticks with one it's after. */
  private prey(match: Match, me: Person): { at: Spot; away: number } | null {
    let best: { at: Spot; away: number; id: string } | null = null;
    for (const p of match.players) {
      if (p === me) continue;
      const there = this.sees(p, Math.min(0.5, far(me, p) / 10));
      const shadow = playerShadow(there, match.sun, p.grown);
      // Along the shadow, clear of the rival's own body and not quite at the tip.
      const near = nearestOn(shadow, me);
      const long = far({ x: shadow.x0, z: shadow.z0 }, { x: shadow.x1, z: shadow.z1 });
      const along = clamp(far(there, near), Math.min(long, PLAYER_RADIUS * 2), long);
      const onShadow = { x: there.x + match.sun.dx * along, z: there.z + match.sun.dz * along };
      const at = isSolid(onShadow, match.place) ? this.beside(match, me, there) : onShadow;
      let away = far(me, at) + Math.max(0, p.safeUntil - match.now) * 4;
      if (match.isHidden(p)) away += 5;
      if (p.id === this.preyId) away -= 1.5;
      if (!best || away < best.away) best = { at, away, id: p.id };
    }
    this.preyId = best?.id ?? null;
    return best;
  }

  /** Right by a rival, to one side of their shadow, for when the rest of it falls on a building. */
  private beside(match: Match, me: Person, rival: Spot): Spot {
    const { dx, dz } = match.sun;
    const [a, b] = [1, -1].map((side): Spot => {
      const spot = { x: rival.x - dz * side * PLAYER_RADIUS * 2, z: rival.z + dx * side * PLAYER_RADIUS * 2 };
      pushOut(spot, match.place);
      return spot;
    }) as [Spot, Spot];
    return far(me, a) < far(me, b) ? a : b;
  }

  /** Runs for nearby shade when someone's after its shadow, and stays there for a moment. */
  private hide(match: Match, me: Person): Spot | null {
    const left = me.usedUp ? 0 : me.shade;
    if (this.hideout) {
      if (left > SHADE_KEPT && match.now < this.hideUntil && inShade(match.shade, this.hideout)) return this.hideout;
      this.hideout = null;
    }
    if (match.now < this.shyAt || left < SHADE_KEPT + HIDE_LASTS[0] || !this.careful || this.danger(match, me, me) <= 0) return null;
    this.shyAt = match.now + 1.5;
    if (this.random() >= SHY) return null;
    const spots = match.shade.map((s): Spot => {
      const ends = 'corners' in s ? s.corners : [{ x: s.x0, z: s.z0 }, { x: s.x1, z: s.z1 }];
      const spot = { x: ends.reduce((sum, p) => sum + p.x, 0) / ends.length, z: ends.reduce((sum, p) => sum + p.z, 0) / ends.length };
      pushOut(spot, match.place);
      return spot;
    }).filter((s) => far(s, me) < SHADE_NEAR && inShade(match.shade, s));
    if (spots.length === 0) return null;
    this.hideout = spots.reduce((best, s) => (far(s, me) < far(best, me) ? s : best));
    this.hideUntil = match.now + far(this.hideout, me) / (speedWith(me.power?.kind) * this.pace) + this.between(HIDE_LASTS);
    return this.hideout;
  }

  /** Of a few steps it could take, the one that gets nearest its goal while keeping its shadow out of reach. */
  private bestMove(match: Match, me: Person, goal: Spot): [number, number] {
    const clear = { x: goal.x, z: goal.z };
    pushOut(clear, match.place);
    const target = wayRound(me, clear, match.place);
    const reach = speedWith(me.power?.kind) * this.pace * LOOK_AHEAD;
    let best = MOVES[0]!;
    let bestCost = Infinity;
    for (const move of MOVES) {
      const spot = { x: me.x + move[0] * reach, z: me.z + move[1] * reach };
      pushOut(spot, match.place);
      const cost = far(spot, target) + (this.careful ? this.danger(match, me, spot) * WORRY_WORTH : 0)
        // Shade is no use now, and only the sun brings it back.
        + (me.usedUp && inShade(match.shade, spot) ? SUN_WORTH : 0);
      if (cost < bestCost - 1e-6) [best, bestCost] = [move, cost];
    }
    return best;
  }

  /** How worried it would be about its shadow, standing at `spot`: 0 is not at all. */
  private danger(match: Match, me: Person, spot: Spot): number {
    if (match.cloudy) return 0;
    if (me.safeUntil > match.now + LOOK_AHEAD || me.power?.kind === 'umbrella') return 0;
    if (!me.usedUp && me.shade > SHADE_KEPT && inShade(match.shade, spot)) return 0;
    const shadow = playerShadow(spot, match.sun, me.grown);
    let worry = 0;
    for (const p of match.players) {
      if (p === me || p.stumbleUntil > match.now + LOOK_AHEAD) continue;
      const close = Math.max(0, WORRY + FOOT_REACH - gapTo(shadow, this.sees(p, LOOK_AHEAD)));
      // Someone who's just stomped is less of a worry until they can again.
      worry += close * (p.readyAt > match.now + 0.5 ? 0.4 : 1);
    }
    return worry;
  }
}

/** Whether a spot is inside a building. */
const isSolid = ({ x, z }: Spot, { blocks }: Place) => blocks.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

/** The next spot to walk to on the way there: the spot itself, or the best corner of a building that's in the way. */
export function wayRound(from: Spot, to: Spot, { blocks }: Place): Spot {
  // With two in the way, the nearest first.
  const inTheWay = blocks.filter((b) => crosses(from, to, b));
  if (inTheWay.length === 0) return to;
  const block = inTheWay.reduce((best, b) => (entry(from, to, b) < entry(from, to, best) ? b : best));
  const corners = [block.x0 - CORNER, block.x1 + CORNER]
    .flatMap((x) => [block.z0 - CORNER, block.z1 + CORNER].map((z) => ({ x, z })))
    .filter((c) => Math.abs(c.x) < EDGE_X - PLAYER_RADIUS && Math.abs(c.z) < EDGE_Z - PLAYER_RADIUS);
  /** How far it is from a corner, going past one more if need be. */
  const onward = (c: Spot) => (crosses(c, to, block)
    ? Math.min(...corners.filter((d) => d !== c && !crosses(c, d, block)).map((d) => far(c, d) + far(d, to)))
    : far(c, to));
  const ways = corners.filter((c) => !crosses(from, c, block)).map((c) => ({ c, long: far(from, c) + onward(c) }));
  return ways.sort((a, b) => a.long - b.long)[0]?.c ?? to;
}

/** Whether a straight line between two spots passes too close to a building to walk. */
const crosses = (a: Spot, b: Spot, block: Block) => entry(a, b, block) < Infinity;

/** How far along the line between two spots, from 0 to 1, it first gets too close to a building. Infinity if it never does. */
function entry(a: Spot, b: Spot, block: Block): number {
  // A little less than a player's radius, so someone sliding along a side isn't always "in the way".
  const gap = PLAYER_RADIUS - 0.05;
  let start = 0;
  let end = 1;
  for (const [from, to, low, high] of [
    [a.x, b.x, block.x0 - gap, block.x1 + gap], [a.z, b.z, block.z0 - gap, block.z1 + gap],
  ] as const) {
    if (Math.abs(to - from) < 1e-9) {
      if (from <= low || from >= high) return Infinity;
      continue;
    }
    const [t0, t1] = [(low - from) / (to - from), (high - from) / (to - from)];
    start = Math.max(start, Math.min(t0, t1));
    end = Math.min(end, Math.max(t0, t1));
  }
  return start < end ? start : Infinity;
}
