import type { Match } from './match.ts';
import { CENTER, TICK_MS } from './shared.ts';

/** Seconds between a bot's decisions, so it reacts a bit like a person. */
const THINK_EVERY = 0.2;
/** Closer than this to the edge, a bot heads back to the middle first. */
const EDGE_FEAR = 9;
/** Where it guesses it will be this far ahead, in seconds, when checking the edge. */
const LOOK_AHEAD = 0.6;
/** Starts charging when a target is this close, and lets go when this close. */
const CHARGE_RANGE = 22;
const SHOVE_RANGE = 13;
/** Lets go anyway after holding a full charge this long. */
const MAX_HOLD = 1.6;

export class Bot {
  private thinkAt = 0;
  private holding = 0;
  /** How full a charge this bot waits for, picked fresh each time. */
  private wants = 0.6;

  readonly id: string;
  private random: () => number;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || !me.alive || match.phase !== 'sumo') {
      this.holding = 0;
      return;
    }
    if (me.chargeFrom !== null) this.holding += TICK_MS / 1000;
    if (match.now < this.thinkAt) return;
    this.thinkAt = match.now + THINK_EVERY * (0.7 + this.random() * 0.6);

    // Where it'll slide to if it does nothing.
    const aheadX = me.x + me.vx * LOOK_AHEAD;
    const aheadY = me.y + me.vy * LOOK_AHEAD;
    const fromMiddle = Math.hypot(aheadX - CENTER, aheadY - CENTER);
    if (fromMiddle > match.berg - EDGE_FEAR) {
      // Too close to the water: scramble back, and cancel any shove so it can move.
      if (me.chargeFrom !== null) this.letGo(match);
      match.steer(this.id, CENTER - aheadX, CENTER - aheadY);
      return;
    }

    const target = match.players
      .filter((p) => p.alive && p !== me)
      .map((p) => ({ p, distance: Math.hypot(p.x - me.x, p.y - me.y) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (!target) {
      match.steer(this.id, CENTER - me.x, CENTER - me.y);
      return;
    }
    // Aim a little ahead of where the target is sliding.
    const aimX = target.p.x + target.p.vx * 0.2 - me.x;
    const aimY = target.p.y + target.p.vy * 0.2 - me.y;
    match.steer(this.id, aimX, aimY);

    const charge = match.chargeOf(me);
    if (charge < 0) {
      if (target.distance < CHARGE_RANGE) {
        this.wants = 0.35 + this.random() * 0.65;
        match.charge(this.id);
      }
    } else if ((charge >= this.wants && target.distance < SHOVE_RANGE) || this.holding > MAX_HOLD) {
      this.letGo(match);
    }
  }

  private letGo(match: Match) {
    match.shove(this.id);
    this.holding = 0;
  }
}
