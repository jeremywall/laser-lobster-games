/**
 * When people do whole moves, and how far through one they are: jumping, landing, flinching, being thrown, falling over and
 * getting up. It only watches what the game does with them and picks clips to match (recorded.ts plays them). It never
 * changes where anyone is, when they can shoot, or where they can be hit.
 *
 * Each browser keeps an `Acting` for every player it draws, bots too, and steps it every frame (`stepActing`). It's plain
 * numbers, so it's tested without a browser (test/acting.test.ts).
 */
import { chopAt, swingAt } from './mallet.ts';
import { angleTo, clamp, JUMP } from './physics.ts';
import { layOn, lowestOf, MOVE_CHANNELS, NO_EXTRA, poseOf, sampleMove, SHOULDERS } from './recorded.ts';
import type { Extra, RecordedPose } from './recorded.ts';
import type { State } from './shared.ts';
import { aboutX, aboutY, aboutZ, fromLine, minus, plus, times, turned } from './turns.ts';

// Change these to tune it. Lengths are in units, times in seconds, angles in radians.
/** This far off the ground they're in the air (stepping off a kerb or down stairs isn't), or this far on the way up. */
export const AIR_OFF = 0.55;
const AIR_JUMP = 0.05;
const AIR_RISE = 2;
/** This close to the ground, coming down, they've landed. */
const AIR_ON = 0.06;
/** A drop this far or less (an ordinary jump is about 1.6) is landed softly, and this far or more as hard as it gets. */
export const DROP_SOFT = 1.8;
export const DROP_HARD = 9;
/** Hardly a drop at all: no landing to see. */
const DROP_LEAST = 0.25;
/** How long they take to straighten up after a soft landing and the hardest. */
export const LAND_SOFT = 0.4;
export const LAND_HARD = 0.85;
/** Landing on the run they sink this much less, so it doesn't look like a stumble. */
const LAND_RUNNING = 0.55;
/** A hit knocks their chest about this far over at most, away from it, and hips a third as far. It swings back in about half a second. */
export const FLINCH_MOST = 0.5;
const FLINCH_KICK = 17;
const FLINCH_SPRING = 150;
const FLINCH_DRAG = 14;
const FLINCH_PUSH = 0.28;
/** This much damage is a hit as hard as it gets. The weakest still shows this much. */
const FLINCH_FULL = 40;
const FLINCH_LEAST = 0.3;
/** Thrown by a blast or a mallet, they've this long to leave the ground, or it's only a flinch. */
const THROWN_SOON = 0.35;
/** Thrown through the air they tip over this far the way they're going. No more, so they're still where shots hit them. */
export const THROWN_TIP = 0.42;
/** How much of the fall's flung legs and hips shows when they're thrown backward. */
const THROWN_FLUNG = 0.75;
/** Falling over takes this long, and then sitting up this long, for someone waiting for help. */
export const FALL_SECONDS = 0.8;
const SIT_UP_SECONDS = 1;
/** Knocked out, they lie there until this long after, then they're gone in a puff. Ghosts come back later than that (GHOST_DELAY). */
export const OUT_SECONDS = 1.15;
/** How far through getting up they're sat, waiting; how far a teammate helping gets them; and how long the rest takes. */
export const SAT = 0.44;
export const HELPED = 0.68;
export const UP_SECONDS = 0.7;
/** Swinging a mallet, how much of the recorded bend shows, and how far their knees give as it lands. */
const CHOP_BEND = 1;
const CHOP_KNEES = 0.05;
/** Going faster than this, or jumping, they skip the rest of getting up. */
const UP_HURRY = 2.5;
/** Lying down, they're this far back, so the middle of them is about where they fell. */
const LYING_BACK = 0.35;

export interface Acting {
  /** In the air from a jump, a drop or a throw. */
  air: boolean;
  /** How high up they were last, and at the top of this jump. */
  y: number;
  top: number;
  /** How fast they're going up, eased. */
  rise: number;
  /** How long they've been in the air. */
  aloft: number;
  /** How much of a running leap it is rather than a hop on the spot, 0 to 1. */
  leap: number;
  /** Landing: how far through it, 0 to 1 (1 when they aren't), how hard, 0 to 1, and how much of it shows. */
  landing: number;
  hard: number;
  depth: number;
  /** How far they're knocked over by hits, to their left and ahead, and how fast it's changing. */
  knock: [number, number];
  knocking: [number, number];
  /** Thrown: which way, to their left and ahead, and how much it shows. `soon` counts down until they've left the ground. */
  way: [number, number];
  thrown: number;
  soon: number;
  /** On their feet, falling over (or sat waiting, once `through` is past 1), or getting up. */
  lying: 'no' | 'fallen' | 'rising';
  /** How far through falling over, 0 to 1, and then sitting up, 1 to 2. */
  through: number;
  /** How far through getting up. */
  up: number;
  /** Out for good: they stay lying down. */
  out: boolean;
}

export const newActing = (): Acting => ({
  air: false, y: NaN, top: 0, rise: 0, aloft: 0, leap: 0, landing: 1, hard: 0, depth: 0, knock: [0, 0], knocking: [0, 0], way: [0, 0], thrown: 0, soon: 0,
  lying: 'no', through: 0, up: 0, out: false,
});

export interface Seen {
  /** How high their feet are, and how far that is over whatever's under them. */
  y: number;
  over: number;
  /** How fast they're going across the ground. */
  speed: number;
  /** Something else has them: a parachute, a bubble, a seat, the tsunami, a dance or a slide. */
  busy: boolean;
  /** Knocked down with a teammate still in, and how far along being helped up they are, 0 to 1. */
  down: boolean;
  help: number;
}

const smooth = (t: number) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };

/** How hard a landing is, 0 to 1, by how far they fell. */
export const hardness = (drop: number): number => smooth((drop - DROP_SOFT) / (DROP_HARD - DROP_SOFT));

/** Moves them on a frame. */
export function stepActing(a: Acting, { y, over, speed, busy, down, help }: Seen, dt: number): void {
  if (dt <= 0) return;
  // Just turned up, or put somewhere else: nothing carries over.
  const moved = (y - a.y) / dt;
  const jolted = !(Math.abs(moved) < 90);
  a.y = y;
  a.rise = jolted ? 0 : a.rise + (moved - a.rise) * (1 - Math.exp(-30 * dt));

  // Down, and back up.
  if (down || a.out) {
    if (a.lying !== 'fallen') Object.assign(a, { lying: 'fallen', through: 0, up: 0, landing: 1 });
    // They don't hit the ground before the ground's there.
    const most = over > 0.3 ? 0.4 : a.out ? 1 : 2;
    a.through = Math.min(Math.max(a.through, most), a.through + dt / (a.through < 1 ? FALL_SECONDS : SIT_UP_SECONDS));
    const to = a.through < 2 ? 0 : SAT + (HELPED - SAT) * smooth(help);
    a.up = a.through < 2 ? SAT * smooth(a.through - 1) : a.up + (to - a.up) * (1 - Math.exp(-6 * dt));
  } else if (a.lying === 'fallen') a.lying = 'rising';
  if (a.lying === 'rising') {
    a.up += (dt / UP_SECONDS) * (1 - SAT);
    if (a.up >= 1 || busy || speed > UP_HURRY || over > AIR_OFF) a.lying = 'no';
  }

  // Knocked about by hits: a spring that settles.
  const step = Math.min(dt, 1 / 30);
  for (const i of [0, 1] as const) {
    a.knocking[i] += (-FLINCH_SPRING * a.knock[i] - FLINCH_DRAG * a.knocking[i]) * step;
    a.knock[i] += a.knocking[i] * step;
  }
  const far = Math.hypot(...a.knock);
  if (far > FLINCH_MOST) for (const i of [0, 1] as const) a.knock[i] *= FLINCH_MOST / far;

  a.landing = Math.min(1, a.landing + dt / (LAND_SOFT + (LAND_HARD - LAND_SOFT) * a.hard));
  a.soon = Math.max(0, a.soon - dt);
  if (busy || jolted || a.lying !== 'no') {
    a.air = false;
    a.aloft = 0;
    a.thrown = 0;
    if (a.lying === 'no') a.landing = 1;
    return;
  }
  if (!a.air) {
    if (over > AIR_OFF || (over > AIR_JUMP && a.rise > AIR_RISE)) {
      Object.assign(a, { air: true, aloft: 0, top: y, leap: smooth((speed - 2) / 5), thrown: a.soon > 0 ? 1 : 0 });
    }
  } else {
    a.aloft += dt;
    a.top = Math.max(a.top, y);
    if (a.soon > 0) a.thrown = 1;
    if (over < AIR_ON && moved <= 0.5) {
      const drop = a.top - y;
      // Thrown, they come down harder than they fell.
      Object.assign(a, { air: false, soon: 0, hard: Math.max(hardness(drop), a.thrown * 0.35), depth: smooth((drop - DROP_LEAST) / 1.2) });
      a.landing = a.depth > 0 ? 0 : 1;
      a.thrown = 0;
    }
  }
}

/** What they stood on has gone: they're in the air, even if they're drawn a little in the past and haven't started to drop. */
export function loseFooting(a: Acting): void {
  if (a.air || a.lying !== 'no') return;
  Object.assign(a, { air: true, aloft: 0, top: a.y, leap: 0, thrown: a.soon > 0 ? 1 : 0 });
}

/** A hit that did this much damage, from `from` (a yaw in the world, or null when there's no telling), on someone facing `yaw`. */
export function flinch(a: Acting, damage: number, from: number | null, yaw: number): void {
  const size = clamp(damage / FLINCH_FULL, FLINCH_LEAST, 1) * FLINCH_KICK;
  const at = from === null ? 0 : angleTo(yaw, from);
  a.knocking[0] -= Math.sin(at) * size;
  a.knocking[1] -= Math.cos(at) * size;
}

/** A blast or a mallet from `from` (as in flinch) that sends them flying. `wait` is how much longer than usual until they're drawn leaving the ground, in seconds. */
export function throwBack(a: Acting, from: number, yaw: number, wait = 0): void {
  const at = angleTo(yaw, from);
  a.way = [-Math.sin(at), -Math.cos(at)];
  a.soon = THROWN_SOON + Math.max(0, wait);
  flinch(a, FLINCH_FULL, from, yaw);
}

const frame = new Float64Array(MOVE_CHANNELS);
const last = new Float64Array(MOVE_CHANNELS);

/** What landing and being hit add to standing and running. */
export function extraOf(a: Acting, moving: number): Extra {
  const [x, z] = a.knock;
  if (a.landing >= 1 && Math.abs(x) + Math.abs(z) < 1e-4) return NO_EXTRA;
  const extra: Extra = { sink: 0, push: [x * FLINCH_PUSH, z * FLINCH_PUSH], hips: [z * 0.35, 0, -x * 0.35], chest: [z, x * 0.5, -x] };
  if (a.landing < 1) {
    // Only the way they sink and fold comes from the clips: the feet stay where they really are. All of it's from where the clip ends, so it ends at nothing.
    frame.fill(0);
    last.fill(0);
    for (const [name, share] of [['land', 1 - a.hard], ['crash', a.hard]] as const) {
      sampleMove(name, a.landing, share, frame);
      sampleMove(name, 1, share, last);
    }
    const shows = a.depth * (1 - (1 - LAND_RUNNING) * moving);
    extra.sink = Math.max(0, last[1]! - frame[1]!) * shows;
    extra.hips[0] += (frame[3]! - last[3]!) * shows;
    extra.chest[0] += (frame[6]! - last[6]!) * shows;
  }
  return extra;
}

/** Adds a mallet's swing to that, `since` seconds after it began: up on their toes with it, then folded right over as it lands. The feet stay where they are. */
export function swinging(extra: Extra, since: number): Extra {
  const { at, shows } = chopAt(since);
  if (shows <= 0) return extra;
  frame.fill(0);
  sampleMove('chop', at, shows * CHOP_BEND, frame);
  const more = (from: number, to: readonly number[]) => to.map((v, i) => v + frame[from + i]!) as [number, number, number];
  return {
    sink: extra.sink - frame[1]! + CHOP_KNEES * Math.max(0, swingAt(since)), push: [extra.push[0] + frame[0]!, extra.push[1] + frame[2]!],
    hips: more(3, extra.hips), chest: more(6, extra.chest),
  };
}

/** How much of the way they turn toward where they're going shows in the air. */
const AIR_ROUND = 0.8;

/** In the air. `turn` is how far their legs are turned toward the way they're going (see gait.ts), and `upper` how far the chest is turned round for holding a weapon. */
export function airPose(a: Acting, turn: number, upper: number): RecordedPose {
  frame.fill(0);
  // Where in the jump they are goes by how fast they're going up: leaving the ground, at the top, or about to land.
  // Falling a long way, they stay about ready to land, with their legs treading a little.
  const falling = a.rise < -JUMP;
  const at = clamp(0.5 - a.rise / (2 * JUMP), 0, 1) - (falling ? 0.16 * (0.5 - 0.5 * Math.cos((a.rise + JUMP) * 0.55)) : 0);
  const back = a.thrown * Math.max(0, -a.way[1]) * THROWN_FLUNG;
  sampleMove('hop', at, (1 - a.leap) * (1 - back), frame);
  sampleMove('leap', at, a.leap * (1 - back), frame);
  sampleMove('fall', 0.32 + 0.06 * Math.sin(a.aloft * 11), back, frame);
  frame[0] = frame[1] = frame[2] = 0;
  frame[7]! *= SHOULDERS;
  const pose = poseOf(frame);
  const [x, z] = a.way;
  const tip = THROWN_TIP * a.thrown;
  // They tip about their middle, which stays where it was. The chest stays on the aim.
  const over = fromLine(z * tip + a.knock[1] * 0.4, 0, -x * tip - a.knock[0] * 0.4);
  const chest = times(times(times(fromLine(a.knock[1] * 0.3, 0, -a.knock[0] * 0.3), over), pose.chest), aboutY(upper));
  return { ...pose, pelvis: times(times(over, aboutY(turn * AIR_ROUND * (1 - back))), pose.pelvis), chest, shoulders: plus(pose.at, turned(over, minus(pose.shoulders, pose.at))) };
}

/** Falling over, down, or getting up, on ground that leans like `slope`. `woozy` rocks them about while they're sat waiting. */
export function lyingPose(a: Acting, slope: readonly [number, number], time: number): RecordedPose {
  frame.fill(0);
  const fallen = a.lying === 'fallen';
  // Lying flat, the end of falling over melts into the start of getting up.
  const over = fallen ? smooth((a.through - 0.85) / 0.35) : 1;
  sampleMove('fall', Math.min(1, a.through), 1 - over, frame);
  sampleMove('getup', a.up, over, frame);
  const lies = fallen && a.through < 1 ? a.through : 1;
  // The two recordings lie down in different spots.
  frame[2]! -= (1 - over) * LYING_BACK * lies - over * LYING_BACK * (1 - a.up);
  const pose = layOn(poseOf(frame), slope, smooth(-frame[1]! / 0.45));
  // Whatever's lowest rests on the ground, whichever way that leans.
  const up = lowestOf(pose, slope);
  pose.at[1] -= up;
  pose.shoulders[1] -= up;
  const woozy = fallen ? smooth(a.through - 1) : 0;
  if (woozy > 0) {
    const sway = times(aboutZ(0.13 * woozy * Math.sin(time * 2.3)), aboutX(0.06 * woozy * Math.sin(time * 1.7)));
    pose.chest = times(sway, pose.chest);
    pose.shoulders = plus(pose.at, turned(sway, minus(pose.shoulders, pose.at)));
  }
  return pose;
}

/** Whether they're sat up waiting for help, with the stars going round their head. */
export const isSat = (a: Acting): boolean => a.lying === 'fallen' && a.through > 1.6;

/** A blast that did damage was this close. */
const BLAST_NEAR = 9;

/** Someone hit this tick: how hard, where from (null when there's no telling), and whether it sent them flying. */
export interface Blow {
  on: string;
  damage: number;
  from: [number, number] | null;
  thrown: boolean;
}

type Struck = Pick<State, 'players' | 'hits' | 'bonks' | 'booms' | 'rams' | 'swipes' | 'gusts' | 'slams' | 'confetti' | 'cracks' | 'aliens' | 'animals' | 'bumps' | 'squatch' | 'pigeon'>;

/** Everyone who was hit or knocked about this tick, and where it came from. */
export function blowsIn(state: Struck): Blow[] {
  const blows = new Map<string, Blow>();
  const spots = new Map(state.players.map((p) => [p.id, p]));
  const add = (on: string, damage: number, from: readonly [number, number] | null | undefined, thrown: boolean) => {
    if (!spots.has(on)) return;
    const was = blows.get(on);
    // The one that throws them says which way they go.
    const better = from && (!was?.from || (thrown && !was.thrown)) ? [from[0], from[1]] as [number, number] : was?.from ?? null;
    blows.set(on, { on, damage: (was?.damage ?? 0) + damage, from: better, thrown: thrown || !!was?.thrown });
  };
  const at = (id: string): [number, number] | null => { const p = spots.get(id); return p ? [p.x, p.z] : null; };
  const nearest = (on: string, list: readonly (readonly [number, number])[], within = Infinity): readonly [number, number] | null => {
    const [x, z] = at(on) ?? [0, 0];
    const far = (p: readonly [number, number]) => Math.hypot(p[0] - x, p[1] - z);
    const best = list.reduce<readonly [number, number] | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
    return best && far(best) <= within ? best : null;
  };
  for (const [by, on, damage] of state.hits) {
    // The zone wears them down from everywhere at once.
    if (by === 'zone' || !spots.has(on)) continue;
    const blast = nearest(on, state.booms.filter((b) => b[3] === by).map(([x, , z]) => [x, z] as const), BLAST_NEAR);
    if (blast) add(on, damage, blast, true);
    else if (by === 'sasquatch') add(on, damage, state.squatch && [state.squatch[0], state.squatch[2]], true);
    else if (by === 'kraken') add(on, damage, nearest(on, state.slams), true);
    else if (by === 'gnome') add(on, damage, nearest(on, state.confetti.map(([, x, , z]) => [x, z] as const)), false);
    else if (by === 'chicken') add(on, damage, nearest(on, state.cracks.map(([x, , z]) => [x, z] as const)), false);
    else if (by === 'alien') add(on, damage, nearest(on, state.aliens.map(([, x, , z]) => [x, z] as const)), false);
    else if (by === 'zoo') add(on, damage, nearest(on, state.animals.map(([, x, , z]) => [x, z] as const)), false);
    else add(on, damage, by === on ? null : at(by), false);
  }
  for (const [by, on] of state.bonks) add(on, 0, at(by), true);
  for (const [by, on] of state.rams) add(on, 0, at(by), true);
  for (const on of state.swipes) add(on, 0, state.squatch && [state.squatch[0], state.squatch[2]], true);
  for (const on of state.gusts) add(on, 0, state.pigeon && [state.pigeon[0], state.pigeon[2]], true);
  return [...blows.values()];
}

/** Knocks someone standing at (x, z) and facing `yaw` about. */
export function takeBlow(a: Acting, blow: Blow, x: number, z: number, yaw: number, wait = 0): void {
  // From right where they are there's no telling which way.
  const from = blow.from && Math.hypot(blow.from[0] - x, blow.from[1] - z) > 0.05 ? Math.atan2(blow.from[0] - x, blow.from[1] - z) : null;
  if (blow.thrown) throwBack(a, from ?? yaw, yaw, wait);
  else flinch(a, blow.damage, from, yaw);
}
