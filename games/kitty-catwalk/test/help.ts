import { Match } from '../src/match.ts';
import type { Random } from '../src/random.ts';

/** The same dice every time for the same seed. */
export function dice(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/** A match, with a clock that jumps to the next deadline. */
export class Game {
  now = 1000;
  readonly match: Match;
  constructor(players: number, seed = 1) {
    this.match = new Match(ids(players), this.now, dice(seed));
  }
  /** Waits for the next thing to happen by itself. */
  next() {
    this.now = this.match.dueAt;
    this.match.advance(this.now);
  }
  until(phase: Match['phase']) {
    for (let i = 0; this.match.phase !== phase && !this.match.finished && i < 50; i++) this.next();
  }
  view(id: string) { return this.match.view(id, this.now); }
  /** Everyone dresses all their parts with whatever `choose` says, and says they're done. */
  dress(choose: (part: string, choices: string[]) => string) {
    this.until('dress');
    const { round, players } = { round: this.match.round, players: this.view('p1').team.map((t) => t.id) };
    for (const id of players) {
      for (const { part, choices } of this.view(id).mine!) this.match.pick(id, round, part, choose(part, choices));
      this.match.finishPicking(id, round, this.now);
    }
  }
}
