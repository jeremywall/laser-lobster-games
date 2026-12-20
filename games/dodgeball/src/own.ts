/**
 * Your own throw, drawn so it leaves your hand the moment you let go and never jumps back to it.
 *
 * Everyone else is drawn a little in the past (so there's always a next state to glide to), which
 * would leave your ball sitting in your hand until the server's word arrived and the drawing
 * caught up: a throw that hangs, then jumps (the mistake Bonk Billiards made in #297). Instead:
 *
 * - **Straight away** the browser works out the throw itself (the same aim as the server, from
 *   aim.ts) and flies the ball on its own clock, from the moment you let go.
 * - **Once the server's state has the throw,** the ball carries on along the server's flight,
 *   exactly as far along it as it had already got: the ball says when it was thrown (`thrownAt`), so
 *   the browser knows the server's time for each moment of its own clock. Any gap between the two
 *   flights at the hand-over fades away (`SLACK_FADE`); it's never jumped across.
 * - **It catches up** with everyone else gently: while ahead of the time the rest is drawn at, its
 *   clock runs slower (`CATCH_UP`), and once level the ball is drawn like any other. Its clock only
 *   runs forwards, so it's never drawn going back along its path.
 * - **A throw the server never takes** (for `GIVE_UP` seconds) hands back to the server's view.
 *
 * Plain numbers, so the tests can run it with a pretend network.
 */
import { ballAt } from './ball.ts';
import type { Seg, State, Vec3 } from './shared.ts';

/** While ahead of everyone else, your ball's clock runs at this share of real time. */
export const CATCH_UP = 0.65;
/** The gap at the hand-over fades by this much a second. */
export const SLACK_FADE = 6;
/** No word of the throw from the server in this long, and the guess is dropped. */
export const GIVE_UP = 1.2;

export class OwnThrow {
  readonly ball: number;
  /** Seconds of flight drawn so far, on this throw's own clock. */
  clock = 0;
  /** The server's match time the ball left the hand, once known. */
  serverStart: number | null = null;
  private guess: Seg;
  private slack: Vec3 = [0, 0, 0];
  /** Where it was last drawn, and whether it has stopped there (caught or picked up ahead of the rest). */
  private last: Vec3 | null = null;
  private stopped = false;
  /** Finished: draw the ball like any other from now on. */
  done = false;

  /** `guess` is the browser's own flight, timed from 0 at the let-go. */
  constructor(ball: number, guess: Seg) {
    this.ball = ball;
    this.guess = guess;
  }

  /** Where the browser's own guess has the ball now. */
  private guessed(): Vec3 {
    return ballAt(this.guess, this.clock);
  }

  /**
   * The server's state has the throw: it left the hand at match time `thrownAt`, and `path(t)` is
   * where the server's flight has it at match time t.
   */
  confirm(thrownAt: number, path: (t: number) => Vec3 | null) {
    if (this.serverStart !== null || this.done) return;
    this.serverStart = thrownAt;
    const there = path(thrownAt + this.clock);
    if (!there) return;
    const here = this.guessed();
    this.slack = [here[0] - there[0], here[1] - there[1], here[2] - there[2]];
  }

  /**
   * Moves on by `dt` seconds and says where to draw the ball. `drawnTime` is the match time
   * everyone else is drawn at; `path(t)` is where the server's flight has the ball at match time t
   * (null if it's held by then).
   */
  step(dt: number, drawnTime: number, path: (t: number) => Vec3 | null): Vec3 | null {
    if (this.done) return null;
    if (this.serverStart === null) {
      this.clock += dt;
      if (this.clock > GIVE_UP) {
        this.done = true;
        return null;
      }
      this.last = this.guessed();
      return this.last;
    }
    const ahead = this.serverStart + this.clock - drawnTime;
    if (ahead <= 0) {
      // Level with everyone else: from here on it's drawn like any other ball.
      this.done = true;
      return null;
    }
    // Caught or picked up by then, on the server: it waits where it got to until the rest catch up.
    if (this.stopped) return this.last;
    const clock = this.clock + dt * CATCH_UP;
    const at = path(this.serverStart + clock);
    if (!at) {
      this.stopped = true;
      return this.last ?? this.guessed();
    }
    this.clock = clock;
    const fade = Math.exp(-SLACK_FADE * dt);
    this.slack = [this.slack[0] * fade, this.slack[1] * fade, this.slack[2] * fade];
    this.last = [at[0] + this.slack[0], at[1] + this.slack[1], at[2] + this.slack[2]];
    return this.last;
  }
}

/**
 * Where ball `id` is at match time `t`, from the states heard so far (oldest first), or null while
 * someone holds it then. The newest state from before `t` says who holds it; the newest flight
 * that had begun by `t` says where it is, bounces worked out on from there.
 */
export function pathOf(states: readonly State[], id: number, t: number): Vec3 | null {
  for (let i = states.length - 1; i >= 0; i--) {
    const s = states[i]!;
    if (s.time > t + 1e-6 && i > 0) continue;
    const ball = s.balls.find((b) => b.id === id);
    if (!ball || ball.holder !== null) return null;
    break;
  }
  for (let i = states.length - 1; i >= 0; i--) {
    const ball = states[i]!.balls.find((b) => b.id === id);
    if (ball && ball.holder === null && ball.seg.t0 <= t + 1e-6) return ballAt(ball.seg, t);
  }
  return null;
}
