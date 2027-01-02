/** Arrows round the edge of the screen for planes you can't see, and the radar. Plain numbers, so the tests can run it. */

/** How much of the screen counts as in view: a plane at the very edge still gets its arrow. */
const EDGE = 0.96;

/**
 * Which way something is from the middle of the screen, in radians clockwise from straight up, or
 * null if it's in view. The place is as the camera sees it (x right, y up, z behind), and `wide`
 * and `tall` are how far the screen reaches at 1 unit ahead.
 */
export function outOfView(x: number, y: number, z: number, wide: number, tall: number): number | null {
  if (z < 0 && Math.abs(x) < -z * wide * EDGE && Math.abs(y) < -z * tall * EDGE) return null;
  // Behind you, height hardly matters: which side it's on does, and right behind is toward the bottom.
  return z < 0 ? Math.atan2(x, y) : Math.atan2(x, -Math.abs(z) + Math.max(0, y) * 0.5);
}

/** Where on the screen an arrow pointing that way goes: round an oval that keeps clear of the clock and the buttons. */
export function edgeSpot(angle: number, w: number, h: number): { x: number; y: number } {
  const [top, bottom] = [Math.min(92, h * 0.16), h > w ? h * 0.3 : Math.min(96, h * 0.16)];
  const tall = (h - top - bottom) / 2;
  return { x: w / 2 + Math.sin(angle) * (w / 2 - 44), y: top + tall - Math.cos(angle) * tall };
}

/** How far the radar sees. */
export const RADAR_RANGE = 320;
/** Higher or lower than you by this much gets a mark. */
export const RADAR_LEVEL = 18;

export interface Blip {
  /** -1 to 1 across and up the radar, with ahead at the top. */
  x: number;
  y: number;
  /** Further off than the radar sees, so it's on the rim. */
  far: boolean;
  /** 1 if it's above you, -1 below, 0 about level. */
  level: -1 | 0 | 1;
}

/** Where something shows on the radar of somebody at `me`, heading `yaw`. */
export function blip(me: { x: number; y: number; z: number }, yaw: number, it: { x: number; y: number; z: number }): Blip {
  const [dx, dz] = [it.x - me.x, it.z - me.z];
  const ahead = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / RADAR_RANGE;
  const right = (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / RADAR_RANGE;
  const size = Math.hypot(ahead, right);
  const scale = size > 1 ? 1 / size : 1;
  const up = it.y - me.y;
  return { x: right * scale, y: ahead * scale, far: size > 1, level: up > RADAR_LEVEL ? 1 : up < -RADAR_LEVEL ? -1 : 0 };
}
