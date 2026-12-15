import type { Match } from './match.ts';
import { ARENA, TICK_MS } from './shared.ts';
import type { ApeView, State } from './shared.ts';

/**
 * A computer player. It sees only what a person would: it chases the nearest ape, turns
 * toward it, and throws when it's roughly lined up. Each one is a little off, so it's beatable.
 */

// Every bot gets its own mix within these ranges.
/** Radians a bot's aim is off by, as the most it can be. */
const SLOPPIEST = 0.2;
const NEATEST = 0.06;
/** Seconds a bot waits after a poop is ready before throwing it. */
const SLOWEST_THROW = 1.4;
const QUICKEST_THROW = 0.2;
/** Seconds between choosing a new target. */
const RETARGET = 0.6;
/** Closer than this, a bot stops chasing and just flings. */
const CLOSE = 12;
/** A power-up this near is worth a detour when nobody is close. */
const DETOUR = 20;

const DT = TICK_MS / 1000;
const offBy = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Bot {
  readonly id: string;
  private random: () => number;
  private sloppy: number;
  private patience: number;
  private now = 0;
  private retargetAt = 0;
  private target: string | null = null;
  /** The mistake in this bot's aim at its current target. */
  private error = 0;
  private readyAt = 0;
  private wasReady = false;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.sloppy = NEATEST + random() * (SLOPPIEST - NEATEST);
    this.patience = QUICKEST_THROW + random() * (SLOWEST_THROW - QUICKEST_THROW);
  }

  /** Looks at the match as a person would, and moves and throws. */
  think(match: Match): void {
    this.now += DT;
    const state: State = match.view();
    const me = state.apes.find((a) => a.id === this.id);
    if (!me || !me.alive || (state.phase !== 'play' && state.phase !== 'ready')) return;

    const foes = state.apes.filter((a) => a.alive && a.id !== this.id);
    const dist = (x: number, z: number) => Math.hypot(x - me.x, z - me.z);
    const nearest = foes.slice().sort((a, b) => dist(a.x, a.z) - dist(b.x, b.z))[0];

    if (this.now >= this.retargetAt || !foes.some((f) => f.id === this.target)) {
      this.retargetAt = this.now + RETARGET;
      this.target = nearest?.id ?? null;
      this.error = (this.random() * 2 - 1) * this.sloppy;
    }
    const foe = foes.find((f) => f.id === this.target);

    // Where to walk to: out of the storm first, then a power-up if it's calm, then the foe.
    let goal: { x: number; z: number } | null = null;
    let stand = 0;
    if (Math.hypot(me.x, me.z) > state.safeRadius - 5) {
      goal = { x: 0, z: 0 };
      stand = 3;
    } else {
      const item = state.pickups
        .filter((p) => !(p.power === 'heal' && me.hearts >= 5))
        .sort((a, b) => dist(a.x, a.z) - dist(b.x, b.z))[0];
      if (item && dist(item.x, item.z) < DETOUR && (!nearest || dist(nearest.x, nearest.z) > CLOSE)) {
        goal = item;
      } else if (foe) {
        goal = foe;
        stand = CLOSE + 6;
      }
    }

    // Turn to the goal, or, once close to a foe, at the foe.
    const aimAt = foe && (!goal || goal === foe) ? foe : goal;
    let turn = 0;
    if (aimAt) {
      const want = Math.atan2(aimAt.z - me.z, aimAt.x - me.x) + (aimAt === foe ? this.error : 0);
      turn = Math.max(-1, Math.min(1, offBy(want, me.angle) / 0.6));
    }
    const facing = aimAt ? Math.abs(offBy(Math.atan2(aimAt.z - me.z, aimAt.x - me.x), me.angle)) : Math.PI;
    const forward = goal && dist(goal.x, goal.z) > stand && facing < 1 ? 1 : 0;
    match.steer(this.id, turn, forward);

    this.throwIfReady(match, me, foe, facing);
  }

  private throwIfReady(match: Match, me: ApeView, foe: ApeView | undefined, facing: number) {
    const ready = me.reload === 0;
    if (ready && !this.wasReady) this.readyAt = this.now + this.patience * this.random();
    this.wasReady = ready;
    if (!ready || !foe || this.now < this.readyAt) return;
    const far = Math.hypot(foe.x - me.x, foe.z - me.z);
    if (far < ARENA * 1.1 && facing < 0.25 + this.sloppy) match.throw(this.id);
  }
}
