/**
 * The frames-per-second counter shown on the beta site while playing (issue #239). This file is
 * the counting, with no browser in it, so the tests can run it; FrameCounter.tsx draws it.
 *
 * It shows only when the lobby says test tools are on. That's the beta site (`TEST_TOOLS=1` is set
 * there and never in prod) and a local run with `TEST_TOOLS=1 pnpm dev`. It comes with the lobby,
 * so it needs no extra request, and it doesn't hang on what Railway calls an environment.
 */

/** Frames per second are averaged over this many ms. */
export const FPS_WINDOW = 500;
/** The slowest frame is the slowest in this many ms. */
export const SLOWEST_WINDOW = 1000;
/** The text is redrawn this often, in ms: twice a second, so it can be read. */
export const SHOW_EVERY = 500;
/** Where the device remembers that the counter was hidden. */
export const HIDDEN_KEY = 'lobster-fps-hidden';

/** Whether to show the counter: never without test tools, and otherwise unless it was hidden on this device. */
export function counterShown(testTools: boolean, hiddenSaved: string | null): boolean {
  return testTools && hiddenSaved !== '1';
}

/** F3 hides and shows the counter. */
export const isToggleKey = (e: { key: string; repeat?: boolean }): boolean => e.key === 'F3' && !e.repeat;

export interface FrameReading {
  /** Frames per second over the last `FPS_WINDOW` ms, or null before there are two frames. */
  fps: number | null;
  /** The longest frame in the last `SLOWEST_WINDOW` ms, in ms, or null. */
  slowest: number | null;
}

/**
 * Counts frames from their `requestAnimationFrame` times. Each frame is the gap since the one
 * before it, kept for the last second.
 */
export class FrameStats {
  /** When each kept frame ended, and how long it was, oldest first. */
  private ends: number[] = [];
  private lengths: number[] = [];
  private last: number | null = null;

  /** A frame was drawn at `now` (ms). */
  frame(now: number): void {
    if (this.last !== null && now > this.last) {
      this.ends.push(now);
      this.lengths.push(now - this.last);
    }
    this.last = now;
    this.forget(now);
  }

  /** Start again, such as after the tab was hidden, so the gap isn't counted as a frame. */
  reset(): void {
    this.ends = [];
    this.lengths = [];
    this.last = null;
  }

  read(now: number): FrameReading {
    this.forget(now);
    let time = 0;
    let frames = 0;
    let slowest: number | null = null;
    for (let i = this.ends.length - 1; i >= 0; i--) {
      const end = this.ends[i]!;
      const length = this.lengths[i]!;
      if (slowest === null || length > slowest) slowest = length;
      if (end > now - FPS_WINDOW) {
        time += length;
        frames++;
      }
    }
    return { fps: frames > 0 && time > 0 ? (frames * 1000) / time : null, slowest };
  }

  private forget(now: number): void {
    let drop = 0;
    while (drop < this.ends.length && this.ends[drop]! <= now - SLOWEST_WINDOW) drop++;
    if (drop > 0) {
      this.ends.splice(0, drop);
      this.lengths.splice(0, drop);
    }
  }
}

/** Like "60 fps · slowest 18 ms". */
export function describe({ fps, slowest }: FrameReading): string {
  const rate = fps === null ? '– fps' : `${Math.round(fps)} fps`;
  const worst = slowest === null ? '–' : `${Math.round(slowest)} ms`;
  return `${rate} · slowest ${worst}`;
}
