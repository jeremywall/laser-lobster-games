import type { Match, Person, Target } from './match.ts';
import { clamp } from './physics.ts';
import type { CatStage, CatView } from './shared.ts';
import { gapTo, HALF_X, HALF_Z, isTall } from './town.ts';
import type { Spot } from './town.ts';
import {
  CAT_ARRIVES, CAT_BOLTS, CAT_COMES, CAT_LEAVES, CAT_ROUND, CAT_SWIPES, PAW_REACH, PAW_STAYS, SHADOW_SECONDS, SHADOW_STOPS, SWIPE_AT_MONSTER, SWIPE_GAP,
} from './tuning.ts';

/**
 * The family cat on the server. It wanders in once a round, and a paw comes down a few times, each with a shadow first. Each swipe is meant for
 * a monster, who's batted off the table, or for a building, which is flattened and scores for nobody. Then it's bored and leaves,
 * unless Dad looks in first and shoos it away.
 */

export interface Paw extends Spot {
  /** Who it's meant for, or which building. */
  at: { id: string } | { b: Target };
  landsAt: number;
  landed: boolean;
}

/** Whether someone would be hit if it came down now. On top of the building it's meant for counts, however wide the building is. */
export function isShaded(paw: Paw, p: Person): boolean {
  if ('b' in paw.at && p.y > 0.3 && gapTo(paw.at.b.lot, p) < 0.4) return true;
  return Math.hypot(p.x - paw.x, p.z - paw.z) <= PAW_REACH;
}

const round = (n: number) => Math.round(n * 100) / 100;

export class Cat {
  stage: CatStage | null = null;
  /** When it comes in, or null if it isn't going to (or already has). */
  comesAt: number | null = null;
  paw: Paw | null = null;
  shooed = false;
  /** How many times its paw has come down this game. */
  swipes = 0;
  private ends = 0;
  private left = 0;
  private nextAt = 0;
  private readonly random: () => number;

  constructor(random: () => number) {
    this.random = random;
  }

  private between([low, high]: readonly [number, number]) {
    return low + (high - low) * this.random();
  }

  /** At "go". */
  start(match: Match): void {
    this.clear();
    if (match.round >= CAT_ROUND) this.comesAt = match.now + this.between(CAT_COMES);
  }

  clear(): void {
    this.stage = this.comesAt = this.paw = null;
    this.shooed = false;
  }

  private go(match: Match, shooed: boolean): void {
    this.stage = 'leaves';
    this.shooed = shooed;
    this.paw = null;
    this.ends = match.now + (shooed ? CAT_BOLTS : CAT_LEAVES);
  }

  tick(match: Match, looking: boolean): void {
    const { now } = match;
    if (this.comesAt !== null) {
      // It waits until Dad's gone back upstairs.
      if (now < this.comesAt || match.dad() !== null) return;
      this.comesAt = null;
      this.stage = 'comes';
      this.ends = now + CAT_ARRIVES;
      return;
    }
    if (this.stage === null) return;
    if (looking && this.stage !== 'leaves') this.go(match, true);
    if (this.stage === 'leaves') {
      if (now >= this.ends) this.stage = null;
    } else if (this.stage === 'comes') {
      if (now < this.ends) return;
      this.stage = 'plays';
      this.left = CAT_SWIPES;
      this.nextAt = now;
    } else {
      this.play(match);
    }
  }

  private play(match: Match): void {
    const { now } = match;
    if (this.paw) {
      this.swipe(match, this.paw);
      return;
    }
    if (now < this.nextAt) return;
    if (this.left === 0) {
      this.go(match, false);
      return;
    }
    const at = this.choose(match);
    this.nextAt = now + 0.5;
    if (!at) return;
    this.left--;
    const spot = 'b' in at ? at.b.lot : match.find(at.id)!;
    this.paw = { x: spot.x, z: spot.z, at, landsAt: now + SHADOW_SECONDS, landed: false };
  }

  /** Somebody on the table, or something low enough to flatten. The tall ones are safe: only monsters bring those down. */
  private choose(match: Match): Paw['at'] | null {
    const people = match.onTop().filter((p) => !match.isSafe(p)).map((p) => ({ id: p.id }));
    const buildings = match.town.filter((b) => b.floors.length > 0 && !isTall(b.lot.kind)).map((b) => ({ b }));
    const first = this.random() < SWIPE_AT_MONSTER ? people : buildings;
    const list = first.length > 0 ? first : first === people ? buildings : people;
    return list[Math.floor(this.random() * list.length)] ?? null;
  }

  private swipe(match: Match, paw: Paw): void {
    const { now } = match;
    if (!paw.landed) {
      if ('id' in paw.at && now < paw.landsAt - SHADOW_STOPS) {
        const prey = match.find(paw.at.id);
        if (prey?.status === 'in') Object.assign(paw, { x: clamp(prey.x, -HALF_X, HALF_X), z: clamp(prey.z, -HALF_Z, HALF_Z) });
      }
      if (now < paw.landsAt - 1e-6) return;
      paw.landed = true;
      this.swipes++;
      if ('b' in paw.at) match.flatten(paw.at.b);
      for (const p of match.onTop()) if (isShaded(paw, p)) match.bat(p);
    } else if (now >= paw.landsAt + PAW_STAYS) {
      this.paw = null;
      this.nextAt = now + this.between(SWIPE_GAP);
    }
  }

  view(now: number): CatView | null {
    if (!this.stage) return null;
    const { paw } = this;
    return {
      stage: this.stage,
      shooed: this.shooed,
      swipes: this.swipes,
      paw: paw && { x: round(paw.x), z: round(paw.z), lands: round(Math.max(0, paw.landsAt - now)), down: paw.landed },
    };
  }
}
