import type { Bot } from '../src/bot.ts';
import { angleTo, middle, van } from '../src/hotel.ts';
import type { Match, Person, Trap } from '../src/match.ts';
import { isOut } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';
import { Way } from '../src/paths.ts';

export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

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
  private way = new Way();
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
    if (p && m.phase === 'vote') m.vote(this.id, 0);
    if (!p || m.phase !== 'play') return;
    const trap = m.traps[this.team]!;
    const carried = m.carriedBy(p);
    const friend = m.players.find((o) => o !== p && (m.isSlimed(o) || o.possessed !== null) && Math.hypot(o.x - p.x, o.z - p.z) < 2.2);
    if (friend && !carried) this.use(m, p.aim);

    if (carried && carried.ghosts.length > 0) return this.go(m, p, { x: van.x1 + 1, z: (van.z0 + van.z1) / 2 }, 1.2, () => this.use(m, p.aim));
    const ghost = this.pick(m, p, trap);
    // Bank a full one first.
    if (trap.ghosts.length > 0) {
      if (this.leads) return this.go(m, p, trap, 1.4, () => this.use(m, p.aim));
      return ghost ? this.hunt(m, p, ghost, null) : this.stay(m, p);
    }
    if (!ghost) return this.stay(m, p);
    if (ghost.id !== this.after) {
      this.after = ghost.id;
      this.foundAt = m.now + (ghost.mode === 'hidden' ? this.pace.search : 0);
    }
    if (ghost.mode === 'hidden' && m.now < this.foundAt) return this.stay(m, p);
    const at = ghost.mode === 'hidden' ? middle(m.floor.places[ghost.hide]!) : ghost;
    if (carried) {
      // Close enough, with a clear run: slide it that way.
      return this.go(m, p, at, 5.5, () => {
        const left = this.turn(p, Math.atan2(at.x - p.x, at.z - p.z));
        m.steer(this.id, 0, 0, this.aim, false, 0);
        if (left < 0.2) this.use(m, this.aim);
      }, true);
    }
    const placed = !trap.home && trap.carrier === null && Math.hypot(trap.x - at.x, trap.z - at.z) < 9 && !m.floor.wallBetween(trap.x, trap.z, at.x, at.z);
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
    if (Math.hypot(to.x - p.x, to.z - p.z) <= reach && (!see || !m.floor.wallBetween(p.x, p.z, to.x, to.z))) {
      m.steer(this.id, 0, 0, p.aim, false, 0);
      then();
      return;
    }
    const angle = this.way.toward(m.floor, p, to);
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

/** Plays a whole game with a scripted crew, and any bots, and returns how long the last round took. */
export function playGame(match: Match, pace = QUICK, bots: Bot[] = [], limit = 2400): number {
  const kids = match.players.filter((p) => !p.bot).map((p, i) => new Kid(p.id, i, pace));
  while (!match.finished && match.now < limit) {
    for (const kid of kids) kid.think(match);
    for (const bot of bots) bot.think(match, bots);
    match.tick();
  }
  return match.seconds;
}
