import type { Level } from './tune.ts';

/** Picks how much of the band plays, from how the fight's going. It's asked once a bar (see music.ts). */

/** Somebody this close is company, and this close is a fight. They have to get `SLACK` further off before it counts as over. */
const NEAR = 180;
const THICK = 80;
const SLACK = 40;
/** A hit, either way, counts as a fight for this many seconds. */
const STINGS = 5;
/** It gets fuller at the next bar, but takes this many calmer bars in a row to drop a step. */
export const CALM_BARS = 2;

export interface Fight {
  /** How far off the nearest plane is, or Infinity. */
  near: number;
  /** Whether a duck's after you, or somebody's locked on to you. */
  chased: boolean;
}

export class Mood {
  level: Level = 0;
  private fight: Fight = { near: Infinity, chased: false };
  private stung = -Infinity;
  private calm = 0;

  see(fight: Fight): void {
    this.fight = fight;
  }

  /** You hit somebody, or they hit you, at this many seconds. */
  sting(now: number): void {
    this.stung = now;
  }

  private wants(now: number): Level {
    const { near, chased } = this.fight;
    const within = (far: number, level: Level) => near < far + (this.level >= level ? SLACK : 0);
    return chased || now - this.stung < STINGS || within(THICK, 2) ? 2 : within(NEAR, 1) ? 1 : 0;
  }

  /** How much to play in the bar that's about to start. */
  bar(now: number): Level {
    const wants = this.wants(now);
    this.calm = wants < this.level ? this.calm + 1 : 0;
    if (wants > this.level) this.level = wants;
    else if (this.calm >= CALM_BARS) {
      this.level = (this.level - 1) as Level;
      this.calm = 0;
    }
    return this.level;
  }
}
