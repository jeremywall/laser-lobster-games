/**
 * "Running slow? Try Auto quality". Only Auto eases off on a device that can't keep up, so when
 * Medium or High was picked by hand and the game is slow, this says so, once in a round, with a
 * button that switches to Auto. It never changes the setting by itself.
 *
 * Everything here works on plain values, so the tests can run it without a browser. The message
 * itself is drawn in client.ts.
 */
import { addSlowness, canJudge, HITCH, SLOW_FOR } from './quality.ts';
import type { Choice } from './quality.ts';

/** How long the message stays up, in seconds. */
export const TIP_LASTS = 8;
/** Left alone this many times in a row, it isn't shown again until the Quality setting changes. */
export const TIP_IGNORES = 2;

export function readIgnored(saved: string | null): number {
  const n = Number(saved);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** One round's worth of the message: make a new one each round. */
export class AutoTip {
  /** How many times in a row it has been left alone, over every round so far. */
  private ignored: number;
  /** Saves that count for the next round. */
  private readonly save: (ignored: number) => void;
  private slowness = 0;
  /** How much longer it stays up, in seconds, or 0 while it's hidden. */
  private left = 0;
  private hadThisRound = false;

  constructor(ignored: number, save: (ignored: number) => void) {
    this.ignored = ignored;
    this.save = save;
  }

  get showing(): boolean {
    return this.left > 0;
  }

  /** Call once a frame, with how long the frame took, in seconds. `now` and `settleAt` are in page time (ms). */
  step(quality: Choice, frame: number, now: number, settleAt: number, phase: string): void {
    if (this.left > 0) {
      // The round ended under it: put it away, but nobody had the time to ignore it.
      if (phase !== 'play') this.left = 0;
      else {
        // A long gap is a hitch or a hidden tab, when nobody could read it.
        this.left = Math.max(0, this.left - Math.min(frame, HITCH));
        if (this.left === 0) this.save(++this.ignored);
      }
      return;
    }
    if (this.hadThisRound || this.ignored >= TIP_IGNORES) return;
    if ((quality !== 'medium' && quality !== 'high') || !canJudge(now, settleAt, phase)) return;
    this.slowness = addSlowness(this.slowness, frame);
    // Not over the awards at the end.
    if (this.slowness < SLOW_FOR || phase !== 'play') return;
    this.hadThisRound = true;
    this.left = TIP_LASTS;
  }

  /** The Quality setting was changed, here or with the message's own button. */
  changed(): void {
    this.left = 0;
    this.slowness = 0;
    this.ignored = 0;
    this.save(0);
  }
}
