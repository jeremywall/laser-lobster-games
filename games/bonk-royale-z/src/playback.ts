// Everyone else is drawn a little in the past, so there's nearly always a next state to glide
// to. On a steady connection that's two ticks. When updates start coming late it's longer, and
// it shrinks back once they settle. This works out the server time the screen is showing.

import { MAX_REWIND } from './match.ts';
import { clamp } from './physics.ts';
import { TICK_MS } from './shared.ts';

/** How far in the past everyone else is drawn on a steady connection, and the least it ever is. */
export const DELAY_MS = TICK_MS * 2;
/** Kept spare when working out the most the delay can be, as no two round trips are the same. */
export const SPARE_MS = 30;
/** The delay is made longer by this many times how late updates are. */
const LATE_ROOM = 1.5;
/** How much of the lateness is still remembered after each update. */
const LATE_FADE = 0.97;
/** The delay grows this many milliseconds each second, and shrinks this many, so time on screen is never more than 15% slow or 3% fast. */
export const GROW = 150;
export const SHRINK = 30;
/** Past the most it can be, when the round trip gets longer, it shrinks this fast instead, so shots are soon good again. */
export const SHRINK_FAST = 150;
/** This far behind where it should be (ms), after a long stall, the screen skips ahead: everything was frozen anyway. */
const SKIP = 300;
/** Updates this much later or earlier than expected (ms) start the timing afresh. */
const AFRESH = 1000;
/** Each late update moves our idea of the two clocks by this share of how late it was, but at most this much (ms), so a stall hardly counts. */
const DRIFT = 0.01;
const MOST_DRIFT = 0.5;
/** The round trip until we've measured it, and the longest one counted, in milliseconds. */
const FIRST_TRIP = 80;
const LONGEST_TRIP = 600;

export class Playback {
  /** Our clock minus the server's, worked out from the earliest arrivals. */
  offset = 0;
  /** How late updates have lately been, with room to spare, in milliseconds. */
  private late = 0;
  /** There and back: from sending the server something to it arriving, plus an update's usual trip back. */
  private trip = FIRST_TRIP;
  private newest = -Infinity;
  /** The server time on screen at the last frame, or null before there's been one, and when that was. */
  private shown: number | null = null;
  private steppedAt = 0;

  /**
   * An update for server time `at` arrived. Returns whether the timing started afresh, so older
   * ones are no use any more.
   */
  arrive(at: number, now: number): boolean {
    if (at === this.newest) return false;
    const seen = now - at;
    const afresh = at < this.newest || this.newest === -Infinity || Math.abs(seen - this.offset) > AFRESH;
    if (afresh) {
      this.offset = seen;
      this.late = 0;
      this.shown = null;
    } else {
      // How much later than usual this one is. A bumpy connection pushes this up, then it fades.
      this.late = Math.max((seen - this.offset) * LATE_ROOM, this.late * LATE_FADE);
      // An update can only arrive late, never early, so trust the earliest ones and drift
      // slowly toward later ones in case the two clocks run at different speeds.
      this.offset += seen < this.offset ? (seen - this.offset) * 0.3 : Math.min(MOST_DRIFT, (seen - this.offset) * DRIFT);
    }
    this.newest = at;
    return afresh;
  }

  /**
   * The update for server time `at` was the first to use what we sent at `sentAt`. What we send
   * waits for the next tick, half of one on average, and that isn't part of the trip. This leaves
   * out how late that update itself was: it makes no difference to how far back the server looks.
   * Longer trips count quickly and shorter ones slowly, so the delay stays on the safe side.
   */
  answer(sentAt: number, at: number): void {
    const trip = clamp(at + this.offset - sentAt - TICK_MS / 2, 0, LONGEST_TRIP);
    this.trip += (trip - this.trip) * (trip > this.trip ? 0.3 : 0.05);
  }

  /**
   * The longest the delay can be. A shot is checked against where things were on the shooter's
   * screen, which is the delay and the round trip ago, and the server only looks back so far.
   */
  get most(): number {
    return Math.max(DELAY_MS, MAX_REWIND * 1000 - this.trip - SPARE_MS);
  }

  /** What the delay is heading for. An update this late needs one tick more than that; up to about 30 ms late, the usual delay does. */
  private get want(): number {
    return clamp(TICK_MS + this.late, DELAY_MS, this.most);
  }

  /** Once a frame: moves the time on screen along, easing toward the delay we want. */
  step(now: number): void {
    const target = now - this.offset - this.want;
    const passed = Math.max(0, now - this.steppedAt);
    if (this.shown === null) {
      this.shown = target;
    } else {
      const next = this.shown + passed;
      const off = target - next;
      const faster = now - this.offset - next > this.most ? SHRINK_FAST : SHRINK;
      this.shown = off > SKIP ? target : next + clamp(off, -GROW * passed / 1000, faster * passed / 1000);
    }
    this.steppedAt = Math.max(now, this.steppedAt);
  }

  /** The server time to draw everything else at, and the one to send with shots and jumps. */
  at(now: number): number {
    return this.shown === null ? now - this.offset - this.want : this.shown + now - this.steppedAt;
  }

  /** How far in the past that is, in milliseconds. */
  delay(now: number): number {
    return now - this.offset - this.at(now);
  }
}
