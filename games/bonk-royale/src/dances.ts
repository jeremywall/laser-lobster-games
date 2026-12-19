/**
 * Dance emotes: short cartoon dances anyone can do to show off, celebrate or tease, during the
 * fight and on the end-of-round screen.
 *
 * A dance loops until you move, jump, get hit (or slimed), or pick another one. You can't shoot
 * while dancing. The server passes each dance on to everyone (PlayerView.dance, and
 * State.dances for the moment one starts), so every screen shows the same dance.
 *
 * Everything here is plain numbers, so the server, the browser and the tests can all use it.
 */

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
  /** How hard the googly eyes are shaken, 0 to 1: a little on big moves, none when still. */
  wobble: number;
}

const still = (): Moves => ({
  lift: 0, turn: 0, lean: 0, tip: 0, armsUp: [0, 0], armsOut: [0, 0], elbows: [0, 0], headTurn: 0, headTilt: 0,
  legs: [0, 0], knees: [0, 0], wobble: 0,
});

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
  // How far through this go of the loop, 0 to 1, and four beats to a loop.
  const loop = (((t % DANCE_LOOP) + DANCE_LOOP) % DANCE_LOOP) / DANCE_LOOP;
  const beat = loop * 4 * Math.PI * 2;
  switch (dance) {
    case 1: {
      // Happy bounce: a hop on every beat, both arms flung up on the way up and down on landing.
      const hop = Math.abs(Math.sin(beat / 2));
      // Landing in a crouch, low enough that the feet stay on the ground.
      m.lift = hop * 0.28 - (1 - hop) * 0.04;
      m.knees = [(1 - hop) * 0.6, (1 - hop) * 0.6];
      m.legs = [(1 - hop) * 0.3, (1 - hop) * 0.3];
      m.armsOut = [0.3 + hop * 2.2, 0.3 + hop * 2.2];
      m.armsUp = [hop * 0.25, hop * 0.25];
      m.elbows = [0.4 - hop * 0.25, 0.4 - hop * 0.25];
      m.headTilt = Math.sin(beat / 2) * 0.25;
      // The eyes bounce a little as they land.
      m.wobble = (1 - hop) ** 4 * 0.6;
      return m;
    }
    case 2: {
      // Robot: stiff moves that click from one pose to the next, eight to a loop, and no eye wobble.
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
    case 3: {
      // Spin: a full twirl on one foot with arms out wide and a little hop, then a "ta-da!" pose.
      if (loop < 0.6) {
        const spin = loop / 0.6;
        const tuck = Math.sin(spin * Math.PI);
        m.turn = smooth(spin) * Math.PI * 2;
        m.lift = tuck * 0.15;
        m.legs = [0, tuck * 0.5];
        m.knees = [0, tuck * 1.2];
        m.wobble = tuck * 0.3;
      } else m.turn = Math.PI * 2;
      // The "ta-da!": one arm up high, the other pointing out in front, head cocked.
      const ta = loop < 0.6 ? 0 : Math.sin(((loop - 0.6) / 0.4) * Math.PI);
      m.armsOut = [1.35 + ta * 1.1, 1.35 - ta * 0.6];
      m.armsUp = [0, ta * 1.1];
      m.elbows = [0.15, 0.15];
      m.headTilt = ta * 0.3;
      return m;
    }
    default: {
      // Wiggle: the hips sway side to side while both arms wave overhead, by turns.
      const swing = Math.sin(beat);
      m.lean = swing * 0.18;
      m.turn = swing * 0.25;
      m.armsOut = [2.45 + 0.3 * swing, 2.45 - 0.3 * swing];
      m.armsUp = [0.15, 0.15];
      m.elbows = [0.5 + 0.4 * Math.cos(beat), 0.5 - 0.4 * Math.cos(beat)];
      m.headTilt = -swing * 0.15;
      m.knees = [Math.max(0, swing) * 0.3, Math.max(0, -swing) * 0.3];
      m.wobble = 0.1;
      return m;
    }
  }
}

/**
 * With the dance wheel open, the dance (1 to DANCES.length) a press picks, or 0 if it picks none.
 * Keys 1 to 4 come as presses 0 to 3. On a controller the d-pad picks: up, right, down, left.
 */
export function wheelPick(press: string | number): number {
  if (typeof press === 'number') return isDance(press + 1) ? press + 1 : 0;
  return ({ up: 1, next: 2, down: 3, prev: 4 } as Record<string, number>)[press] ?? 0;
}
