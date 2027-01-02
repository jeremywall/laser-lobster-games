/** Small arrows round the edge of the screen, pointing at the cars you can't see. */

/** How much of the screen counts as in view: a car at the very edge still gets its arrow. */
const EDGE = 0.96;

/**
 * Which way a car is from the middle of the screen, in radians clockwise from straight up, or null
 * if it's in view. The place is as the camera sees it (x right, y up, z behind), and `wide` and
 * `tall` are how far the screen reaches at 1 unit ahead. Something behind you is toward the bottom.
 */
export function outOfView(x: number, y: number, z: number, wide: number, tall: number): number | null {
  if (z >= 0) return Math.atan2(x, -z);
  if (Math.abs(x) < -z * wide * EDGE && Math.abs(y) < -z * tall * EDGE) return null;
  return Math.atan2(x, y);
}

/** Where on the screen an arrow pointing that way goes: round an oval that keeps clear of the corners, the bars, and the buttons on a phone held upright. */
export function edgeSpot(angle: number, w: number, h: number): { x: number; y: number } {
  const [top, bottom] = [34, h > w ? h * 0.32 : Math.min(104, h * 0.24)];
  const tall = (h - top - bottom) / 2;
  return { x: w / 2 + Math.sin(angle) * (w / 2 - 26), y: top + tall - Math.cos(angle) * tall };
}
