import type { PlaneView } from '@lobster/dogfight/client';
import { HEALTH } from '@lobster/dogfight/tuning';

/** How bright a jet is, and how long its flames are. Plain numbers, so the tests can check that nothing flashes. */

/** A hurt jet dims and brightens once in this long. Nothing may flash faster than once every 2 s. */
export const PULSE_SECONDS = 3.2;
/** Under this much health it starts to. */
const HURT = 60;
/** What's left of its glow with hardly any health, which is still easy to see, and how much of that comes and goes. */
const LEAST = 0.62;
const SWING = 0.3;

/** 1 for a jet that's not hurt. Each has its own time for dimming, from its `id`. */
export function jetGlow(health: number, time: number, id: string): number {
  const hurt = 1 - Math.min(1, Math.max(0, health / HEALTH));
  const steady = 1 - (1 - LEAST) * hurt;
  const much = Math.min(1, Math.max(0, (HURT - health) / HURT));
  const own = [...id].reduce((n, c) => n + c.charCodeAt(0), 0);
  return steady * (1 - SWING * much * (0.5 + 0.5 * Math.sin((time / PULSE_SECONDS) * Math.PI * 2 + own)));
}

/** How long its flames are, easing toward what its engines are doing. 1 is just flying along. */
export function pushed(now: number, { boosting, speed }: Pick<PlaneView, 'boosting' | 'speed'>, dt: number): number {
  const want = boosting ? 2.1 : Math.min(1.1, Math.max(0.35, speed / 42));
  return now + (want - now) * (1 - Math.exp(-6 * dt));
}
