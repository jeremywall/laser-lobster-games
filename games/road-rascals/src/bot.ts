import { gasFor, steerAlong } from './driver.ts';
import { HALF_WIDTH, locate } from './track.ts';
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
    const steer = steerAlong(k, spot, this.lane);
    k.skill = this.skill;
    const gas = gasFor(spot, k.speed);
    match.steer(this.id, steer, gas, ++this.n);

    if (!k.held) {
      this.wait = 0.6 + (this.wobble % 2.5);
    } else {
      this.wait -= 0.05;
      if (this.wait <= 0 && (k.held !== 'banana' || this.someoneBehind(match))) match.use(this.id);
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
