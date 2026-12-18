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
 * still with the gun put away, which is what the person model adds them to.
 */
export interface Moves {
  /** How far the whole body hops up. */
  lift: number;
  /** The whole body turning about, leaning sideways, and tipping forward. */
  turn: number;
  lean: number;
  tip: number;
  /** Both arms swinging up (+) together, twisting side to side, and tilting. */
  arms: number;
  armsTwist: number;
  armsTilt: number;
  /** The head turning and tilting. */
  headTurn: number;
  headTilt: number;
  /** Each leg swinging forward (+), and each knee bending: [left, right]. */
  legs: [number, number];
  knees: [number, number];
}

const still = (): Moves => ({
  lift: 0, turn: 0, lean: 0, tip: 0, arms: 0, armsTwist: 0, armsTilt: 0, headTurn: 0, headTilt: 0, legs: [0, 0], knees: [0, 0],
});

/** The pose for dance `dance` (1 to DANCES.length), `t` seconds in. Anything else stands still. */
export function danceMoves(dance: number, t: number): Moves {
  const m = still();
  if (!isDance(dance) || !Number.isFinite(t)) return m;
  // How far through this go of the loop, 0 to 1, and four beats to a loop.
  const loop = (((t % DANCE_LOOP) + DANCE_LOOP) % DANCE_LOOP) / DANCE_LOOP;
  const beat = loop * 4 * Math.PI * 2;
  switch (dance) {
    case 1: {
      // Happy bounce: hop on every beat, arms up and waving, head bobbing.
      const hop = Math.abs(Math.sin(beat / 2));
      m.lift = hop * 0.28;
      m.knees = [(1 - hop) * 0.6, (1 - hop) * 0.6];
      m.legs = [-(1 - hop) * 0.3, -(1 - hop) * 0.3];
      m.arms = 1.6 + Math.sin(beat) * 0.25;
      m.armsTilt = Math.sin(beat / 2) * 0.35;
      m.headTilt = Math.sin(beat / 2) * 0.25;
      return m;
    }
    case 2: {
      // Robot: stiff moves that snap from one pose to the next, eight to a loop.
      const step = Math.floor(loop * 8);
      const side = step % 2 === 0 ? 1 : -1;
      m.armsTwist = side * 0.6;
      m.arms = step % 4 < 2 ? 0.4 : 1.0;
      m.headTurn = -side * 0.5;
      m.turn = side * 0.15;
      m.knees = step % 4 === 3 ? [0.4, 0.4] : [0, 0];
      m.lift = step % 4 === 3 ? -0.08 : 0;
      return m;
    }
    case 3: {
      // Spin: a full twirl on one foot, arms out, then a pose to finish.
      const spin = Math.min(1, loop / 0.6);
      const eased = spin * spin * (3 - 2 * spin);
      m.turn = eased * Math.PI * 2;
      m.arms = 1.3;
      m.armsTilt = spin < 1 ? 0 : 0.5;
      m.legs = [0, spin < 1 ? 0.5 : 0];
      m.knees = [0, spin < 1 ? 1.2 : 0];
      m.lift = spin < 1 ? Math.sin(spin * Math.PI) * 0.15 : 0;
      m.headTilt = spin < 1 ? 0 : 0.3;
      return m;
    }
    default: {
      // Wiggle: hips swing one way while the arms swing the other, fast.
      const swing = Math.sin(beat);
      m.lean = swing * 0.18;
      m.turn = swing * 0.25;
      m.armsTwist = -swing * 0.9;
      m.arms = 0.2;
      m.armsTilt = -swing * 0.3;
      m.headTilt = -swing * 0.15;
      m.knees = [Math.max(0, swing) * 0.3, Math.max(0, -swing) * 0.3];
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
