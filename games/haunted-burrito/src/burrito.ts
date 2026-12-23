import type { Side, Trouble, TroubleKind } from './shared.ts';
import { clamp, TROUBLES } from './shared.ts';
import {
  BITE_SPEEDUP, BITES, BUMPS, CAP_LENGTH, CAP_RISE, FIRST_BITE, FIRST_TILT, HALF_HEIGHT, HALF_LENGTH, LAST_TILT, SAUCE_DEPTH,
  SAUCE_FROM, SAUCE_SPEED, SQUEEZE_FLAT, SQUEEZE_IN, SQUEEZE_MOST, SQUEEZE_WIDE, SQUIRT_OUT_SPEED, TILT_IN, TILT_OUT, TILT_STAY, TROUBLE_AFTER,
  TROUBLE_COUNT, TROUBLE_RAMP, TROUBLE_REST, TROUBLE_ROOM, TROUBLE_SECONDS, TROUBLE_WARNING, TURN_AFTER, TURN_SECONDS, WARNING_SECONDS,
} from './tuning.ts';

/**
 * The burrito's shape and when it's bitten, for the server and the browser alike. `x` runs along it
 * from the middle of the whole burrito, and `y` across it, down being more. Tipping the burrito
 * doesn't change any of this: gravity turns instead (physics.ts).
 */

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/** How much of the burrito is left, and which ends have been bitten open. */
export interface Tube {
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Radians. More than 0 tips the right end down. */
  tilt: number;
  /** Hot sauce or a squeeze, from its warning until it's over. */
  trouble: Trouble | null;
}

export const wholeTube = (): Tube => ({ left: -HALF_LENGTH, right: HALF_LENGTH, leftOpen: false, rightOpen: false, tilt: 0, trouble: null });

const wave = (x: number, shift: number) => BUMPS.reduce((sum, b, i) => sum + b.height * Math.sin((x / b.every) * Math.PI * 2 + shift * (i + 1)), 0);
/** The ends curve in, until they're bitten off. */
function curve(x: number): number {
  const into = Math.max(0, Math.abs(x) - (HALF_LENGTH - CAP_LENGTH)) / CAP_LENGTH;
  return CAP_RISE * Math.min(1.2, into) ** 2;
}

/** How far down the floor is at `x`, and how far up (so less than 0) the ceiling is, when nobody's squeezing. */
export const floorAt = (x: number) => HALF_HEIGHT + wave(x, 0.6) - curve(x);
export const ceilingAt = (x: number) => -HALF_HEIGHT + wave(x, 2.4) + curve(x);
export const slopeOf = (at: (x: number) => number, x: number) => (at(x + 0.05) - at(x - 0.05)) / 0.1;

/** How far a squeeze reaches either side of its middle, and how far its flat part does. */
export function squeezeWidth(tube: Pick<Tube, 'left' | 'right'>): { wide: number; flat: number } {
  const wide = Math.min(SQUEEZE_MOST, (tube.right - tube.left) * SQUEEZE_WIDE);
  return { wide, flat: wide * SQUEEZE_FLAT };
}
type Shape = Pick<Tube, 'left' | 'right' | 'trouble'>;
/** How far the hands have pushed the floor and the ceiling in at `x`. */
export function squeezedAt(tube: Shape, x: number): number {
  const t = tube.trouble;
  if (t?.kind !== 'squeeze' || t.force === 0) return 0;
  const { wide, flat } = squeezeWidth(tube);
  return t.force * SQUEEZE_IN * (1 - smooth((Math.abs(x - t.x) - flat) / (wide - flat)));
}
/** The floor and the ceiling as they are right now. */
export const floorIn = (tube: Shape, x: number) => floorAt(x) - squeezedAt(tube, x);
export const ceilingIn = (tube: Shape, x: number) => ceilingAt(x) + squeezedAt(tube, x);

/** Whether hot sauce is running over this part of the floor, or will once it's poured. */
export const isWet = (t: Trouble | null, x: number) => t?.kind === 'sauce' && t.side * (x - t.x) > 0;
/** Whether they're standing in it, not hopping over it. */
export const inSauce = (tube: Shape, b: { x: number; y: number; size: number }) =>
  isWet(tube.trouble, b.x) && tube.trouble!.force > 0.2 && b.y + b.size > floorAt(b.x) - SAUCE_DEPTH * tube.trouble!.force;
/** Whether a squeeze squirts out whatever's here: between the tight part and an open end. */
export function squirts(tube: Omit<Tube, 'tilt'>, x: number): Side | 0 {
  const t = tube.trouble;
  if (t?.kind !== 'squeeze' || Math.abs(x - t.x) <= squeezeWidth(tube).flat) return 0;
  const side: Side = x > t.x ? 1 : -1;
  return (side === -1 ? tube.leftOpen : tube.rightOpen) ? side : 0;
}
/** How fast hot sauce or a squeeze carries something along, if at all. */
export function driftAt(tube: Tube, b: { x: number; y: number; size: number }): number {
  const t = tube.trouble;
  if (!t || t.force === 0) return 0;
  if (t.kind === 'sauce') return inSauce(tube, b) ? t.side * SAUCE_SPEED * t.force : 0;
  return squirts(tube, b.x) * SQUIRT_OUT_SPEED * t.force;
}

export interface Bite {
  side: Side;
  /** It takes everything from `from` to `to`. */
  from: number;
  to: number;
  /** Seconds after "go": when its tooth marks show, and when the teeth close. */
  warnAt: number;
  at: number;
  /** How far the burrito tips for it, in radians, toward the mouth. */
  tilt: number;
  last: boolean;
}

export interface PlannedTrouble {
  kind: TroubleKind;
  side: Side;
  x: number;
  /** Seconds after "go": when its warning shows, when it starts and when it's over. */
  warnAt: number;
  at: number;
  ends: number;
}

export interface Plan {
  /** The end the eater starts on. */
  first: Side;
  bites: Bite[];
  troubles: PlannedTrouble[];
  /** When the eater turns the burrito around, and has finished. */
  turnAt: number;
  turnEnds: number;
}

const BITE_SIZE = (HALF_LENGTH * 2) / BITES;
/** The gaps that can have trouble in them, by how many bites come before. Not the first, and not while it's turned around. */
export const TROUBLE_GAPS = Array.from({ length: BITES - 1 }, (_, i) => i + 1).filter((n) => n !== TURN_AFTER && (BITES - n) * BITE_SIZE >= TROUBLE_ROOM);

/** Picks which gaps between bites have trouble in them this round, and what kind. */
export function dealTroubles(random: () => number): Map<number, TroubleKind> {
  const some = [...TROUBLE_GAPS].map((n) => ({ n, order: random() })).sort((a, b) => a.order - b.order).slice(0, TROUBLE_COUNT);
  // One of each first, and then whichever.
  return new Map(some.map(({ n }, i) => [n, TROUBLES[i] ?? TROUBLES[Math.floor(random() * TROUBLES.length)]!]));
}

/**
 * All of a round's bites, starting at the `first` end, and the trouble between them, by how many
 * bites come before it. Everyone sees each one coming, but only once its warning shows.
 */
export function planBites(first: Side, dealt: ReadonlyMap<number, TroubleKind> = new Map()): Plan {
  const size = BITE_SIZE;
  const bites: Bite[] = [];
  const troubles: PlannedTrouble[] = [];
  let [left, right] = [-HALF_LENGTH, HALF_LENGTH];
  let at = 0;
  let gap = FIRST_BITE;
  let [turnAt, turnEnds] = [0, 0];
  for (let i = 0; i < BITES; i++) {
    if (i === TURN_AFTER) {
      // Once this mouthful's chewed and the burrito's level again.
      turnAt = at + TILT_STAY + TILT_OUT;
      turnEnds = turnAt + TURN_SECONDS;
      at += TURN_SECONDS;
    }
    const side: Side = i < TURN_AFTER ? first : first === 1 ? -1 : 1;
    const kind = dealt.get(i);
    if (kind) {
      const warnAt = at + TROUBLE_AFTER;
      const x = kind === 'squeeze' ? (left + right) / 2 : (side === -1 ? left : right) - side * (right - left) * SAUCE_FROM;
      troubles.push({ kind, side, x, warnAt, at: warnAt + TROUBLE_WARNING, ends: warnAt + TROUBLE_WARNING + TROUBLE_SECONDS });
    }
    at += kind ? Math.max(gap, TROUBLE_AFTER + TROUBLE_WARNING + TROUBLE_SECONDS + TROUBLE_REST + WARNING_SECONDS) : gap;
    gap *= BITE_SPEEDUP;
    const last = i === BITES - 1;
    const bite = side === -1 ? { from: left, to: last ? right : left + size } : { from: last ? left : right - size, to: right };
    if (side === -1) left = bite.to;
    else right = bite.from;
    const degrees = FIRST_TILT + ((LAST_TILT - FIRST_TILT) * i) / (BITES - 1);
    bites.push({ side, ...bite, warnAt: at - WARNING_SECONDS, at, tilt: (side * degrees * Math.PI) / 180, last });
  }
  return { first, bites, troubles, turnAt, turnEnds };
}

/** How far the burrito is tipped, this many seconds after "go". */
export function tiltAt(plan: Plan, time: number): number {
  let tilt = 0;
  for (const b of plan.bites) {
    const back = b.at + TILT_STAY;
    if (time <= b.warnAt || time >= back + TILT_OUT) continue;
    tilt += b.tilt * (time < back ? smooth((time - b.warnAt) / TILT_IN) : 1 - smooth((time - back) / TILT_OUT));
  }
  return tilt;
}

/** The trouble at this moment, from its warning until it's over. */
export function troubleAt(plan: Plan, time: number): Trouble | null {
  const t = plan.troubles.find((o) => time >= o.warnAt && time < o.ends);
  if (!t) return null;
  const force = Math.min(smooth((time - t.at) / TROUBLE_RAMP), smooth((t.ends - time) / TROUBLE_RAMP));
  return { kind: t.kind, side: t.side, x: t.x, left: Math.max(0, t.at - time), force };
}

/** The end of the burrito on this side. */
export const endOf = (tube: Pick<Tube, 'left' | 'right'>, side: Side) => (side === -1 ? tube.left : tube.right);
export const isOpen = (tube: Tube, side: Side) => (side === -1 ? tube.leftOpen : tube.rightOpen);
