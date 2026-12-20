/**
 * Where to draw your own ball, so it leaves the moment you shoot and never jumps back.
 *
 * Everything else is drawn a little in the past (`DELAY_MS`, plus however long states take to
 * arrive), gliding between the server's states. Your own shot can't wait for that, so:
 *
 * 1. **Straight away** the browser rolls the whole table itself from the newest state, with your
 *    ball fired from where it's drawn (`shoot`).
 * 2. **Once the newest state has the shot,** your ball carries on along the *server's* path, just
 *    as far along it as the browser had got: the server stamps when it took the shot (`shotAt`),
 *    so the browser knows how long its ball has been rolling there. Your ball is then drawn ahead
 *    of everyone else by that much (`lead`), run on from the newest state with the physics where
 *    it's beyond it. Any small gap from the hand-over fades away (`slack`), and is never dropped.
 * 3. **It catches up** with everyone else gently: its clock runs a little slower (`CATCH_UP`), and
 *    jumps the rest of the way once it has stopped. Its clock only ever runs forwards, so it's
 *    never drawn going back along its path.
 *
 * A shot the server never takes (`PREDICT_MS`) glides back to where the server has it.
 */
import { newBall, speedOf, step, STEP } from './physics.ts';
import type { Ball } from './physics.ts';
import { clamp, RESPAWN_SECONDS, TICK_MS } from './shared.ts';
import type { BallView, State } from './shared.ts';

/** Balls are drawn this far in the past, in ms, so there's always a next state to glide to. */
export const DELAY_MS = TICK_MS * 2;
/** A shot the server hasn't taken after this long, in ms, was refused: your ball goes back. */
export const PREDICT_MS = 1500;
/** While drawn ahead of everyone else, your ball's clock runs this much slower, to catch up. */
export const CATCH_UP = 0.35;
/** A gap between where your ball was drawn and where it should be fades this fast (a second). */
export const SLACK_FADE = 6;
/** Run on from the newest state for at most this long, in ms. */
const MOST_AHEAD = 1000;

export interface Stamped {
  at: number;
  state: State;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The two states either side of `when` (ms), and how far between them it is. */
export function around(history: readonly Stamped[], when: number) {
  let i = history.findIndex((h) => h.at >= when);
  if (i === -1) i = history.length - 1;
  const b = history[i]!;
  const a = history[i - 1] ?? b;
  const gap = b.at - a.at;
  return { a: a.state, b: b.state, t: gap > 0 ? clamp((when - a.at) / gap, 0, 1 + TICK_MS / gap) : 1 };
}

export type Moment = ReturnType<typeof around>;

/** A ball at a moment: the later state's view, with where it's drawn (`sx`, `sz`), glided. */
export function ballAt(id: string, moment: Moment): (BallView & { sx: number; sz: number }) | null {
  const b = moment.b.balls.find((p) => p.id === id);
  if (!b) return null;
  const a = moment.a.balls.find((p) => p.id === id) ?? b;
  // Respawns aren't glided across.
  const jump = a.live !== b.live || Math.hypot(b.x - a.x, b.z - a.z) > 3;
  const t = jump ? 1 : Math.min(moment.t, speedOf(b) < 0.01 ? 1 : 1.5);
  return { ...b, sx: mix(a.x, b.x, t), sz: mix(a.z, b.z, t) };
}

/** A ball for the physics, from a state. */
function toBall(v: BallView): Ball {
  const b = newBall(v.x, v.z);
  b.vx = v.vx;
  b.vz = v.vz;
  b.live = v.live;
  b.ghost = v.ghost;
  b.heavy = v.active === 'heavy';
  b.bouncy = v.active === 'bouncy';
  b.magnet = v.active === 'magnet';
  return b;
}

/** Runs the table for `seconds`, the last step a part one, so it moves smoothly as time does. */
function runFor(balls: readonly Ball[], seconds: number, scale: number) {
  for (let left = seconds; left > 1e-9; left -= STEP) step(balls, Math.min(STEP, left), scale);
}

export interface Spot {
  x: number;
  z: number;
  live: boolean;
}

/**
 * Where ball `id` is at `when` (ms, on the states' clock): glided between states, or beyond the
 * newest, the whole table run on from it with the physics.
 */
export function pathAt(history: readonly Stamped[], id: string, when: number, scale: number): Spot | null {
  const newest = history[history.length - 1];
  if (!newest) return null;
  if (when <= newest.at) {
    const b = ballAt(id, around(history, when));
    return b && { x: b.sx, z: b.sz, live: b.live };
  }
  const views = newest.state.balls;
  const i = views.findIndex((b) => b.id === id);
  if (i === -1) return null;
  const balls = views.map(toBall);
  runFor(balls, Math.min(when - newest.at, MOST_AHEAD) / 1000, scale);
  const b = balls[i]!;
  return { x: b.x, z: b.z, live: b.live };
}

/** Where to draw your ball: `down` is -1 on the table, else how many seconds it's been sinking. */
export interface Drawn {
  x: number;
  z: number;
  down: number;
}

export class OwnBall {
  readonly id: string;
  /** The table, rolled here since the shot, until the server's states have it. */
  private predict: { balls: Ball[]; mine: number; shots: number; from: number } | null = null;
  /** How far ahead of everyone else your ball is drawn, in ms. */
  lead = 0;
  /** How far your ball is drawn from where it should be, fading away. */
  slack = { x: 0, z: 0 };
  /** Your ball dropped while drawn ahead: where, and when (ms); `seen` once the server shows it down. */
  private drop: { x: number; z: number; from: number; seen: boolean } | null = null;

  constructor(id: string) {
    this.id = id;
  }

  /** Just shot, and the server hasn't got it yet. */
  get predicting(): boolean {
    return this.predict !== null;
  }

  /** The server said it couldn't take the shot: stop rolling it here, and glide back to where the server has it. */
  refused(): void {
    if (this.predict) this.predict.from = -Infinity;
  }

  /** Drawn ahead of everyone else, or rolled here: not where the delayed states have it. */
  get ahead(): boolean {
    return this.predict !== null || this.lead > 0 || this.drop !== null;
  }

  /** A shot sent at `now` (ms): roll it here at once, from where it's drawn, with the rest of the table as the newest state has it. */
  shoot(from: { x: number; z: number }, vx: number, vz: number, latest: State, now: number): void {
    const mine = latest.balls.findIndex((b) => b.id === this.id);
    const view = latest.balls[mine];
    if (!view) return;
    const balls = latest.balls.map(toBall);
    const ball = balls[mine]!;
    ball.x = from.x;
    ball.z = from.z;
    ball.vx = vx;
    ball.vz = vz;
    ball.heavy = view.held === 'heavy';
    ball.bouncy = view.held === 'bouncy';
    ball.magnet = view.held === 'magnet';
    this.predict = { balls, mine, shots: view.shots + 1, from: now };
    this.lead = 0;
  }

  /**
   * Where to draw your ball at `now` (ms), with everyone else drawn at `playbackAt` on the states'
   * clock; null to draw it there too, plus `slack`.
   */
  frame(now: number, dt: number, playbackAt: number, history: readonly Stamped[], scale: number, playing: boolean): Drawn | null {
    let spot: Spot | null = null;
    const newest = history[history.length - 1];
    if (this.predict) {
      const p = this.predict;
      runFor(p.balls, dt, scale);
      const rolled = p.balls[p.mine]!;
      const view = newest?.state.balls.find((b) => b.id === this.id);
      if (newest && view && view.shots >= p.shots) {
        // The server has it: carry on along its path, just as far along as we'd got.
        const shotMs = newest.at - (newest.state.t - view.shotAt) * 1000;
        this.predict = null;
        this.lead = Math.max(0, shotMs + (now - p.from) - playbackAt);
        const there = pathAt(history, this.id, playbackAt + this.lead, scale);
        if (there) this.slack = { x: rolled.x - there.x, z: rolled.z - there.z };
      } else if (now - p.from > PREDICT_MS || !playing) {
        // The server never took it: glide back to where it has it.
        this.predict = null;
        const there = pathAt(history, this.id, playbackAt, scale);
        if (there) this.slack = { x: rolled.x - there.x, z: rolled.z - there.z };
      } else {
        spot = { x: rolled.x, z: rolled.z, live: rolled.live };
      }
    }
    const fade = Math.exp(-SLACK_FADE * dt);
    this.slack = { x: this.slack.x * fade, z: this.slack.z * fade };
    if (!this.predict && this.lead > 0) {
      this.lead = Math.max(0, this.lead - dt * 1000 * CATCH_UP);
      const there = pathAt(history, this.id, playbackAt + this.lead, scale);
      const behind = pathAt(history, this.id, playbackAt, scale);
      if (!there) {
        this.lead = 0;
      } else {
        spot = { x: there.x + this.slack.x, z: there.z + this.slack.z, live: there.live };
        // Stopped, and everyone else has caught up with where: nothing to see in jumping the rest.
        if (behind && there.live && Math.hypot(there.x - behind.x, there.z - behind.z) < 1e-3) this.lead = 0;
      }
    }
    // Dropped into a pocket ahead of everyone else: sink there, until the server's states have it.
    if (spot && !spot.live && !this.drop) this.drop = { x: spot.x, z: spot.z, from: now, seen: false };
    if (this.drop) {
      const d = this.drop;
      const shown = pathAt(history, this.id, playbackAt, scale);
      if (shown && !shown.live) d.seen = true;
      if ((d.seen && shown?.live) || now - d.from > (RESPAWN_SECONDS + 1) * 1000 || !shown) {
        // Back on the table: drawn as everyone else is.
        this.drop = null;
        this.predict = null;
        this.lead = 0;
        this.slack = { x: 0, z: 0 };
        return null;
      }
      return { x: d.x, z: d.z, down: (now - d.from) / 1000 };
    }
    return spot && { x: spot.x, z: spot.z, down: -1 };
  }
}
