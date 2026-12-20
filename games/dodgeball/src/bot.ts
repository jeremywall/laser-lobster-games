import { CHARGE_SECONDS } from './aim.ts';
import { BALL_RADIUS, posAt, velAt } from './ball.ts';
import { CATCH_WINDOW, PICKUP_RANGE } from './match.ts';
import type { Match } from './match.ts';
import { BACK, HALF_WIDTH, heightOf, sideOf, STALL_WARN } from './shared.ts';
import type { PlayerView } from './shared.ts';

/**
 * A bot for one player. It plays whenever nobody steers them: from the start for bots, and after
 * a person leaves. Good enough to make a 1-person 2v2 fun, and dumb enough to beat: every bot gets
 * its own mix of these.
 */

/** How far off line a bot's throws go, typically, in radians: the wildest and the steadiest. */
const WILDEST = 0.16;
const STEADIEST = 0.04;
/** How late a bot notices a ball coming, in seconds. */
const SLOWEST = 0.5;
const QUICKEST = 0.22;
/** How often a bot gets out of the way of a ball coming at it (dodging or ducking), at the least and most. */
const LEAST_NIMBLE = 0.25;
const MOST_NIMBLE = 0.7;
/** How often it tries to catch one instead, at the least and most. */
const LEAST_GRABBY = 0.12;
const MOST_GRABBY = 0.4;
/** How long it holds a ball before throwing, at the most (it's random each time, and shorter when stalling looms). */
const MOST_HOLD = 3;
/** On the Out rule, bots stay this far back from the center line, except to reach a ball on it. */
const LINE_GAP = 0.9;
/** Reaching for a ball on the line on the Out rule, they stand this far back from it. */
const REACH_GAP = 0.42;

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Bot {
  readonly id: string;
  private random: () => number;
  private wild: number;
  private reaction: number;
  private nimble: number;
  private grabby: number;
  /** Likes fastballs: how often it charges a throw. */
  private power: number;
  /** Throws at the first chance, or waits. */
  private patience: number;
  /** Balls already reacted to (by when they were thrown), so it decides once per throw. */
  private seen = new Set<string>();
  private catchAt = -1;
  private duckUntil = -1;
  private gotAt = -1;
  private throwAt = -1;
  private chargeFor = 0;
  private chargeAt = -1;
  private wander: [number, number] | null = null;
  private wanderUntil = -1;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.random = random;
    this.wild = WILDEST + (STEADIEST - WILDEST) * random();
    this.reaction = SLOWEST + (QUICKEST - SLOWEST) * random();
    this.nimble = LEAST_NIMBLE + (MOST_NIMBLE - LEAST_NIMBLE) * random();
    this.grabby = LEAST_GRABBY + (MOST_GRABBY - LEAST_GRABBY) * random();
    this.power = 0.2 + random() * 0.6;
    this.patience = 0.3 + random() * 0.7;
  }

  /** A bell-curve number, mostly between -2 and 2. */
  private wobble() {
    return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random());
  }

  think(match: Match): void {
    const me = match.body(this.id);
    if (!me || me.owner !== null) {
      this.chargeAt = -1;
      return;
    }
    if (match.phase !== 'play' || me.out) {
      this.chargeAt = -1;
      this.gotAt = -1;
      if (me.ducking) match.duck(this.id, false);
      match.input(this.id, 0, 0);
      return;
    }
    const time = match.time;
    const side = sideOf(me.team);
    let aim: number | null = null;
    /** Keeps a spot on our half: off the walls and back from the line by `gap`. */
    // On the Wall rule the line can't put anyone out, so they go right up to the wall.
    const walled = match.line === 'wall';
    const lineGap = walled ? 0 : LINE_GAP;
    const reachGap = walled ? 0 : REACH_GAP;
    const onOurHalf = (x: number, z: number, gap = lineGap): [number, number] => {
      const back = match.backLimit - 0.6;
      // Never pressed against the opening rush's wall, which pushes back as the rush ends.
      const depth = Math.max(gap, match.wall, Math.min(back, z * side));
      return [Math.max(-HALF_WIDTH + 0.6, Math.min(HALF_WIDTH - 0.6, x)), depth * side];
    };
    const go = (x: number, z: number, stop = 0.15) => {
      const dx = x - me.x;
      const dz = z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < stop) match.input(this.id, 0, 0, aim);
      else {
        const k = Math.min(1, d / 0.8) / d;
        match.input(this.id, dx * k, dz * k, aim);
      }
    };

    // --- Something coming at us? ---
    this.react(match, me);
    if (this.catchAt >= 0 && time >= this.catchAt) {
      this.catchAt = -1;
      match.catchPress(this.id);
    }
    if (this.duckUntil >= 0 && time >= this.duckUntil) {
      this.duckUntil = -1;
      match.duck(this.id, false);
    }

    // --- Holding a ball: line up a throw ---
    if (me.ball !== null) {
      if (this.gotAt < 0) {
        this.gotAt = time;
        // Hold it a while, less when the team has been holding long (the stalling rule).
        const left = Math.max(0.2, STALL_WARN - match.stall[me.team] - 0.5);
        this.throwAt = time + Math.min(left, 0.3 + this.random() * MOST_HOLD * this.patience);
        this.chargeFor = this.random() < this.power ? CHARGE_SECONDS * (0.5 + this.random() * 0.7) : 0;
      }
      const target = this.pickTarget(match, me);
      if (target) aim = Math.atan2(target.x - me.x, target.z - me.z);
      // Step up toward the line to throw, sidling side to side so they're harder to hit.
      const [x, z] = onOurHalf(me.x + Math.sin(time * 1.3 + this.patience * 9) * 1.5, side * (2.2 + this.patience * 2));
      go(x, z, 0.3);
      if (!match.botsThrow) return;
      if (me.act === 'none' && time >= this.throwAt && this.chargeAt < 0) {
        match.throwStart(this.id);
        this.chargeAt = time;
      }
      if (this.chargeAt >= 0 && time - this.chargeAt >= this.chargeFor) {
        this.chargeAt = -1;
        match.throwRelease(this.id, this.chargeFor, aim, this.wobble() * this.wild);
      }
      // Stalled badly (a missed throw?): throw now.
      if (match.stall[me.team] > STALL_WARN + 1 && this.chargeAt < 0 && me.act === 'none') {
        match.throwStart(this.id);
        match.throwRelease(this.id, 0, aim, this.wobble() * this.wild);
      }
      return;
    }
    this.gotAt = -1;
    this.chargeAt = -1;

    // --- Not holding: fetch the nearest free ball on our side, unless a teammate is nearer ---
    const ball = this.fetchTarget(match, me);
    if (ball) {
      const [x, z] = onOurHalf(ball[0], ball[2], reachGap);
      go(x, z, 0.05);
      return;
    }
    // --- Nothing to do: keep moving about our half, ready to dodge ---
    if (!this.wander || time >= this.wanderUntil || dist(me, { x: this.wander[0], z: this.wander[1] }) < 0.3) {
      this.wander = onOurHalf((this.random() - 0.5) * (HALF_WIDTH * 1.6), side * (2.5 + this.random() * (BACK - 4.5)));
      this.wanderUntil = time + 1 + this.random() * 2;
    }
    go(this.wander[0], this.wander[1], 0.3);
  }

  /** The opponent to throw at: close ones, busy ones and ones without a ball, with a dash of chance. */
  private pickTarget(match: Match, me: PlayerView): PlayerView | undefined {
    let best: PlayerView | undefined;
    let bestScore = Infinity;
    for (const p of match.bodies) {
      if (p.team === me.team || p.out) continue;
      const busy = p.act === 'charge' || p.act === 'throw' || Math.hypot(p.vx, p.vz) > 3;
      const score = dist(me, p) - (busy ? 3 : 0) - (p.ball === null ? 2 : 0) + this.random() * 3;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  /** The nearest free ball on our side (or on the line) that no teammate is nearer, as a spot. */
  private fetchTarget(match: Match, me: PlayerView): [number, number, number] | null {
    const side = sideOf(me.team);
    let best: [number, number, number] | null = null;
    let bestD = Infinity;
    for (const ball of match.balls) {
      if (ball.holder !== null || ball.stuck !== null || ball.live) continue;
      const at = posAt(ball.seg, match.time);
      // Ours, or close enough to the line to reach from our side.
      const reach = Math.max(match.line === 'wall' ? 0 : REACH_GAP, match.wall);
      if (at[2] * side < -(PICKUP_RANGE - reach - 0.05)) continue;
      if (at[1] > 1.2) continue;
      if (Math.abs(at[2]) > match.backLimit) continue;
      const d = Math.hypot(at[0] - me.x, at[2] - me.z);
      const mate = match.bodies.some((o) => o.team === me.team && o.id !== me.id && !o.out && o.ball === null
        && Math.hypot(at[0] - o.x, at[2] - o.z) < d - 0.2);
      if (mate) continue;
      if (d < bestD) {
        bestD = d;
        best = at;
      }
    }
    return best;
  }

  /** Looks for a live ball coming our way, and once per throw decides: catch, dodge, duck or nothing. */
  private react(match: Match, me: PlayerView) {
    for (const ball of match.balls) {
      if (!ball.live || ball.team === me.team || ball.holder !== null || ball.seg.mode !== 'air') continue;
      const key = `${ball.id}/${ball.seg.t0}`;
      if (this.seen.has(key)) continue;
      const at = posAt(ball.seg, match.time);
      const v = velAt(ball.seg, match.time);
      const flat = v[0] * v[0] + v[2] * v[2];
      if (flat < 1) continue;
      // When it passes closest, and how close.
      const tca = ((me.x - at[0]) * v[0] + (me.z - at[2]) * v[2]) / flat;
      if (tca <= 0 || tca > this.reaction) continue;
      const missX = at[0] + v[0] * tca - me.x;
      const missZ = at[2] + v[2] * tca - me.z;
      if (Math.hypot(missX, missZ) > 0.9) continue;
      this.seen.add(key);
      if (this.seen.size > 40) this.seen.clear();
      const height = posAt(ball.seg, match.time + tca)[1];
      const roll = this.random();
      if (roll < this.grabby) {
        // A catch, pressed around when it arrives: sometimes too early, sometimes too late.
        const window = me.ball !== null ? CATCH_WINDOW / 2 : CATCH_WINDOW;
        const early = window * (0.2 + this.random() * 1.6) - 0.1;
        this.catchAt = match.time + Math.max(0, tca - early);
      } else if (roll < this.grabby + this.nimble) {
        if (height > heightOf({ act: 'none', ducking: true }) - 0.05 + BALL_RADIUS && this.random() < 0.5) {
          match.duck(this.id, true);
          this.duckUntil = match.time + tca + 0.3;
        } else {
          // Away from where it'll pass, and away from the side walls.
          let dir = missX > 0 ? -1 : 1;
          if (Math.abs(me.x + dir * 2.5) > HALF_WIDTH - 0.5) dir = -dir;
          match.dodge(this.id, dir);
        }
      }
    }
  }
}
