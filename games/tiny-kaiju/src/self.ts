import { angleTo, BODY_KEYS, hop, onGround, step } from './physics.ts';
import type { Body } from './physics.ts';
import type { Going, PlayerView } from './shared.ts';
import type { Building } from './town.ts';
import { groundAt } from './town.ts';
import { STEP_UP } from './tuning.ts';

/**
 * Moves your own monster straight away, before the server has heard about it.
 * The server's answer is always a little old, so it's compared with where we
 * were back then, and any difference is blended in.
 */

/** Further out than this means something happened that we couldn't know about. */
const BIG_MISS = 3.5;
const KEEP_MS = 1500;
/** How much of a difference is put right with each answer. */
const SHARE = 0.2;

const copy = (b: Body): Body => Object.fromEntries(BODY_KEYS.map((key) => [key, b[key]])) as unknown as Body;

export class Self {
  body: Body;
  /** How many times we'd been sent flying or sliding, the last we heard. */
  private flung: number;
  private past: (Body & { at: number })[] = [];

  constructor(view: PlayerView) {
    this.body = copy(view);
    this.flung = view.flung;
  }

  canHop(town: readonly Building[]): boolean {
    return onGround(this.body, town);
  }

  hop(): void {
    hop(this.body);
  }

  step(move: [number, number], dt: number, now: number, going: Going, town: readonly Building[]): void {
    step(this.body, move[0], move[1], dt, going, town);
    this.past.push({ at: now, ...this.body });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** Jumps straight to where the server says, such as at the start of a round. */
  reset(view: PlayerView): void {
    this.body = copy(view);
    this.flung = view.flung;
    this.past = [];
  }

  /** `then` is the moment in our own past that the server's answer is about. Returns false for a big miss. */
  correct(view: PlayerView, then: number, town: readonly Building[]): boolean {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return true;
    if (Math.hypot(view.x - was.x, view.z - was.z) > BIG_MISS) return false;
    // Being knocked over or pushed is news to us, so take on all of that speed at once.
    const flung = view.flung !== this.flung;
    this.flung = view.flung;
    const { x, z } = this.body;
    const spots = [this.body, ...this.past.slice(i)];
    for (const key of BODY_KEYS) {
      const missed = key === 'yaw' ? angleTo(was.yaw, view.yaw) : view[key] - was[key];
      const fix = missed * (flung && key.startsWith('v') ? 1 : SHARE);
      for (const spot of spots) spot[key] += fix;
    }
    // Right by a wall, a tiny fix mustn't lift it up on top.
    if (groundAt(town, this.body.x, this.body.z) - this.body.y > STEP_UP) Object.assign(this.body, { x, z });
    if (this.body.y > -STEP_UP) this.body.y = Math.max(this.body.y, groundAt(town, this.body.x, this.body.z));
    return true;
  }
}
