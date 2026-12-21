import { GuardBot } from './guard-bot.ts';
import { inBeam } from './hall.ts';
import type { Match, Person } from './match.ts';
import { walkTo } from './paths.ts';
import type { Point } from './paths.ts';
import { GRAB_REACH, TICK_MS } from './shared.ts';

/**
 * A computer statue. Bots never guard, except with the "Always a statue" test option, when
 * GuardBot (guard-bot.ts) plays the bot that does. Statues sneak toward the treasure (or home with it), freeze
 * when the flashlight's beam comes near, and sometimes shove another statue, most of all one
 * that's near the light or carrying the treasure. They're a little slow to notice the beam now
 * and then, so the guard catches them too.
 */

const DT = TICK_MS / 1000;
/** How often a bot looks around and decides what to do, in seconds. */
const THINK_EVERY = 0.15;
/** The beam counts as "near" this much wider each side than it really is, in radians. */
const NEAR_ANGLE = 0.45;
/** Once frozen, a bot stays still at least this long, in seconds (a random time in between). */
const FREEZE: [number, number] = [0.8, 1.8];
/** The chance, each time it looks, that a bot doesn't notice the beam coming. */
const CARELESS = 0.06;
/** The chance, each time it looks, of shoving a statue that's in reach: one near the light or with the treasure, or any other. */
const SHOVE_CHANCE = 0.35;
const SHOVE_IDLE_CHANCE = 0.03;
/** Bots walk a little slower than full speed, so they're easier to spot. */
const SNEAK = 0.85;

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  readonly id: string;
  private random: () => number;
  private now = 0;
  private nextThought = 0;
  private frozenUntil = 0;
  private dir: [number, number] = [0, 0];
  private lastSpot: Point = { x: Infinity, z: 0 };
  private stuckFor = 0;
  private sidestepUntil = 0;
  private sidestep: [number, number] = [0, 0];
  private guarding: GuardBot;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.guarding = new GuardBot(id, random);
  }

  /** Called every tick, before the match moves. */
  think(match: Match): void {
    if (match.guard === this.id) {
      this.guarding.think(match);
      return;
    }
    this.now += DT;
    const me = match.find(this.id);
    if (!me || match.phase !== 'play') {
      this.frozenUntil = 0;
      this.dir = [0, 0];
      return;
    }
    if (this.now >= this.nextThought) {
      this.nextThought = this.now + THINK_EVERY;
      this.decide(match, me);
    }
    match.steer(this.id, this.dir[0], this.dir[1], me.yaw, 0);
  }

  private decide(match: Match, me: Person): void {
    const t = match.treasure;
    // Close enough to grab it: grab it. Home with it: the match takes it from there.
    if (t.carrier === null && far(t, me) < GRAB_REACH - 0.2) match.grab(this.id);

    // Already in the light: freeze. Only about to be: freeze, unless it doesn't notice in time.
    const danger = this.danger(match, me);
    if (danger === 'lit' || (danger === 'near' && this.random() >= CARELESS)) {
      this.frozenUntil = Math.max(this.frozenUntil, this.now + FREEZE[0] + this.random() * (FREEZE[1] - FREEZE[0]));
    }
    this.maybeShove(match, me);
    if (this.now < this.frozenUntil) {
      this.dir = [0, 0];
      return;
    }

    const goal = this.goal(match, me);
    if (!goal) {
      this.dir = [0, 0];
      return;
    }
    // Stuck against something: step sideways for a moment.
    const moved = far(me, this.lastSpot);
    this.lastSpot = { x: me.x, z: me.z };
    this.stuckFor = this.dir[0] || this.dir[1] ? (moved < 0.15 ? this.stuckFor + THINK_EVERY : 0) : 0;
    if (this.stuckFor > 0.6) {
      this.stuckFor = 0;
      const side = this.random() < 0.5 ? 1 : -1;
      const [gx, gz] = this.toward(me, walkTo(me, goal).next);
      this.sidestep = [-gz * side, gx * side];
      this.sidestepUntil = this.now + 0.7;
    }
    if (this.now < this.sidestepUntil) {
      this.dir = [this.sidestep[0] * SNEAK, this.sidestep[1] * SNEAK];
      return;
    }
    const [x, z] = this.toward(me, walkTo(me, goal).next);
    this.dir = [x * SNEAK, z * SNEAK];
  }

  /** Whether the guard's flashlight is on this bot ('lit'), or about to be ('near'). */
  danger(match: Match, me: Person): 'lit' | 'near' | null {
    const guard = match.find(match.guard);
    if (!guard || !match.light) return null;
    const light = { x: guard.x, z: guard.z, aim: guard.aim };
    if (inBeam(light, me.x, me.z)) return 'lit';
    const ahead = { x: me.x + this.dir[0] * 1.2, z: me.z + this.dir[1] * 1.2 };
    const near = [light, { ...light, aim: light.aim + NEAR_ANGLE }, { ...light, aim: light.aim - NEAR_ANGLE }]
      .some((l) => inBeam(l, me.x, me.z) || inBeam(l, ahead.x, ahead.z));
    return near ? 'near' : null;
  }

  /** Where to go: the treasure, home with it, or after whoever has it. */
  private goal(match: Match, me: Person): Point | null {
    const t = match.treasure;
    if (t.carrier === me.id) return match.homeOf(me);
    if (t.carrier === null) return t;
    const carrier = match.find(t.carrier);
    return carrier ? { x: carrier.x, z: carrier.z } : null;
  }

  private toward(me: Point, to: Point): [number, number] {
    const dx = to.x - me.x;
    const dz = to.z - me.z;
    const length = Math.hypot(dx, dz);
    return length < 0.3 ? [0, 0] : [dx / length, dz / length];
  }

  private maybeShove(match: Match, me: Person): void {
    if (me.shoveReadyAt > match.now) return;
    const target = match.shoveTarget(me);
    if (!target) return;
    const guard = match.find(match.guard);
    const tempting = match.treasure.carrier === target.id
      || (!!guard && inBeam({ x: guard.x, z: guard.z, aim: guard.aim }, target.x, target.z));
    if (this.random() < (tempting ? SHOVE_CHANCE : SHOVE_IDLE_CHANCE)) match.shove(this.id);
  }
}
