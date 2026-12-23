/**
 * The 3rd-person view: the camera sits behind you and over your right shoulder, and looks the
 * same way you aim. You stand left of the middle and low on the screen, so the crosshair in the
 * middle is clear.
 *
 * The crosshair is where you shoot: `crosshairAim` casts a ray from the camera through the
 * middle of the screen to the first thing it meets, and you aim from your eyes at that spot. If
 * something between your eyes and that spot is in the way (you're behind cover the camera sees
 * over), `blockedShot` says so, and the shot hits the cover.
 *
 * Plain numbers only, so the tests can run it without a browser.
 */
import { aimDirection } from './shared.ts';

type Point = { readonly x: number; readonly y: number; readonly z: number };

/** How far behind your eyes the camera sits, along your aim. */
export const THIRD_BACK = 3.2;
/** How far it sits over your right shoulder, across the view. */
export const THIRD_SIDE = 1.0;
/**
 * How far above your eyes, up the view: enough to see the ground and pickups ahead, and people
 * behind low cover, but low enough to read as over the shoulder.
 */
export const THIRD_UP = 0.7;
/** Aiming (holding the right mouse button, Z or L2), the camera moves in to this far behind your eyes... */
export const AIM_BACK = 1.9;
/** ...this far over your shoulder... */
export const AIM_SIDE = 0.8;
/** ...and this far above your eyes. */
export const AIM_UP = 0.45;
/** A passenger in a vehicle (see vehicles.ts) is seen from this much further back and up, to see over it. */
export const SEAT_BACK = 1.9;
export const SEAT_UP = 0.6;
/** The crosshair's ray looks this far for something to land on. Past it, you aim at a spot this far out. */
export const CROSSHAIR_FAR = 400;
/** The camera stays this far in front of a wall or the ground behind you. */
export const THIRD_GAP = 0.3;
/** Closer than this, the camera would be inside your head, so your body isn't drawn. */
export const THIRD_INSIDE = 0.9;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Where the camera sits, from your eyes, aiming this way: [x, y, z]. It's fixed to the view, so
 * looking down swings it up and over you, looking up swings it down behind you, and you stay in
 * the same spot on the screen. `zoom` is how far in it's moved for aiming, 0 to 1, and `side`
 * is 1 over your right shoulder and -1 over your left (or anything between, while it swaps).
 * `seat` is how far out it's moved for a passenger, 0 to 1.
 */
export function shoulderOffset(yaw: number, pitch: number, zoom = 0, side = 1, seat = 0): [number, number, number] {
  return viewPoint(
    { x: 0, y: 0, z: 0 }, yaw, pitch,
    mix(THIRD_SIDE, AIM_SIDE, zoom) * side, mix(THIRD_UP + SEAT_UP * seat, AIM_UP + SEAT_UP * 0.5 * seat, zoom),
    -mix(THIRD_BACK + SEAT_BACK * seat, AIM_BACK + SEAT_BACK * 0.5 * seat, zoom),
  );
}

/**
 * How far along a ray (from a point, in a direction) it first meets something, or `far` if it
 * meets nothing.
 */
export type RayHit = (from: readonly [number, number, number], dir: readonly [number, number, number], far: number) => number;

/** Which way to aim from your eyes, the spot the crosshair is on, and how far your eyes are from it. */
export interface Aim {
  yaw: number;
  pitch: number;
  point: [number, number, number];
  reach: number;
}

/**
 * Which way to aim from your `eye` so the shot lands where the crosshair is: the middle of the
 * view from a camera at `cam`, looking along `yaw` and `pitch`. The ray starts level with your
 * eyes, so nothing between the camera and you (a wall at your back) is ever aimed at.
 */
export function crosshairAim(eye: Point, cam: Point, yaw: number, pitch: number, hit: RayHit, far = CROSSHAIR_FAR): Aim {
  const d = aimDirection(yaw, pitch);
  const start = Math.max(0, (eye.x - cam.x) * d[0] + (eye.y - cam.y) * d[1] + (eye.z - cam.z) * d[2]);
  const from: [number, number, number] = [cam.x + d[0] * start, cam.y + d[1] * start, cam.z + d[2] * start];
  const t = start + hit(from, d, far);
  const point: [number, number, number] = [cam.x + d[0] * t, cam.y + d[1] * t, cam.z + d[2] * t];
  const ax = point[0] - eye.x, ay = point[1] - eye.y, az = point[2] - eye.z;
  const reach = Math.hypot(ax, ay, az);
  // Right up against something, there's no telling which way: aim along the view.
  if (reach < 0.05) return { yaw, pitch, point, reach };
  return { yaw: Math.atan2(ax, az), pitch: Math.asin(Math.max(-1, Math.min(1, ay / reach))), point, reach };
}

/** A shot from your eyes stops this much short of the crosshair's spot before it counts as blocked. */
export const BLOCKED_SLACK = 0.25;

/** Whether a shot from your `eye` along `aim` hits something well before the spot the crosshair is on. */
export function blockedShot(eye: Point, aim: Aim, hit: RayHit): boolean {
  if (aim.reach <= BLOCKED_SLACK) return false;
  return hit([eye.x, eye.y, eye.z], aimDirection(aim.yaw, aim.pitch), aim.reach) < aim.reach - BLOCKED_SLACK;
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

/** Riding in on the giant pigeon (see ride.ts), the camera sits this far back from its passengers, along the view... */
export const RIDE_BACK = 15;
/** ...and this far up the view, so the pigeon is low on the screen and the map ahead is clear. */
export const RIDE_UP = 5.5;
/** Which way you look to begin with: ahead and down at the map. */
export const RIDE_PITCH = -0.42;

/** Where the camera sits on the ride, circling the passengers (at `middle`) as you look around: [x, y, z]. In both views. */
export function rideSpot(middle: Point, yaw: number, pitch: number): [number, number, number] {
  return viewPoint(middle, yaw, pitch, 0, RIDE_UP, -RIDE_BACK);
}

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
