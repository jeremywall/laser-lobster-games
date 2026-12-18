/**
 * The 3rd-person view: the camera sits behind you and over your right shoulder, and looks at a
 * spot along your aim, so the crosshair in the middle still lands about where your shots go.
 *
 * Plain numbers only, so the tests can run it without a browser.
 */
import { aimDirection } from './shared.ts';

/** How far behind your eyes the camera sits. */
export const THIRD_BACK = 4.3;
/** How far it sits over your right shoulder. */
export const THIRD_SIDE = 0.55;
/**
 * How far above your eyes: high enough to look over your own head, so you sit in the lower part
 * of the screen and can see the ground ahead and people behind low cover.
 */
export const THIRD_UP = 1.3;
/** The camera looks at the spot this far along your aim, where the crosshair is spot on. */
export const THIRD_FOCUS = 28;
/** The camera stays this far in front of a wall or the ground behind you. */
export const THIRD_GAP = 0.3;
/** Closer than this, the camera would be inside your head, so your body isn't drawn. */
export const THIRD_INSIDE = 0.9;

/** Where the camera sits, from your eyes, aiming this way: [x, y, z]. */
export function shoulderOffset(yaw: number, pitch: number): [number, number, number] {
  const [fx, fy, fz] = aimDirection(yaw, pitch);
  // Your right, across the ground.
  const rx = -Math.cos(yaw);
  const rz = Math.sin(yaw);
  return [
    -fx * THIRD_BACK + rx * THIRD_SIDE,
    -fy * THIRD_BACK + THIRD_UP,
    -fz * THIRD_BACK + rz * THIRD_SIDE,
  ];
}

/**
 * How far out the camera goes this frame, given how far out there's `room` for (to the first
 * wall or the ground, along the offset) and how far out it was. It pulls in at once, so it never
 * sees through a wall, and eases back out.
 */
export function pullOut(was: number, room: number, length: number, dt: number): number {
  const want = Math.max(0.2, Math.min(length, room - THIRD_GAP));
  return want < was ? want : was + (want - was) * (1 - Math.exp(-6 * dt));
}

/** The view setting, as saved on the device. 3rd person unless you've picked 1st. */
export type View = 'first' | 'third';
export const readView = (saved: string | null): View => (saved === 'first' ? 'first' : 'third');

/** The field of view, in degrees, that the gun in your hands is drawn with. */
export const HAND_FOV = 62;

/**
 * Where, across the view, a sniper's tracer starts while you look through the scope: a touch
 * below the middle, straight ahead. In the scope's narrow view, the real barrel would be well off to the side.
 */
export const SCOPE_MUZZLE = { right: 0, up: -0.03, ahead: 0.6 } as const;

/**
 * The gun is drawn through a 62° lens whatever the view's lens is. A point in front of it
 * (across and up as seen from the view, `ahead` of the eye) shows in the same spot on screen
 * through the view's own lens (`fov`, in degrees) if it's moved across and up by this much.
 */
export function lensScale(fov: number, handFov = HAND_FOV): number {
  return Math.tan((fov * Math.PI) / 360) / Math.tan((handFov * Math.PI) / 360);
}

/**
 * A point seen from your eye: `right` and `up` across the view and `ahead` of you, with the
 * view turned to `yaw` and `pitch` (as `aimDirection` and the camera do), as a point in the world.
 */
export function viewPoint(
  eye: { x: number; y: number; z: number }, yaw: number, pitch: number, right: number, up: number, ahead: number,
): [number, number, number] {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  // Forward, right and up of the view; right is the world's -x when facing +z.
  const f = [sy * cp, sp, cy * cp];
  const r = [-cy, 0, sy];
  const u = [-sp * sy, cp, -sp * cy];
  return [
    eye.x + r[0]! * right + u[0]! * up + f[0]! * ahead,
    eye.y + r[1]! * right + u[1]! * up + f[1]! * ahead,
    eye.z + r[2]! * right + u[2]! * up + f[2]! * ahead,
  ];
}

/**
 * Where the crosshair points: the view's pitch without the kick of recent shots, which settles
 * back by itself. Shots are fired along this, and it's what the server is told, so the kick only
 * moves the view after the shot.
 */
export const aimedPitch = (pitch: number, kicked: number): number => pitch - kicked;
