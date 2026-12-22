import { angleTo, BACK, hides, middle, pushOut, RADIUS, ROAD, van, wallBetween, WIDE } from '../src/hotel.ts';
import type { Match, Person, Trap } from '../src/match.ts';
import { isOut } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';

export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

// --- Finding a way round the hotel, for the scripted crew and the map's own tests ---

const CELL = 0.5;
const COLS = Math.round((WIDE * 2) / CELL);
const ROWS = Math.round((BACK - ROAD) / CELL);
const spot = (i: number) => ({ x: -WIDE + ((i % COLS) + 0.5) * CELL, z: ROAD + (Math.floor(i / COLS) + 0.5) * CELL });
const cellOf = (x: number, z: number) =>
  Math.min(ROWS - 1, Math.max(0, Math.floor((z - ROAD) / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((x + WIDE) / CELL)));
/** Whether someone can stand in the middle of each cell without being pushed out of something. */
const open = Array.from({ length: COLS * ROWS }, (_, i) => {
  const at = spot(i);
  const b = { ...at };
  pushOut(b, RADIUS);
  return Math.hypot(b.x - at.x, b.z - at.z) < 0.05;
});

/** Steps from every cell to a spot (or anywhere within `reach` of it), or Infinity if it can't be walked to. */
export function stepsTo(x: number, z: number, reach = 0.8): Float64Array {
  const steps = new Float64Array(COLS * ROWS).fill(Infinity);
  let edge: number[] = [];
  open.forEach((free, i) => {
    const at = spot(i);
    if (free && Math.hypot(at.x - x, at.z - z) <= reach) {
      steps[i] = 0;
      edge.push(i);
    }
  });
  while (edge.length > 0) {
    const next: number[] = [];
    for (const i of edge) {
      const col = i % COLS;
      for (const j of [col > 0 ? i - 1 : -1, col < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) {
        if (j < 0 || j >= open.length || !open[j] || steps[j]! <= steps[i]! + 1) continue;
        steps[j] = steps[i]! + 1;
        next.push(j);
      }
    }
    edge = next;
  }
  return steps;
}
export const walkSteps = (from: { x: number; z: number }, steps: Float64Array) => steps[cellOf(from.x, from.z)]!;

/** How good a scripted kid is: seconds to find each hidden ghost, seconds between presses, and walking speed (up to 1). */
export interface Pace { search: number; press: number; walk: number }
/** Knows where everything is and never dithers. */
export const QUICK: Pace = { search: 0, press: 0.6, walk: 1 };
/** A guess at people: they look for ghosts by their scanners, and think before they press. */
export const PEOPLE: Pace = { search: 14, press: 2, walk: 0.85 };

/**
 * A scripted kid who plays the whole game through the same `steer` and `use` a browser sends:
 * fetches a trap, slides it near a ghost, flushes the ghost out, drags it over and banks it.
 * Partners work on the same ghost with the same trap.
 */
export class Kid {
  readonly id: string;
  private team: number;
  private leads: boolean;
  private map: { key: string; steps: Float64Array } = { key: '', steps: new Float64Array(0) };
  private aim = 0;
  private useAt = 0;
  /** When it will have found the ghost it's after, and which that is. */
  private foundAt = 0;
  private after = -1;
  private pace: Pace;

  constructor(id: string, index: number, pace: Pace = QUICK) {
    this.id = id;
    this.pace = pace;
    this.team = index >> 1;
    this.leads = index % 2 === 0;
  }

  think(m: Match): void {
    const p = m.find(this.id);
    if (!p || m.phase !== 'play') return;
    const trap = m.traps[this.team]!;
    const carried = m.carriedBy(p);
    const friend = m.players.find((o) => o !== p && m.isSlimed(o) && Math.hypot(o.x - p.x, o.z - p.z) < 2.2);
    if (friend && !carried) this.use(m, p.aim);

    if (carried?.state === 'full') return this.go(m, p, { x: van.x1 + 1, z: (van.z0 + van.z1) / 2 }, 1.2, () => this.use(m, p.aim));
    const ghost = this.pick(m, p, trap);
    // Bank a full one first.
    if (trap.state === 'full') {
      if (this.leads) return this.go(m, p, trap, 1.4, () => this.use(m, p.aim));
      return ghost ? this.hunt(m, p, ghost, null) : this.stay(m, p);
    }
    if (!ghost) return this.stay(m, p);
    if (ghost.id !== this.after) {
      this.after = ghost.id;
      this.foundAt = m.now + (ghost.mode === 'hidden' ? this.pace.search : 0);
    }
    if (ghost.mode === 'hidden' && m.now < this.foundAt) return this.stay(m, p);
    const at = ghost.mode === 'hidden' ? middle(hides[ghost.hide]!) : ghost;
    if (carried) {
      // Close enough, with a clear run: slide it that way.
      return this.go(m, p, at, 5.5, () => {
        const left = this.turn(p, Math.atan2(at.x - p.x, at.z - p.z));
        m.steer(this.id, 0, 0, this.aim, false, 0);
        if (left < 0.2) this.use(m, this.aim);
      }, true);
    }
    const placed = !trap.home && trap.carrier === null && Math.hypot(trap.x - at.x, trap.z - at.z) < 9 && !wallBetween(trap.x, trap.z, at.x, at.z);
    if (this.leads && trap.carrier === null && p.lock === null) {
      if (trap.state === 'closed' && (trap.home || !placed || Math.hypot(trap.x - p.x, trap.z - p.z) < 6)) {
        return this.go(m, p, trap, 1.4, () => this.use(m, p.aim));
      }
      if (trap.state === 'open' && !placed) return this.go(m, p, trap, 1.4, () => this.use(m, p.aim));
    }
    this.hunt(m, p, ghost, trap.state === 'open' ? trap : null);
  }

  private pick(m: Match, p: Person, trap: Trap): Ghost | null {
    if (p.lock) return p.lock;
    const partner = m.players.find((o) => o !== p && o.lock && Math.hypot(o.x - p.x, o.z - p.z) < 12);
    if (partner && !this.leads) return partner.lock;
    const from = trap.home ? p : trap;
    return m.ghosts
      .filter((g) => (g.mode === 'hidden' || isOut(g)) && !m.holding(g).some((o) => m.players.indexOf(o) >> 1 !== this.team))
      .sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[this.team === 1 ? 1 : 0]
      ?? m.ghosts.find((g) => g.mode === 'hidden' || isOut(g)) ?? null;
  }

  private hunt(m: Match, p: Person, g: Ghost, trap: Trap | null): void {
    if (p.lock) {
      const drag = m.holding(g).length >= 2 || g.sleepy;
      if (drag && trap) {
        // Point at the trap from a few steps back, and the ghost comes round over it.
        this.turn(p, Math.atan2(trap.x - p.x, trap.z - p.z));
        const far = Math.hypot(trap.x - p.x, trap.z - p.z);
        const want = far > 3.8 ? 1 : far < 2.8 ? -1 : 0;
        const way = Math.atan2(trap.x - p.x, trap.z - p.z);
        return m.steer(this.id, Math.sin(way) * want, Math.cos(way) * want, this.aim, true, 0);
      }
      this.turn(p, Math.atan2(g.x - p.x, g.z - p.z));
      const far = Math.hypot(g.x - p.x, g.z - p.z) > 6 ? 1 : 0;
      return m.steer(this.id, Math.sin(this.aim) * far, Math.cos(this.aim) * far, this.aim, true, 0);
    }
    this.go(m, p, g, 5.5, () => {
      this.turn(p, Math.atan2(g.x - p.x, g.z - p.z));
      m.steer(this.id, 0, 0, this.aim, true, 0);
    }, true);
  }

  private stay(m: Match, p: Person): void {
    m.steer(this.id, 0, 0, p.aim, false, 0);
  }

  /** Walks to within `reach` of somewhere (and in sight of it, with `see`), then does `then`. */
  private go(m: Match, p: Person, to: { x: number; z: number }, reach: number, then: () => void, see = false): void {
    if (Math.hypot(to.x - p.x, to.z - p.z) <= reach && (!see || !wallBetween(p.x, p.z, to.x, to.z))) {
      m.steer(this.id, 0, 0, p.aim, false, 0);
      then();
      return;
    }
    const straight = Math.atan2(to.x - p.x, to.z - p.z);
    if (Math.hypot(to.x - p.x, to.z - p.z) < 2.4 && !wallBetween(p.x, p.z, to.x, to.z)) {
      m.steer(this.id, Math.sin(straight) * this.pace.walk, Math.cos(straight) * this.pace.walk, p.aim, false, 0);
      return;
    }
    const key = `${Math.round(to.x)},${Math.round(to.z)}`;
    if (this.map.key !== key) this.map = { key, steps: stepsTo(to.x, to.z, 2) };
    let best = Infinity;
    let way = { x: to.x, z: to.z };
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const step = { x: p.x + Math.sin(angle) * 0.8, z: p.z + Math.cos(angle) * 0.8 };
      const left = walkSteps(step, this.map.steps) + Math.abs(angleTo(p.yaw, angle)) * 0.1;
      if (left < best) [best, way] = [left, step];
    }
    const angle = Math.atan2(way.x - p.x, way.z - p.z);
    this.turn(p, angle);
    m.steer(this.id, Math.sin(angle) * this.pace.walk, Math.cos(angle) * this.pace.walk, this.aim, false, 0);
  }

  /** Turns to look somewhere, no faster than a person would. Returns how far is left to turn. */
  private turn(p: Person, to: number): number {
    const left = angleTo(p.aim, to);
    this.aim = p.aim + Math.max(-0.2, Math.min(0.2, left));
    return Math.abs(left);
  }

  /** Presses Use, but not over and over. */
  private use(m: Match, aim: number): void {
    if (m.now < this.useAt) return;
    this.useAt = m.now + this.pace.press;
    m.use(this.id, aim);
  }
}

/** Plays a whole game with a scripted crew, and returns how long the last floor took. */
export function playGame(match: Match, pace = QUICK, limit = 1200): number {
  const kids = match.players.map((p, i) => new Kid(p.id, i, pace));
  while (!match.finished && match.now < limit) {
    for (const kid of kids) kid.think(match);
    match.tick();
  }
  return match.seconds;
}
