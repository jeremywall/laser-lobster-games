import type { ItemKind } from './items.ts';
import { BODY_KEYS, hop, onGround, step } from './physics.ts';
import type { Body } from './physics.ts';
import { angleTo, groundAt } from './purse.ts';
import type { PlayerView } from './shared.ts';

/**
 * Moves your own player straight away, before the server has heard about it.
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
  private shoved: number;
  private past: (Body & { at: number })[] = [];

  constructor(view: PlayerView) {
    this.body = copy(view);
    this.shoved = view.shoved;
  }

  get canHop(): boolean {
    return onGround(this.body);
  }

  hop(kind: ItemKind): void {
    hop(this.body, kind);
  }

  step(move: [number, number], dt: number, now: number, kind: ItemKind, dizzy: boolean): void {
    step(this.body, move[0], move[1], dt, kind, dizzy);
    this.past.push({ at: now, ...this.body });
    while (this.past.length > 0 && now - this.past[0]!.at > KEEP_MS) this.past.shift();
  }

  /** Jumps straight to where the server says, such as at the start of a round. */
  reset(view: PlayerView): void {
    this.body = copy(view);
    this.shoved = view.shoved;
    this.past = [];
  }

  /** `then` is the moment in our own past that the server's answer is about. Returns false for a big miss. */
  correct(view: PlayerView, then: number): boolean {
    const i = this.past.findIndex((p) => p.at >= then);
    const was = this.past[i];
    if (!was || i === 0) return true;
    if (Math.hypot(view.x - was.x, view.z - was.z) > BIG_MISS) return false;
    // Being shoved is news to us, so take on all of that speed at once.
    const flung = view.shoved !== this.shoved;
    this.shoved = view.shoved;
    const spots = [this.body, ...this.past.slice(i)];
    for (const key of BODY_KEYS) {
      const missed = key === 'yaw' ? angleTo(was.yaw, view.yaw) : view[key] - was[key];
      const fix = missed * (flung && key.startsWith('v') ? 1 : SHARE);
      for (const spot of spots) spot[key] += fix;
    }
    this.body.y = Math.max(this.body.y, groundAt(this.body.x, this.body.z));
    return true;
  }
}
