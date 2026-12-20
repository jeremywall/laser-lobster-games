/**
 * Computer players. Each time their ball is ready, they look for a shot that knocks a nearby ball
 * towards a pocket: the angle from their ball through the target ball to a pocket, preferring
 * short, straight shots. They try the best few on a copy of the table first, and never take one
 * that sends their own ball into a pocket. Some shoot as soon as they can; others wait a little
 * for a good chance. With nothing good, they nudge to a safer spot away from the pockets.
 *
 * They play by a person's clock: they take a while to react and aim once their ball is ready, then
 * hold the power meter for as long as a person would need to reach their power (`chargeSeconds`),
 * showing it charging, before they shoot. How quick and accurate they are is the host's Bots
 * option: Easy, Normal or Hard (`LEVELS`).
 */
import type { Match, Shooter } from './match.ts';
import { BALL_RADIUS, pockets, run, speedFor, TABLE_H, TABLE_W } from './physics.ts';
import type { Ball } from './physics.ts';
import { chargeSeconds, clamp, dirOf, MAX_SPEED, yawOf } from './shared.ts';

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

export type Level = 'easy' | 'normal' | 'hard';

/** A range a bot's number is picked from, low to high. */
type Range = readonly [number, number];

/**
 * How good each level is: each bot picks its own numbers from these ranges. Half the bots are
 * aggressive: they use `quick` for thinking and never wait for a better shot.
 */
export const LEVELS: Record<Level, { aim: Range; power: Range; quick: Range; think: Range; patience: Range }> = {
  /** Slow to shoot, and wider of the mark. */
  easy: { aim: [0.05, 0.1], power: [0.12, 0.22], quick: [1.4, 2.0], think: [1.6, 2.4], patience: [0, 1] },
  /** About as quick as someone who knows the game. */
  normal: { aim: [0.012, 0.057], power: [0.05, 0.15], quick: [0.8, 1.3], think: [1.0, 2.0], patience: [0.5, 2] },
  /** Quick and accurate, but still charging the meter like a person. */
  hard: { aim: [0.004, 0.015], power: [0.02, 0.06], quick: [0.5, 0.8], think: [0.6, 1.0], patience: [0.5, 1.5] },
};

/** The host's pick for the Bots option; Easy unless it's one of the others. */
export const levelOf = (value: string | undefined): Level => (value === 'normal' || value === 'hard' ? value : 'easy');

export interface Skill {
  /** How far off their aim can be, in radians (one standard deviation). */
  aim: number;
  /** How far off their power can be, as a share. */
  power: number;
  /** How long they take to react and aim once ready, before they start charging. */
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
  /** The shot they're charging the meter for, and since when. */
  private charging: { yaw: number; power: number; from: number } | null = null;

  constructor(id: string, random: () => number = Math.random, skill?: Skill, level: Level = 'easy') {
    this.id = id;
    this.random = random;
    const aggressive = random() < 0.5;
    const l = LEVELS[level];
    const pick = ([lo, hi]: Range) => lo + random() * (hi - lo);
    this.skill = skill ?? {
      aim: pick(l.aim),
      power: pick(l.power),
      think: pick(aggressive ? l.quick : l.think),
      patience: aggressive ? 0 : pick(l.patience),
    };
  }

  think(match: Match): void {
    const me = match.find(this.id);
    if (!me || !match.canShoot(me)) {
      // Knocked about while charging, or not ready yet: start over once it's ready.
      if (this.charging) match.setAim(this.id, this.charging.yaw, false);
      this.readySince = null;
      this.best = null;
      this.charging = null;
      return;
    }
    this.readySince ??= match.now;
    if (this.charging) {
      // Holding the meter until it reaches their power, like a person.
      if (match.now - this.charging.from < chargeSeconds(this.charging.power) - 1e-9) return;
      match.shoot(this.id, this.charging.yaw, this.charging.power);
      this.charging = null;
      this.readySince = null;
      return;
    }
    const waited = match.now - this.readySince;
    if (waited < this.skill.think) return;
    if (!this.best || match.now - this.thoughtAt >= RETHINK) {
      this.thoughtAt = match.now;
      this.best = this.decide(match, me, waited >= this.skill.think + this.skill.patience);
    }
    const shot = this.best;
    if (!shot) return;
    const good = shot.target !== null && shot.score > 0;
    if (!good && waited < this.skill.think + this.skill.patience) {
      match.setAim(this.id, shot.yaw, false);
      return;
    }
    // Decided: start charging the meter.
    const yaw = shot.yaw + wobble(this.random) * this.skill.aim;
    const power = clamp(shot.power * (1 + wobble(this.random) * this.skill.power), 0.05, 1);
    this.charging = { yaw, power, from: match.now };
    this.best = null;
    match.setAim(this.id, yaw, true);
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
