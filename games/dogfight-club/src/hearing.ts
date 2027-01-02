import type { DrawnPlane, FlightEvent, Frame, State } from '@lobster/dogfight/client';
import { isRoll, noseOf, TRICK } from '@lobster/dogfight/flight';
import type { Trick } from '@lobster/dogfight/flight';
import { MISSILE, SPEED } from '@lobster/dogfight/tuning';
import type { Spot } from '@lobster/dogfight/world';
import { LAST_SECONDS } from './tune.ts';

/** Works out what there is to hear, from what the engine says: what it is, where it is, and how loud. sounds.ts makes the sounds. No sound in here, so the tests can read it. */

export type What =
  | 'bone' | 'bonk' | 'hurt' | 'landed' | 'skim' | 'roll' | 'loop' | 'boost'
  | 'launch' | 'quack' | 'squeak' | 'plop' | 'splat' | 'near'
  | 'lock' | 'locked' | 'spotted' | 'caught'
  | 'confetti' | 'parachute' | 'mine-down' | 'back' | 'mine-back' | 'woof'
  | 'count' | 'go' | 'last' | 'tick' | 'over';

export interface Cue {
  what: What;
  /** Where it's from, or null if it's only for you. */
  at: Spot | null;
  /** About you: always heard in full, but still from its side. */
  own: boolean;
  /** How hard a bump was, or how far along a lock is, 0 to 1. 1 if it's left out. */
  hard?: number;
  /** How high it is. 1 if it's left out. */
  pitch?: number;
  /** Seconds from now. */
  wait?: number;
}

/** Somewhere to listen from: the camera, and which way is right. */
export interface Ear { at: Spot; right: Spot }

/** Everything within `CLOSE` is at its loudest. Every `FADES` further is half as loud, and past `EARSHOT` there's nothing. */
export const CLOSE = 22;
const FADES = 42;
export const EARSHOT = 260;
/** Nothing's ever only in one ear. */
const WIDEST = 0.8;

/** How loud something is from there, 0 to 1, and which side it's on, from left, -1, to right, 1. */
export function hear({ at, right }: Ear, spot: Spot): { loud: number; side: number } {
  const way = [spot[0] - at[0], spot[1] - at[1], spot[2] - at[2]] as const;
  const far = Math.hypot(...way);
  if (far >= EARSHOT) return { loud: 0, side: 0 };
  const across = way[0] * right[0] + way[1] * right[1] + way[2] * right[2];
  // It fades right out at the edge of earshot, and things right by you aren't all on one side.
  const loud = Math.min(1, 2 ** (-(far - CLOSE) / FADES)) * Math.min(1, (EARSHOT - far) / 40);
  return { loud, side: (across / Math.max(far, CLOSE)) * WIDEST };
}

const spotOf = ({ plane: { x, y, z } }: DrawnPlane): Spot => [x, y, z];

/** How high each puppy barks, in the order of `BREEDS`. */
const BARKS = [1, 1.22, 0.86, 0.72, 1.4, 1.1] as const;
/** When the two woofs are, in seconds: as its mouth opens (see `BARKS` in puppy.ts). */
const WOOFS = [0.16, 0.7] as const;

/** What the engine's just shown. */
export function cuesFor(event: FlightEvent, me: string): Cue[] {
  if (event.what === 'pop') return [{ what: event.hit ? 'splat' : 'plop', at: event.spot, own: false }];
  const { plane } = event;
  const own = plane.id === me;
  const at = spotOf(plane);
  switch (event.what) {
    case 'shot': return [{ what: 'bone', at, own }];
    case 'launch': return [{ what: 'launch', at, own }];
    case 'hit': return [{ what: own ? 'hurt' : 'bonk', at: event.spot, own }];
    case 'skim': return [{ what: 'skim', at, own, hard: Math.min(1, event.hard / 45) }];
    case 'down': return [{ what: 'confetti', at, own }, { what: 'parachute', at, own, wait: 0.4 }, ...(own ? [{ what: 'mine-down', at: null, own } as const] : [])];
    case 'back': return [{ what: own ? 'mine-back' : 'back', at, own }];
  }
}

/** About how many seconds until a duck gets to somebody. */
export function secondsOff(duck: { spot: Spot; way: Spot; speed: number }, { plane: p }: DrawnPlane): number {
  const to = [p.x - duck.spot[0], p.y - duck.spot[1], p.z - duck.spot[2]] as const;
  const far = Math.max(0.01, Math.hypot(...to));
  const nose = noseOf(p);
  const closing = to.reduce((sum, v, k) => sum + (v / far) * (duck.way[k]! * duck.speed - nose[k]! * p.speed), 0);
  return Math.max(0, far - MISSILE.size) / Math.max(8, closing);
}

/** Seconds between the warning's beeps, with a duck this many seconds off. */
export const beepEvery = (seconds: number): number => Math.min(0.8, 0.13 + Math.max(0, seconds - 0.25) * 0.24);
/** And between its quacks. */
const QUACKS = 0.85;
/** The same warning about a lock isn't given again within this many seconds. */
const AGAIN = 2.5;
/** A lock ticks this many times on its way. */
const LOCK_TICKS = 4;
/** With frames further apart than this, the page has been away, and what changed meanwhile is old news. */
const AWAY = 0.5;

interface Was { trick: Trick; boosting: boolean; score: number }

/** Watches the planes and ducks from frame to frame, and the clock from state to state. */
export class Hearing {
  /** The ducks after you, nearest first. */
  coming: { spot: Spot; seconds: number }[] = [];
  private me: string;
  private breedOf: (id: string) => number;
  private state: State | null = null;
  private planes = new Map<string, Was>();
  private ducks = new Map<number, { lost: boolean; quacksAt: number }>();
  private beepAt = 0;
  private lock = 0;
  private warned = { spotted: -Infinity, caught: -Infinity };
  private lockers = new Map<string, number>();
  private last = -Infinity;
  private news = 0;

  constructor(me: string, breedOf: (id: string) => number) {
    this.me = me;
    this.breedOf = breedOf;
  }

  /** Something from the server: the clock, and your bones landing. */
  hear(state: State): Cue[] {
    const cues: Cue[] = [];
    const was = this.state;
    this.state = state;
    const only = (what: What, hard = 1) => cues.push({ what, at: null, own: true, hard });
    for (const n of state.news) {
      if (n.n <= this.news) continue;
      this.news = n.n;
      if (was && n.what === 'hit' && n.by === this.me && n.on !== this.me) only('landed');
    }
    if (!was) return cues;
    const second = Math.ceil(state.clock - 1e-6);
    const turned = was.phase === state.phase && second < Math.ceil(was.clock - 1e-6);
    if (state.phase !== was.phase) {
      if (state.phase === 'play') only('go');
      if (state.phase === 'done') only('over');
    } else if (turned && state.phase === 'ready' && second <= 3 && second > 0) only('count');
    else if (turned && state.phase === 'play') {
      if (second === LAST_SECONDS) only('last');
      if (second <= 5 && second > 0) only('tick', 1 - second / 6);
    }
    return cues;
  }

  /** A frame, with the time in seconds. */
  step({ planes, missiles }: Pick<Frame, 'planes' | 'missiles'>, now: number): Cue[] {
    const cues: Cue[] = [];
    const away = now - this.last > AWAY;
    this.last = now;
    if (away) {
      this.planes.clear();
      this.ducks.clear();
      this.lockers.clear();
      this.lock = 1;
    }

    // --- Planes ---
    for (const d of planes) {
      const { trick, boosting, score, out } = d.plane;
      const was = this.planes.get(d.id);
      this.planes.set(d.id, { trick, boosting, score });
      if (!was) continue;
      const own = d.id === this.me;
      const at = spotOf(d);
      // It's the same puppy whether it's flying or under a parachute.
      if (score > was.score) for (const wait of WOOFS) cues.push({ what: 'woof', at, own, wait, pitch: BARKS[this.breedOf(d.id)] ?? 1 });
      if (out > 0) continue;
      if (trick !== was.trick && trick !== TRICK.none) cues.push({ what: isRoll(trick) ? 'roll' : 'loop', at, own });
      if (boosting && !was.boosting) cues.push({ what: 'boost', at, own });
    }

    // --- Ducks ---
    const mine = planes.find((d) => d.id === this.me);
    const flying = mine && mine.plane.out === 0 && this.state?.phase === 'play' ? mine : null;
    this.coming = [];
    for (const m of missiles) {
      const sent = this.state?.missiles.find((o) => o.n === m.key);
      const after = flying !== null && sent?.on === this.me;
      const duck = this.ducks.get(m.key) ?? { lost: m.lost, quacksAt: now + 0.3 };
      this.ducks.set(m.key, duck);
      if (m.lost && !duck.lost) cues.push({ what: 'squeak', at: m.spot, own: after });
      duck.lost = m.lost;
      if (m.lost || !after) continue;
      this.coming.push({ spot: m.spot, seconds: secondsOff({ spot: m.spot, way: m.way, speed: sent.speed }, flying) });
      if (now < duck.quacksAt) continue;
      duck.quacksAt = now + QUACKS;
      // Each has a voice of its own.
      cues.push({ what: 'quack', at: m.spot, own: true, pitch: 0.9 + (m.key % 3) * 0.12 });
    }
    for (const key of this.ducks.keys()) if (!missiles.some((m) => m.key === key)) this.ducks.delete(key);
    this.coming.sort((a, b) => a.seconds - b.seconds);
    const [first] = this.coming;
    if (first && now >= this.beepAt) {
      this.beepAt = now + beepEvery(first.seconds);
      cues.push({ what: 'near', at: first.spot, own: true, pitch: 1.25 - Math.min(2.5, first.seconds) * 0.1 });
    }

    // --- Locking on, both ways ---
    const full = flying?.plane.lock?.full ?? 0;
    const ticks = Math.floor(full * LOCK_TICKS);
    if (full === 1 && this.lock < 1) cues.push({ what: 'locked', at: null, own: true });
    else if (full < 1 && full > this.lock && ticks > Math.floor(this.lock * LOCK_TICKS)) cues.push({ what: 'lock', at: null, own: true, hard: ticks / LOCK_TICKS });
    this.lock = full;
    for (const d of planes) {
      const on = flying && d.plane.out === 0 && d.plane.lock?.on === this.me ? d.plane.lock.full : 0;
      const was = this.lockers.get(d.id) ?? (away ? 1 : 0);
      this.lockers.set(d.id, on);
      const what = on === 1 && was < 1 ? 'caught' : on > 0 && was === 0 ? 'spotted' : null;
      if (!what || now - this.warned[what] < AGAIN) continue;
      this.warned[what] = now;
      cues.push({ what, at: spotOf(d), own: true });
    }
    return cues;
  }

  /** How far off the nearest plane is that's still flying, or Infinity. */
  static nearest(planes: readonly DrawnPlane[], me: string): number {
    const mine = planes.find((d) => d.id === me);
    if (!mine || mine.plane.out > 0) return Infinity;
    return Math.min(Infinity, ...planes.filter((d) => d !== mine && d.plane.out === 0).map((d) => Math.hypot(d.plane.x - mine.plane.x, d.plane.y - mine.plane.y, d.plane.z - mine.plane.z)));
  }
}

/** What an engine sounds like: a fat little propeller, higher the faster it goes. `loud` is 0 to 1, and `chop` the beats of its blades a second. */
export interface Engine { pitch: number; bright: number; loud: number; chop: number; wind: number }
export function engineOf({ plane: p }: DrawnPlane): Engine {
  const fast = Math.min(1.1, Math.max(0, (p.speed - SPEED.least) / (SPEED.boost - SPEED.least)));
  return { pitch: 58 + fast * 62 + (p.boosting ? 14 : 0), bright: 0.3 + fast * 0.5 + (p.boosting ? 0.2 : 0), loud: 0.55 + fast * 0.25 + (p.boosting ? 0.2 : 0), chop: 9 + fast * 9, wind: fast * fast };
}

/** Whether they're locked on to you, or a duck's on its way. */
export const isChased = (planes: readonly DrawnPlane[], me: string, coming: number): boolean => coming > 0 || planes.some((d) => d.plane.out === 0 && d.plane.lock?.on === me && d.plane.lock.full === 1);
