import type { Drop, Meal, Side, Trouble, TroubleKind } from './shared.ts';
import { clamp, TROUBLES } from './shared.ts';
import {
  BITE_SPEEDUP, DROP_AFTER, DROP_CHANCE, FALL_SECONDS, FALL_WEIGHT, FIRST_BITE, FLIP_SECONDS, FLOOR_SECONDS, FUMBLE_SECONDS, GROUND_BELOW, PICKUP_SECONDS,
  QUICK_AFTER, SAUCE_DEPTH, SAUCE_FROM, SAUCE_SPEED, SHAKE_REACH, SHAKE_SPEED, SHAPES, SKY, SQUEEZE_FLAT, SQUEEZE_MOST, SQUEEZE_WIDE, SQUIRT_OUT_SPEED,
  TILT_OUT, TILT_QUICK, TILT_STAY, TROUBLE_AFTER, TROUBLE_RAMP, TROUBLE_REST, TROUBLE_ROOM, TROUBLE_SECONDS, TROUBLE_WARNING, TURN_SECONDS, WARNING_SECONDS,
} from './tuning.ts';

/**
 * The food's shape and when it's bitten, for the server and the browser alike: a burrito, a taco or a
 * sub. `x` runs along it from the middle of the whole thing, and `y` across it, down being more.
 * Tipping it, or turning it over, doesn't change any of this: gravity turns instead (physics.ts).
 */

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/** How much of the food is left, and which ends have been bitten open. */
export interface Tube {
  meal: Meal;
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Radians. More than 0 tips the right end down. */
  tilt: number;
  /** Hot sauce, a squeeze or a flip, from its warning until it's over. */
  trouble: Trouble | null;
  drop: Drop | null;
}

export const wholeTube = (meal: Meal = 'burrito'): Tube => (
  { meal, left: -SHAPES[meal].half, right: SHAPES[meal].half, leftOpen: false, rightOpen: false, tilt: 0, trouble: null, drop: null }
);

const wave = (meal: Meal, x: number, shift: number) => SHAPES[meal].bumps.reduce((sum, b, i) => sum + b.height * Math.sin((x / b.every) * Math.PI * 2 + shift * (i + 1)), 0);
/** The ends curve in, until they're bitten off. */
function curve(meal: Meal, x: number): number {
  const { half, capLength, capRise } = SHAPES[meal];
  const into = Math.max(0, Math.abs(x) - (half - capLength)) / capLength;
  return capRise * Math.min(1.2, into) ** 2;
}

/** How far down the floor is at `x`, and how far up (so less than 0) the ceiling is, or a taco's rim, when nobody's squeezing. */
export const floorAt = (x: number, meal: Meal = 'burrito') => SHAPES[meal].high + wave(meal, x, 0.6) - curve(meal, x) - SHAPES[meal].sag * (x / SHAPES[meal].half) ** 2;
export const ceilingAt = (x: number, meal: Meal = 'burrito') => (
  -SHAPES[meal].high + (meal === 'taco' ? SHAPES[meal].rim * (x / SHAPES[meal].half) ** 2 : wave(meal, x, 2.4) + curve(meal, x))
);
export const slopeOf = (at: (x: number) => number, x: number) => (at(x + 0.05) - at(x - 0.05)) / 0.1;
/** A taco's open along the top, so there's no ceiling to hold on to. */
export const hasCeiling = (tube: Pick<Tube, 'meal'>) => tube.meal !== 'taco';

/** How far a squeeze reaches either side of its middle, and how far its flat part does. */
export function squeezeWidth(tube: Pick<Tube, 'left' | 'right'>): { wide: number; flat: number } {
  const wide = Math.min(SQUEEZE_MOST, (tube.right - tube.left) * SQUEEZE_WIDE);
  return { wide, flat: wide * SQUEEZE_FLAT };
}
type Shape = Pick<Tube, 'meal' | 'left' | 'right' | 'trouble'>;
/** How far the hands have pushed the floor and the ceiling in at `x`. */
export function squeezedAt(tube: Shape, x: number): number {
  const t = tube.trouble;
  if (t?.kind !== 'squeeze' || t.force === 0) return 0;
  const { wide, flat } = squeezeWidth(tube);
  return t.force * SHAPES[tube.meal].squeezeIn * (1 - smooth((Math.abs(x - t.x) - flat) / (wide - flat)));
}
/** The floor and the ceiling as they are right now. */
export const floorIn = (tube: Shape, x: number) => floorAt(x, tube.meal) - squeezedAt(tube, x);
/** How far over a taco's top the napkin is that stops everyone falling out while it's upside down, 0 to 1. */
export const napkinOver = (tube: Shape) => (tube.meal === 'taco' && tube.trouble?.kind === 'flip' ? clamp(tube.trouble.force * 5, 0, 1) : 0);
export function ceilingIn(tube: Shape, x: number): number {
  const rim = ceilingAt(x, tube.meal);
  if (hasCeiling(tube)) return rim + squeezedAt(tube, x);
  // Open to the sky, but for the napkin.
  return -SKY + (rim + SKY) * napkinOver(tube);
}

// --- Trouble ---

/** Whether hot sauce is running over this part of the floor, or will once it's poured. */
export const isWet = (t: Trouble | null, x: number) => t?.kind === 'sauce' && t.side * (x - t.x) > 0;
/** Whether they're standing in it, not hopping over it. */
export const inSauce = (tube: Shape, b: { x: number; y: number; size: number }) =>
  isWet(tube.trouble, b.x) && tube.trouble!.force > 0.2 && b.y + b.size > floorAt(b.x, tube.meal) - SAUCE_DEPTH * tube.trouble!.force;
type Ends = Pick<Tube, 'left' | 'right' | 'leftOpen' | 'rightOpen' | 'trouble'>;
/** Whether a squeeze squirts out whatever's here: between the tight part and an open end. */
export function squirts(tube: Ends, x: number): Side | 0 {
  const t = tube.trouble;
  if (t?.kind !== 'squeeze' || Math.abs(x - t.x) <= squeezeWidth(tube).flat) return 0;
  const side: Side = x > t.x ? 1 : -1;
  return (side === -1 ? tube.leftOpen : tube.rightOpen) ? side : 0;
}
/** Whether being turned over and shaken could tip out someone here: close to an open end. */
export function tumblesOut(tube: Ends, x: number): Side | 0 {
  if (tube.trouble?.kind !== 'flip') return 0;
  if (tube.leftOpen && x < tube.left + SHAKE_REACH) return -1;
  return tube.rightOpen && x > tube.right - SHAKE_REACH ? 1 : 0;
}
/** How fast hot sauce, a squeeze or a shake carries something along, if at all. */
export function driftAt(tube: Tube, b: { x: number; y: number; size: number }): number {
  const t = tube.trouble;
  if (!t || (t.force === 0 && t.sway === 0)) return 0;
  if (t.kind === 'sauce') return inSauce(tube, b) ? t.side * SAUCE_SPEED * t.force : 0;
  if (t.kind === 'flip') return t.side * SHAKE_SPEED * t.sway;
  return squirts(tube, b.x) * SQUIRT_OUT_SPEED * t.force;
}

/** From 1, the right way up, to -1, upside down. */
export const turnOf = (trouble: Pick<Trouble, 'kind' | 'force'> | null) => (trouble?.kind === 'flip' ? Math.cos(Math.PI * trouble.force) : 1);
/** Which way everything falls: 1 is to the floor, and -1 to the ceiling. */
export const downIn = (tube: Pick<Tube, 'trouble'>): Side => (turnOf(tube.trouble) >= 0 ? 1 : -1);
/** How much things weigh, next to usual: less than 0 while it's upside down, and hardly anything as it falls. */
export const weightIn = (tube: Pick<Tube, 'trouble' | 'drop'>) => (tube.drop?.stage === 'fall' ? FALL_WEIGHT : turnOf(tube.trouble));
/** How far down the ground is, once it's been dropped. */
export const groundOf = (meal: Meal) => SHAPES[meal].high + GROUND_BELOW;

// --- The plan for a round ---

export interface Bite {
  side: Side;
  /** It takes everything from `from` to `to`. */
  from: number;
  to: number;
  /** Seconds after "go": when its tooth marks show, and when the teeth close. */
  warnAt: number;
  at: number;
  /** How far the food tips for it, in radians, toward the mouth. */
  tilt: number;
  /** How long it takes to tip that far, how far it rocks the other way first, and how long it stays there after the bite. */
  tiltIn: number;
  rocks: number;
  stays: number;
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

/** Seconds after "go": when the gloves start to fumble it, let go, it lands, it's picked up again, and it's back as it was. */
export interface PlannedDrop { warnAt: number; falls: number; lands: number; picked: number; ends: number }

export interface Plan {
  /** The end the eater starts on. */
  first: Side;
  bites: Bite[];
  troubles: PlannedTrouble[];
  drop: PlannedDrop | null;
  /** When the eater turns the food around, and has finished. */
  turns: { at: number; ends: number }[];
}

/** What goes in the gaps between bites, by how many bites come before each. */
export interface Dealt { troubles: ReadonlyMap<number, TroubleKind>; drop: number | null }
const NOTHING: Dealt = { troubles: new Map(), drop: null };

export const biteSize = (meal: Meal) => (SHAPES[meal].half * 2) / SHAPES[meal].bites;
/** The gaps that can have trouble in them, by how many bites come before. Not the first, not while it's turned around, and not between two quick bites. */
export const troubleGaps = (meal: Meal) => Array.from({ length: SHAPES[meal].bites - 1 }, (_, i) => i + 1)
  .filter((n) => !SHAPES[meal].turns.includes(n) && !SHAPES[meal].quick.includes(n) && (SHAPES[meal].bites - n) * biteSize(meal) >= TROUBLE_ROOM);

/** Picks which gaps between bites have trouble in them this round, and what kind, and whether it's dropped in one of the others. */
export function dealTroubles(random: () => number, meal: Meal = 'burrito'): Dealt {
  const shuffled = <T>(list: readonly T[]) => list.map((item) => ({ item, order: random() })).sort((a, b) => a.order - b.order).map((o) => o.item);
  let gaps = shuffled(troubleGaps(meal));
  const drop = random() < DROP_CHANCE ? gaps.find((n) => n >= DROP_AFTER) ?? null : null;
  gaps = gaps.filter((n) => n !== drop).slice(0, SHAPES[meal].troubles);
  // One of each first, and then whichever.
  return { drop, troubles: new Map(gaps.map((n, i) => [n, TROUBLES[i] ?? TROUBLES[Math.floor(random() * TROUBLES.length)]!])) };
}

/** The shortest a gap can be with trouble or a drop in it, from bite to bite. */
const TROUBLE_GAP = TROUBLE_AFTER + TROUBLE_WARNING + TROUBLE_SECONDS + TROUBLE_REST + WARNING_SECONDS;
const DROP_GAP = TROUBLE_AFTER + FUMBLE_SECONDS + FALL_SECONDS + FLOOR_SECONDS + PICKUP_SECONDS + TROUBLE_REST + WARNING_SECONDS;

/**
 * All of a round's bites, starting at the `first` end, and what happens between them. Everyone sees
 * each thing coming, but only once its warning shows.
 */
export function planBites(first: Side, dealt: Dealt = NOTHING, meal: Meal = 'burrito'): Plan {
  const shape = SHAPES[meal];
  const size = biteSize(meal);
  const bites: Bite[] = [];
  const troubles: PlannedTrouble[] = [];
  const turns: Plan['turns'] = [];
  let drop: PlannedDrop | null = null;
  let [left, right] = [-shape.half, shape.half];
  let at = 0;
  let gap = FIRST_BITE;
  let side = first;
  for (let i = 0; i < shape.bites; i++) {
    const quick = shape.quick.includes(i);
    if (shape.turns.includes(i)) {
      // Once this mouthful's chewed and the food's level again.
      const from = at + TILT_STAY + TILT_OUT;
      turns.push({ at: from, ends: from + TURN_SECONDS });
      at += TURN_SECONDS;
      side = side === 1 ? -1 : 1;
    }
    const kind = dealt.troubles.get(i);
    const warnAt = at + TROUBLE_AFTER;
    let least = 0;
    if (kind) {
      const x = kind === 'sauce' ? (side === -1 ? left : right) - side * (right - left) * SAUCE_FROM : (left + right) / 2;
      troubles.push({ kind, side, x, warnAt, at: warnAt + TROUBLE_WARNING, ends: warnAt + TROUBLE_WARNING + TROUBLE_SECONDS });
      least = TROUBLE_GAP;
    } else if (dealt.drop === i) {
      const falls = warnAt + FUMBLE_SECONDS;
      const lands = falls + FALL_SECONDS;
      drop = { warnAt, falls, lands, picked: lands + FLOOR_SECONDS, ends: lands + FLOOR_SECONDS + PICKUP_SECONDS };
      least = DROP_GAP;
    }
    if (quick) {
      bites.at(-1)!.stays = QUICK_AFTER;
      at += QUICK_AFTER + WARNING_SECONDS;
    } else at += Math.max(gap, least);
    if (!quick) gap *= BITE_SPEEDUP;
    const last = i === shape.bites - 1;
    const bite = side === -1 ? { from: left, to: last ? right : left + size } : { from: last ? left : right - size, to: right };
    if (side === -1) left = bite.to;
    else right = bite.from;
    const degrees = shape.tilts[0] + ((shape.tilts[1] - shape.tilts[0]) * i) / (shape.bites - 1);
    bites.push({
      side, ...bite, warnAt: at - WARNING_SECONDS, at, tilt: (side * degrees * Math.PI) / 180, tiltIn: quick ? TILT_QUICK : shape.tiltIn, rocks: shape.rocks,
      stays: TILT_STAY, last,
    });
  }
  return { first, bites, troubles, drop, turns };
}

/** How far the food is tipped, this many seconds after "go". */
export function tiltAt(plan: Plan, time: number): number {
  let tilt = 0;
  for (const b of plan.bites) {
    const back = b.at + b.stays;
    if (time <= b.warnAt || time >= back + TILT_OUT) continue;
    // A taco rocks away from the mouth first.
    const wrong = b.rocks > 0 ? b.tiltIn : 0;
    const into = time < b.warnAt + wrong ? -b.rocks * smooth((time - b.warnAt) / wrong) : -b.rocks + (1 + b.rocks) * smooth((time - b.warnAt - wrong) / b.tiltIn);
    tilt += b.tilt * (time < back ? into : 1 - smooth((time - back) / TILT_OUT));
  }
  return tilt;
}

/** The trouble at this moment, from its warning until it's over. */
export function troubleAt(plan: Plan, time: number): Trouble | null {
  const t = plan.troubles.find((o) => time >= o.warnAt && time < o.ends);
  if (!t) return null;
  const ramp = t.kind === 'flip' ? FLIP_SECONDS : TROUBLE_RAMP;
  const force = Math.min(smooth((time - t.at) / ramp), smooth((t.ends - time) / ramp));
  const sway = t.kind === 'flip' && time > t.at ? Math.sin(((time - t.at) / (t.ends - t.at)) * Math.PI * 2) : 0;
  return { kind: t.kind, side: t.side, x: t.x, left: Math.max(0, t.at - time), force, sway };
}

/** Where the food is, if it's being dropped at this moment. */
export function dropAt({ drop }: Plan, time: number): Drop | null {
  if (!drop || time < drop.warnAt || time >= drop.ends) return null;
  if (time < drop.falls) return { stage: 'fumble', left: drop.falls - time };
  if (time < drop.lands) return { stage: 'fall', left: drop.lands - time };
  if (time < drop.picked) return { stage: 'floor', left: drop.picked - time };
  return { stage: 'pickup', left: drop.ends - time };
}

/** The end of the food on this side. */
export const endOf = (tube: Pick<Tube, 'left' | 'right'>, side: Side) => (side === -1 ? tube.left : tube.right);
export const isOpen = (tube: Tube, side: Side) => (side === -1 ? tube.leftOpen : tube.rightOpen);
