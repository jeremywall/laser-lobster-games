/**
 * Computer players. Each time their ball is ready, they look for a shot that knocks a nearby ball
 * towards a pocket: the angle from their ball through the target ball to a pocket, preferring
 * short, straight shots. They try the best few on a copy of the table first, and never take one
 * that sends their own ball into a pocket. Some shoot the moment they're ready; others wait a
 * little for a good chance. With nothing good, they nudge to a safer spot away from the pockets.
 */
import type { Match, Shooter } from './match.ts';
import { BALL_RADIUS, pockets, run, speedFor, TABLE_H, TABLE_W } from './physics.ts';
import type { Ball } from './physics.ts';
import { clamp, dirOf, MAX_SPEED, yawOf } from './shared.ts';

// Change these to tune the bots. Times are in seconds.
/** The worst cut they'll try: the angle between their shot and the target's line to the pocket. */
const WORST_CUT = 1.2;
/** How many of the best-looking shots they try out on a copy of the table. */
const TRY = 5;
/** How long a tried-out shot is run for. */
const LOOK_AHEAD = 2.5;
/** The physics step for trying shots: coarser than the real one, so it's cheap. */
const LOOK_STEP = 0.01;
/** Thinking again this often while waiting for a chance. */
const RETHINK = 0.35;
/** A knocked ball should reach the pocket this much faster than it needs to just stop there. */
const PUSH = 1.35;

export interface Skill {
  /** How far off their aim can be, in radians (one standard deviation). */
  aim: number;
  /** How far off their power can be, as a share. */
  power: number;
  /** How long they think once ready. */
  think: number;
  /** How long they'll wait for a shot that pockets someone before taking what there is. */
  patience: number;
}

/** A bot that never misses and shoots at once: for the tests. */
export const PERFECT: Skill = { aim: 0, power: 0, think: 0, patience: 0 };

interface Shot {
  yaw: number;
  power: number;
  /** Higher is better. */
  score: number;
  /** The ball it's after, or null for a nudge. */
  target: string | null;
}

/** A gaussian-ish random number, about -1 to 1. */
const wobble = (random: () => number) => (random() + random() + random() - 1.5) / 1.5;

export class Bot {
  readonly id: string;
  readonly skill: Skill;
  private random: () => number;
  /** When they became ready, and when they last thought. */
  private readySince: number | null = null;
  private thoughtAt = -99;
  private best: Shot | null = null;

  constructor(id: string, random: () => number = Math.random, skill?: Skill) {
    this.id = id;
    this.random = random;
    const aggressive = random() < 0.5;
    this.skill = skill ?? {
      aim: 0.012 + random() * 0.045,
      power: 0.05 + random() * 0.1,
      think: aggressive ? 0.15 + random() * 0.3 : 0.4 + random() * 0.6,
      patience: aggressive ? 0 : 1 + random() * 2.5,
    };
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || !match.canShoot(me)) {
      this.readySince = null;
      this.best = null;
      return;
    }
    this.readySince ??= match.now;
    const waited = match.now - this.readySince;
    if (waited < this.skill.think) return;
    if (!this.best || match.now - this.thoughtAt >= RETHINK) {
      this.thoughtAt = match.now;
      this.best = this.decide(match, me, waited >= this.skill.think + this.skill.patience);
    }
    const shot = this.best;
    if (!shot) return;
    match.setAim(this.id, shot.yaw, true);
    const good = shot.target !== null && shot.score > 0;
    if (!good && waited < this.skill.think + this.skill.patience) return;
    const yaw = shot.yaw + wobble(this.random) * this.skill.aim;
    const power = clamp(shot.power * (1 + wobble(this.random) * this.skill.power), 0.05, 1);
    match.shoot(this.id, yaw, power);
    this.best = null;
    this.readySince = null;
  }

  /** The best shot: one that pockets someone and keeps them safe, else a safe nudge. */
  decide(match: Match, me: Shooter, anything: boolean): Shot | null {
    const options = this.shots(match, me).sort((a, b) => b.score - a.score).slice(0, TRY);
    let fallback: Shot | null = null;
    for (const shot of options) {
      const result = tryShot(match, me.id, shot);
      if (result.self) continue;
      if (result.target) return shot;
      fallback ??= { ...shot, score: -1 };
    }
    if (!anything && fallback) return fallback;
    return fallback && this.random() < 0.5 ? fallback : this.nudge(match, me) ?? fallback;
  }

  /** Every shot through another ball towards a pocket, scored by how short and straight it is. */
  shots(match: Match, me: Shooter): Shot[] {
    const b = me.ball;
    const balls = match.shooters.filter((s) => s.id !== me.id && s.ball.live && !s.ball.ghost);
    const out: Shot[] = [];
    for (const target of balls) {
      const t = target.ball;
      for (const p of pockets(match.scale)) {
        const toPocket = Math.hypot(p.x - t.x, p.z - t.z);
        if (toPocket < 1e-6) continue;
        const ux = (p.x - t.x) / toPocket;
        const uz = (p.z - t.z) / toPocket;
        // Where our ball must be when it touches the target: the "ghost ball".
        const cx = t.x - ux * BALL_RADIUS * 2;
        const cz = t.z - uz * BALL_RADIUS * 2;
        const toContact = Math.hypot(cx - b.x, cz - b.z);
        if (toContact < 1e-6) continue;
        const dx = (cx - b.x) / toContact;
        const dz = (cz - b.z) / toContact;
        const cut = Math.acos(clamp(dx * ux + dz * uz, -1, 1));
        if (cut > WORST_CUT) continue;
        const others = match.shooters.filter((s) => s !== me && s !== target && s.ball.live && !s.ball.ghost).map((s) => s.ball);
        if (blocked(b.x, b.z, cx, cz, others) || blocked(t.x, t.z, p.x, p.z, others)) continue;
        // Fast enough to get the target there, allowing for what the cut loses.
        const needed = speedFor(toPocket) * PUSH;
        const mine = speedFor(toContact) + needed / Math.max(0.3, Math.cos(cut));
        const power = clamp(mine / MAX_SPEED, 0.15, 1);
        const score = Math.cos(cut) / (1 + toContact / 8 + toPocket / 12);
        out.push({ yaw: yawOf(dx, dz), power, score, target: target.id });
      }
    }
    return out;
  }

  /** A gentle shot to somewhere away from the pockets and other balls, tried out to be safe. */
  nudge(match: Match, me: Shooter): Shot | null {
    const b = me.ball;
    for (let i = 0; i < 8; i++) {
      // Towards the middle of the table, wobbled a bit more each try.
      const gx = (this.random() - 0.5) * TABLE_W * 0.4;
      const gz = (this.random() - 0.5) * TABLE_H * 0.4;
      const d = Math.hypot(gx - b.x, gz - b.z);
      if (d < 0.5) continue;
      const shot: Shot = {
        yaw: yawOf(gx - b.x, gz - b.z), power: clamp(speedFor(Math.min(d, 6)) / MAX_SPEED, 0.12, 0.6), score: -2, target: null,
      };
      if (!tryShot(match, me.id, shot).self) return shot;
    }
    return null;
  }
}

/** Whether anything in `balls` sits on the path of a ball from a to b. */
function blocked(ax: number, az: number, bx: number, bz: number, balls: readonly Ball[]): boolean {
  const lx = bx - ax;
  const lz = bz - az;
  const length2 = lx * lx + lz * lz;
  for (const o of balls) {
    const t = length2 > 0 ? clamp(((o.x - ax) * lx + (o.z - az) * lz) / length2, 0, 1) : 0;
    if (Math.hypot(ax + lx * t - o.x, az + lz * t - o.z) < BALL_RADIUS * 2) return true;
  }
  return false;
}

/** Runs a shot on a copy of the table: does the target drop, and does our own ball? */
export function tryShot(match: Match, id: string, shot: { yaw: number; power: number; target: string | null }) {
  const copies = match.shooters.map((s) => ({ ...s.ball }));
  const mine = match.shooters.findIndex((s) => s.id === id);
  const target = match.shooters.findIndex((s) => s.id === shot.target);
  const [dx, dz] = dirOf(shot.yaw);
  const ball = copies[mine]!;
  ball.vx = dx * shot.power * MAX_SPEED;
  ball.vz = dz * shot.power * MAX_SPEED;
  ball.heavy = match.shooters[mine]!.held === 'heavy';
  ball.bouncy = match.shooters[mine]!.held === 'bouncy';
  let self = false;
  let hit = false;
  run(copies, LOOK_AHEAD, match.scale, {
    pocket(i) {
      if (i === mine) self = true;
      if (i === target) hit = true;
    },
  }, LOOK_STEP);
  return { self, target: hit };
}
