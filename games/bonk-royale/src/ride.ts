/**
 * The ride in: everyone sits on a giant pigeon that flies straight across the map, high enough to
 * see where things are, and jumps off when they like, to float down and land where they choose.
 * Anyone still on at the far side is dropped off there, over land. The fight starts when the ride
 * ends. It's a different pigeon from the City's surprise one (see pigeon.ts).
 *
 * Only the line it flies and when it set off cross the network. Where it is, and where everyone on
 * its back is, is worked out the same way by the server and every browser.
 */

// Change these to tune the ride. Times are in seconds.
/** How long the ride is. It's the whole `ready` phase. */
export const RIDE_SECONDS = 15;
/**
 * How high the passengers sit. You fall at GLIDE_FALL and steer at WALK_SPEED (physics.ts), so
 * from here you float for about 10 s and can reach about 90 units from where you jump.
 */
export const RIDE_HEIGHT = 70;
/** How far from the middle it sets off, and ends. Inside every map's edge, so it's always over land. */
export const RIDE_REACH = 180;
/** It passes within this distance of the middle. */
export const RIDE_DRIFT = 45;
/** Nobody can jump in the first moment, so the press that voted for the map doesn't throw you off. */
export const RIDE_BOARD = 1;
/** After the ride it carries on over the edge of the map and climbs away, for this long. */
export const RIDE_LEAVES = 8;
/** The passengers sit in two rows down its back: this far apart across it, and from one to the next. */
const SEAT_WIDE = 1.5;
const SEAT_GAP = 1.75;

/** The line it flies: where it sets off, and where the ride ends. */
export interface Ride { x0: number; z0: number; x1: number; z1: number }
interface Spot { x: number; y: number; z: number; yaw: number }

const round = (n: number) => Math.round(n * 100) / 100;

/** A random straight line over the middle of the map. `angle` is which way it flies, and `drift` (0 to 1) which side of the middle it passes. */
export function planRide(angle: number, drift: number): Ride {
  const off = (drift * 2 - 1) * RIDE_DRIFT;
  const half = Math.sqrt(RIDE_REACH ** 2 - off ** 2);
  const [dx, dz] = [Math.sin(angle), Math.cos(angle)];
  // Across the way it flies.
  const [ox, oz] = [dz * off, -dx * off];
  return { x0: round(ox - dx * half), z0: round(oz - dz * half), x1: round(ox + dx * half), z1: round(oz + dz * half) };
}

/** Where the passengers' part of its back is, `t` seconds after it set off. */
export function rideAt(r: Ride, t: number): Spot {
  const share = Math.max(0, t) / RIDE_SECONDS;
  const over = Math.max(0, t - RIDE_SECONDS);
  return {
    x: r.x0 + (r.x1 - r.x0) * share, y: RIDE_HEIGHT + over ** 1.6 * 1.5, z: r.z0 + (r.z1 - r.z0) * share,
    yaw: Math.atan2(r.x1 - r.x0, r.z1 - r.z0),
  };
}

/** Where a passenger sits on its back, from the middle of the seats: [to its left, forward]. */
export function seatOf(seat: number): [number, number] {
  return [(seat % 2 ? -0.5 : 0.5) * SEAT_WIDE, (1.5 - (Math.floor(seat / 2) % 4)) * SEAT_GAP];
}

/** Where the passenger in this seat is, `t` seconds after it set off. */
export function seatAt(r: Ride, t: number, seat: number): Spot {
  const at = rideAt(r, t);
  const [left, ahead] = seatOf(seat);
  const [sin, cos] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  return { x: at.x + cos * left + sin * ahead, y: at.y, z: at.z - sin * left + cos * ahead, yaw: at.yaw };
}

/** The ride as it's sent to browsers: [x0, z0, x1, z1, when it set off, in `at` units]. */
export type RideView = [number, number, number, number, number];
export const rideOf = ([x0, z0, x1, z1]: RideView): Ride => ({ x0, z0, x1, z1 });

// --- How it looks and sounds, worked out from the same clock so its wings and the whumps match ---

/** One beat of its wings takes this long. It beats them FLAP_BEATS times, then glides, over and over. */
const FLAP_EVERY = 0.9;
const FLAP_BEATS = 4;
const FLAP_ROUND = 5.4;
/** It coos at these moments: setting off, partway, and goodbye. */
export const RIDE_COOS = [1.4, 7.8, 14.4];

/** How far up its wings are, `t` seconds into the ride: -1 right down to 1 right up, and nearly flat as it glides. */
export function wingsAt(t: number): number {
  const into = ((t % FLAP_ROUND) + FLAP_ROUND) % FLAP_ROUND;
  const glide = 0.18 + 0.07 * Math.sin(t * 2.6);
  const beating = FLAP_BEATS * FLAP_EVERY;
  // Easing in and out of the beats, so nothing jumps.
  const strength = Math.max(0, Math.min(1, into / 0.3, (beating - into) / 0.3));
  return glide * (1 - strength) + Math.sin((into / FLAP_EVERY) * Math.PI * 2) * strength;
}

/** How many times its wings have come down by `t` seconds into the ride: each one is a whump. */
export function whumpsBy(t: number): number {
  const rounds = Math.floor(t / FLAP_ROUND);
  // The wings are at the top, and start down, a quarter of the way into each beat.
  const beats = Math.floor((t - rounds * FLAP_ROUND) / FLAP_EVERY + 0.75);
  return rounds * FLAP_BEATS + Math.max(0, Math.min(FLAP_BEATS, beats));
}

/** How far it's lifted by its wings, up and down, with everyone on it. Only for show: the server leaves it out. */
export const bobAt = (t: number) => Math.sin(t * 1.3) * 0.2 - wingsAt(t) * 0.22;
