import { gasFor, steerAlong } from './driver.ts';
import { gap, HALF_WIDTH, locate } from './track.ts';
import type { Match } from './match.ts';

/** Drives a kart along the track and uses items. Every bot is a little different. */
export class Bot {
  private lane: number;
  /** Seconds before it uses the item it's holding. */
  private wait = 0;
  readonly skill: number;
  private n = 0;
  private wobble: number;

  private id: string;
  /** Seconds spent nearly stopped while trying to go, and seconds left of backing off. */
  private stuck = 0;
  private reverse = 0;

  constructor(id: string, random: () => number = Math.random) {
    this.id = id;
    this.lane = (random() * 2 - 1) * (HALF_WIDTH * 0.5);
    this.skill = 0.9 + random() * 0.07;
    this.wobble = random() * 10;
  }

  think(match: Match): void {
    const k = match.kart(this.id);
    if (!k || match.phase !== 'play') return;
    const spot = locate(k.x, k.z, k.s);
    // Drift between lanes a little, so bots don't all follow one line.
    this.lane = Math.max(-HALF_WIDTH * 0.6, Math.min(HALF_WIDTH * 0.6, this.lane + Math.sin(match.clock * 0.5 + this.wobble) * 0.05));
    this.passing(match, spot);
    let steer = steerAlong(k, spot, this.lane);
    k.skill = this.skill;
    let gas = gasFor(spot, k.speed);
    // Wedged against another kart (or a wall): back off a moment, then go again.
    if (this.reverse > 0) {
      this.reverse -= 0.05;
      gas = -1;
      steer = -steer;
    } else if (k.slip === 0 && Math.abs(k.speed) < 2) {
      this.stuck += 0.05;
      if (this.stuck > 1.2) {
        this.stuck = 0;
        this.reverse = 0.6;
      }
    } else {
      this.stuck = 0;
    }
    match.steer(this.id, steer, gas, ++this.n);

    if (!k.held) {
      this.wait = 0.6 + (this.wobble % 2.5);
    } else {
      this.wait -= 0.05;
      if (this.wait <= 0 && (k.held !== 'banana' || this.someoneBehind(match))) match.use(this.id);
    }
  }

  /** A kart just ahead in our lane: move over to go round it instead of pushing into it. */
  private passing(match: Match, spot: { s: number; side: number }): void {
    const k = match.kart(this.id)!;
    for (const o of match.karts) {
      if (o.id === k.id) continue;
      const ahead = gap(spot.s, o.s);
      if (ahead <= 0 || ahead > 14) continue;
      const side = locate(o.x, o.z, o.s).side;
      if (Math.abs(side - this.lane) > 3.5 || o.speed > k.speed + 2) continue;
      const lane = side + (side > 0 ? -5 : 5);
      this.lane = Math.max(-HALF_WIDTH * 0.7, Math.min(HALF_WIDTH * 0.7, lane));
      return;
    }
  }

  /** A banana is only worth dropping with a rival close behind. */
  private someoneBehind(match: Match): boolean {
    const k = match.kart(this.id)!;
    return match.karts.some((o) => {
      if (o.id === k.id) return false;
      const back = (k.x - o.x) * Math.sin(k.yaw) + (k.z - o.z) * Math.cos(k.yaw);
      return back > 2 && back < 35 && Math.hypot(k.x - o.x, k.z - o.z) < 35;
    });
  }
}
