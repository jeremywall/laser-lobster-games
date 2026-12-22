import type { Cue } from './cues.ts';
import type { Spot } from './house.ts';

/** The old house's own noises: floorboards that creak underfoot, and rivals' ghosts giggling as they go by. */

/** You walk this far between creaks, in meters, at the least and most. */
const CREAK_EVERY = [5, 12] as const;
/** A ghost this close creaks the floor too, and giggles if it's even closer, in meters. */
const HEARS = 5;
const GIGGLES = 3.2;
/** Seconds from one ghost's creak to the next, and one giggle to the next, at the least and most. */
const GHOST_CREAK_WAIT = [1.6, 4] as const;
const GIGGLE_WAIT = [3.5, 8] as const;
/** Further than this in one go isn't walking: it's a new round, or a trapdoor. */
const LEAP = 1.5;

export interface Around {
  /** Where you are, and whether you're walking on floorboards. */
  at: Spot;
  onWood: boolean;
  /** Rivals' ghosts that are up and moving, and whether each is on floorboards. */
  ghosts: readonly (Spot & { onWood: boolean })[];
}

export class Spooks {
  private readonly random: () => number;
  private last: Spot | null = null;
  private walked = 0;
  private creakAt: number;
  private ghostWait = 0;
  private giggleWait = 0;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.creakAt = this.between(CREAK_EVERY);
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  /** Call it every frame of play. It says what to play just now. */
  update({ at, onWood, ghosts }: Around, dt: number): Cue[] {
    const cues: Cue[] = [];
    const moved = this.last ? Math.hypot(at.x - this.last.x, at.z - this.last.z) : 0;
    this.last = { x: at.x, z: at.z };
    if (onWood && moved < LEAP) this.walked += moved;
    if (this.walked >= this.creakAt) {
      this.walked = 0;
      this.creakAt = this.between(CREAK_EVERY);
      cues.push('creak');
    }
    this.ghostWait -= dt;
    this.giggleWait -= dt;
    const far = (g: Spot) => Math.hypot(g.x - at.x, g.z - at.z);
    if (this.ghostWait <= 0 && ghosts.some((g) => g.onWood && far(g) < HEARS)) {
      this.ghostWait = this.between(GHOST_CREAK_WAIT);
      cues.push('creakFar');
    }
    if (this.giggleWait <= 0 && ghosts.some((g) => far(g) < GIGGLES)) {
      this.giggleWait = this.between(GIGGLE_WAIT);
      cues.push('giggleFar');
    }
    return cues;
  }
}
