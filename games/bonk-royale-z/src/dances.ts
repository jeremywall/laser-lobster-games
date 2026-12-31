/**
 * Dance emotes: short cartoon dances anyone can do to show off, celebrate or tease, during the
 * fight and on the end-of-round screen.
 *
 * A dance loops until you move, jump, get hit (or slimed), or pick another one. You can't shoot
 * while dancing. The server passes each dance on to everyone (PlayerView.dance, and
 * State.dances for the moment one starts), so every screen shows the same dance.
 *
 * All but the robot are recordings of real people (see "Motion capture" in DESIGN.md), and so are the disco storm's groove and
 * the winner's celebration. Here's which one, and when; recorded.ts plays them.
 *
 * Everything here is plain numbers, so the server, the browser and the tests can all use it.
 */

import type { LoopName } from './recorded.ts';

export interface Dance {
  name: string;
  icon: string;
}

/** In order: dance 1 is the happy bounce, and so on. 0 means not dancing. */
export const DANCES: Dance[] = [
  { name: 'Happy bounce', icon: '🐰' },
  { name: 'Robot', icon: '🤖' },
  { name: 'Spin', icon: '🌀' },
  { name: 'Wiggle', icon: '🕺' },
];

/** Whether `n` is a dance (1 to DANCES.length). */
export const isDance = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= DANCES.length;

/** How long one go of a dance takes, in seconds, before it loops. */
export const DANCE_LOOP = 2;
/** The recording each dance plays, how many times over in one go, and none for the robot. */
const RECORDED: (readonly [clip: LoopName, times: number] | null)[] = [['bounce', 2], null, ['spin', 1], ['twist', 2]];
/** The disco groove takes this many beats to come round again. */
export const GROOVE_BEATS = 4;
/** The winner cheers over and over, this long each, once they've stood still for a moment. */
export const CHEER_LOOP = 2.3;
export const CHEER_AFTER = 0.5;
/** Pushing the stick further than this (0 to 1) stops your dance. */
export const DANCE_STOP_MOVE = 0.2;
/** A dance starting is heard this far away. */
export const DANCE_EARSHOT = 40;

// Bots.
/** The chance a bot dances after knocking someone out... */
export const BOT_DANCE_KO = 0.35;
/** ...when nobody else is this close to it. */
export const BOT_DANCE_SAFE = 30;
/** The chance a bot dances when it wins. */
export const BOT_DANCE_WIN = 0.8;
/** How long a bot dances for, in seconds: [least, most]. */
export const BOT_DANCE_SECONDS: [number, number] = [2, 4];

/**
 * How a dancer's body is posed, `t` seconds into a dance. Angles are radians. All are 0 standing
 * still with the gun put away and the arms hanging relaxed at the sides, which is what the person
 * model adds them to. Pairs are [first, second], the same sides as `legs`.
 */
export interface Moves {
  /** How far the whole body hops up. */
  lift: number;
  /** The whole body turning about, leaning sideways, and tipping forward. */
  turn: number;
  lean: number;
  tip: number;
  /**
   * Each arm, turning at its own shoulder: swung forward and up (0 hanging down, π/2 straight out
   * in front), and swung out sideways (0 at the side, π/2 straight out, π straight up). It swings
   * out first, then forward.
   */
  armsUp: [number, number];
  armsOut: [number, number];
  /** Each elbow bending, the forearm folding forward (0 straight, π/2 a right angle). */
  elbows: [number, number];
  /** The head turning and tilting. */
  headTurn: number;
  headTilt: number;
  /** Each leg swinging forward (+), and each knee bending. */
  legs: [number, number];
  knees: [number, number];
  /** The recording to play instead of all of the above (0 to 1 through it), if there is one. */
  clip: readonly [LoopName, number] | null;
  /** How hard the googly eyes are shaken, 0 to 1: a little on big moves, none when still. */
  wobble: number;
}

const still = (): Moves => ({
  lift: 0, turn: 0, lean: 0, tip: 0, armsUp: [0, 0], armsOut: [0, 0], elbows: [0, 0], headTurn: 0, headTilt: 0,
  legs: [0, 0], knees: [0, 0], clip: null, wobble: 0,
});

/** How far through the bounce their feet land together. Half a go later they land apart. */
const BOUNCE_LANDS = 0.37;

/** Eases 0 to 1 in and out. */
const smooth = (x: number) => x * x * (3 - 2 * x);

/** The robot's eight poses, one a step: one arm up and one down by turns, both bent at a right angle. */
function robotPose(step: number): Moves {
  const m = still();
  const side = step % 2 === 0 ? 1 : -1;
  const high = step % 2;
  if (step % 4 < 2) {
    // One upper arm out in front with its forearm pointing up, the other down with its forearm out in front.
    m.armsUp[high] = Math.PI / 2;
    m.armsUp[1 - high] = 0.1;
    m.armsOut = [0.25, 0.25];
  } else {
    // Elbows out to the sides, one forearm pointing forward and the other's upper arm raised higher.
    m.armsOut[high] = 1.2;
    m.armsOut[1 - high] = 0.6;
    m.armsUp = [0.2, 0.2];
  }
  m.elbows = [Math.PI / 2, Math.PI / 2];
  m.headTurn = -side * 0.5;
  m.turn = side * 0.15;
  m.knees = step % 4 === 3 ? [0.4, 0.4] : [0, 0];
  m.legs = step % 4 === 3 ? [0.2, 0.2] : [0, 0];
  m.lift = step % 4 === 3 ? -0.02 : 0;
  return m;
}

/** The pose for dance `dance` (1 to DANCES.length), `t` seconds in. Anything else stands still. */
export function danceMoves(dance: number, t: number): Moves {
  const m = still();
  if (!isDance(dance) || !Number.isFinite(t)) return m;
  // How far through this go of the loop, 0 to 1.
  const loop = (((t % DANCE_LOOP) + DANCE_LOOP) % DANCE_LOOP) / DANCE_LOOP;
  const recorded = RECORDED[dance - 1];
  if (recorded) {
    const [clip, times] = recorded;
    const at = (loop * times) % 1;
    m.clip = [clip, at];
    // The eyes bounce a little as they land from a hop, feet apart and then together, and roll as they twirl.
    if (clip === 'bounce') m.wobble = Math.cos((at - BOUNCE_LANDS) * 2 * Math.PI) ** 8 * 0.6;
    else m.wobble = clip === 'spin' ? Math.max(0, Math.sin((at / 0.65) * Math.PI)) * (at < 0.65 ? 0.3 : 0) : 0.1;
    return m;
  }
  // Robot: stiff moves that click from one pose to the next, eight to a loop, and no eye wobble. The one recording of somebody being a robot is a slow walk round in a circle.
  const steps = loop * 8;
  const step = Math.floor(steps) % 8;
  const from = robotPose((step + 7) % 8);
  const to = robotPose(step);
  // Each move is over in the first fifth of its step, then held dead still.
  const k = smooth(Math.min(1, (steps - Math.floor(steps)) / 0.2));
  const mix = (a: number, b: number) => (k >= 1 ? b : a + (b - a) * k);
  for (const key of ['lift', 'turn', 'lean', 'tip', 'headTurn', 'headTilt'] as const) m[key] = mix(from[key], to[key]);
  for (const key of ['armsUp', 'armsOut', 'elbows', 'legs', 'knees'] as const) {
    m[key] = [mix(from[key][0], to[key][0]), mix(from[key][1], to[key][1])];
  }
  return m;
}

/** The winner's celebration, `t` seconds in: arms flung up, over and over. It isn't a dance: nobody picks it, and it's only for show. */
export const cheerMoves = (t: number): Moves => ({ ...still(), clip: ['cheer', (Math.max(0, t) / CHEER_LOOP) % 1], wobble: 0.25 });

/**
 * With the dance wheel open, the dance (1 to DANCES.length) a press picks, or 0 if it picks none.
 * Keys 1 to 4 come as presses 0 to 3. On a controller the d-pad picks: up, right, down, left.
 */
export function wheelPick(press: string | number): number {
  if (typeof press === 'number') return isDance(press + 1) ? press + 1 : 0;
  return ({ up: 1, next: 2, down: 3, prev: 4 } as Record<string, number>)[press] ?? 0;
}
