/**
 * What the ghosts do. A ghost hides in the furniture, comes out to float about for a while, maybe
 * swoops at someone, and goes back to hide somewhere else. Loose ghosts drift through walls; one
 * held by a beam can't. The match says who's beaming it.
 *
 * That's the basic ghost. The others do the same, except:
 * - a **thrower** fetches food from the kitchen and throws it, instead of swooping;
 * - a **pretender** hides by standing in a nook as a lamp, chair or plant, and stays until it's found;
 * - a **possessor** swoops into people instead of sliming them;
 * - a **splitter** needs two beams, and bursts into three **little** ones, which don't swoop.
 *
 * The **boss** is nothing like them: see boss.ts.
 */
import { grumble } from './boss.ts';
import { angleTo, BACK, clamp, FRONT, middle, PROP_KINDS, WIDE } from './hotel.ts';
import type { Floor, PropKind } from './hotel.ts';
import type { Match, Person, Trap } from './match.ts';
import {
  ARMFUL, BURST_REACH, BURST_SECONDS, DART_SECONDS, DRAG_SPEED, EAGER, FLEE_SECONDS, FLEE_SPEED, FLOAT_SPEED, FLUSH_SECONDS, FLUSTERED, GHOSTS, HIDDEN_FOR,
  HIDE_SPEED, HOLD_FAR, HOLD_NEAR, KIND_SPEED, LITTLE_ONES, LITTLE_TIRES, LOAD_SECONDS, OUT_FOR, PULL_SPEED, RAID_SECONDS, RAID_SPEED,
  REST_SECONDS, RESTLESS, SETTLE_AWAY, SLEEPY_SLOW, SLIPPERY, SMASH_REACH, SPECIALS, STRONGER_PULL, SWOOP_AFTER, SWOOP_HIT, SWOOP_SECONDS, SWOOP_SIGHT,
  SWOOP_SPEED, SWOOP_TURN, SWOOP_WARNING, THROW_EVERY, THROW_SIGHT, THROW_WARNING, TICK_MS, TIRE_SECONDS, TIRED_DRAG_SPEED, TUG_REACH, TUG_SPEED, WRIGGLE,
} from './tuning.ts';
import type { Difficulty, GhostKind } from './tuning.ts';

const DT = TICK_MS / 1000;

export type Mode =
  /** Inside the furniture, on its way there, or floating about. */
  | 'hidden' | 'hiding' | 'float'
  | 'flee' | 'warn' | 'swoop' | 'raid'
  /** Off to the kitchen for food, and winding up to throw some. */
  | 'fetch' | 'aim'
  /** Inside a person. */
  | 'inside'
  /** The boss getting up, about to spit, about to bang on the roof, and worn out. */
  | 'wake' | 'spit' | 'slam' | 'dazed'
  /** In a lunchbox, or safely in the van. */
  | 'trapped' | 'banked';

export interface Ghost {
  id: number;
  kind: GhostKind;
  mode: Mode;
  x: number;
  z: number;
  yaw: number;
  /** The hiding place it's in, or heading for, by its number in the floor's `places`. */
  hide: number;
  /** When it's had enough of what it's doing. */
  until: number;
  /** Where it's drifting to. */
  goal: { x: number; z: number };
  tired: number;
  sleepy: boolean;
  slipperyUntil: number;
  /** When it wriggles out of the beams holding it, unless it's worn out first. */
  wriggleAt: number;
  swoopAt: number;
  /** Who it's after, or inside. */
  prey: string | null;
  /** How long a beam has been shining on its hiding place. */
  flush: number;
  /** How long it's been fiddling with a trap's catch. */
  fiddled: number;
  /** The breakable thing it's right beside, by its number in `fragiles`, or -1. */
  brushing: number;
  /** What a thrower is carrying, and how long it's been helping itself in the kitchen. */
  food: number;
  loaded: number;
  /** What a pretender looks like this time. */
  disguise: PropKind;
  /** How many times in a row the boss has spat (above 0) or banged on the roof (below). */
  streak: number;
}

export function newGhost(id: number, kind: GhostKind = 'basic'): Ghost {
  return {
    id, kind, mode: 'hidden', x: 0, z: 0, yaw: 0, hide: 0, until: 0, goal: { x: 0, z: 0 }, tired: 0, sleepy: false,
    slipperyUntil: 0, wriggleAt: 0, swoopAt: 0, prey: null, flush: 0, fiddled: 0,
    brushing: -1, food: 0, loaded: 0, disguise: 'lamp', streak: 0,
  };
}

/** Which ghosts are on a floor, for a crew of this size. */
export function kindsFor(difficulty: Difficulty, round: number, crew: number): GhostKind[] {
  const seat = clamp(crew, 1, 4) - 1;
  const specials = SPECIALS[difficulty][round - 1]![seat]!;
  // A splitter counts as the little ones it bursts into.
  const extra = specials.filter((k) => k === 'splitter').length * (LITTLE_ONES - 1);
  const basics = GHOSTS[difficulty][round - 1]![seat]! - specials.length - extra;
  return [...specials, ...Array.from({ length: basics }, () => 'basic' as const)];
}

/** Not in a trap or the van, so it's making the hotel scarier. */
export const isLoose = (g: Ghost) => g.mode !== 'trapped' && g.mode !== 'banked';
/** Out where people can see it. */
export const isOut = (g: Ghost) => isLoose(g) && g.mode !== 'hidden' && g.mode !== 'inside';
/** Standing in a nook, pretending to be a lamp, a chair or a plant. */
export const isPretending = (g: Ghost, floor: Floor) => g.mode === 'hidden' && g.hide >= floor.hides.length;

const between = (m: Match, [low, high]: readonly [number, number]) => low + m.random() * (high - low);

export function hideIn(m: Match, g: Ghost, hide: number): void {
  g.mode = 'hidden';
  g.hide = hide;
  Object.assign(g, middle(m.floor.places[hide]!));
  g.until = m.now + between(m, g.kind === 'thrower' || g.kind === 'possessor' ? RESTLESS : HIDDEN_FOR);
  if (isPretending(g, m.floor)) {
    // It never gives itself away: someone has to find it.
    g.until = Infinity;
    g.disguise = PROP_KINDS[Math.floor(m.random() * PROP_KINDS.length)]!;
  }
  g.flush = 0;
  g.prey = null;
  g.brushing = nearestFragile(m.floor, g);
}

/** Whatever breakable thing it's right beside, or -1. */
export const nearestFragile = (floor: Floor, g: { x: number; z: number }) =>
  floor.fragiles.findIndex((f) => Math.hypot(f.x - g.x, f.z - g.z) < SMASH_REACH);

function comeOut(m: Match, g: Ghost): void {
  g.prey = null;
  if (g.kind === 'thrower' && g.food === 0 && m.floor.larder) {
    g.mode = 'fetch';
    g.loaded = 0;
    return;
  }
  g.mode = 'float';
  g.until = m.now + between(m, g.kind === 'pretender' ? FLUSTERED : OUT_FOR);
  g.swoopAt = m.now + between(m, g.kind === 'thrower' ? THROW_EVERY : g.kind === 'possessor' ? EAGER : SWOOP_AFTER[m.difficulty]);
  g.goal = wander(m, g);
}

/** Runs from the crew: to whichever of a few spots is furthest from everyone. */
export function flee(m: Match, g: Ghost, seconds: number): void {
  g.mode = 'flee';
  g.until = m.now + seconds;
  g.prey = null;
  g.fiddled = 0;
  let best = -Infinity;
  for (let i = 0; i < 5; i++) {
    const spot = somewhere(m);
    const near = Math.min(...m.players.map((p) => Math.hypot(p.x - spot.x, p.z - spot.z)));
    if (near > best) [best, g.goal] = [near, spot];
  }
}

function somewhere(m: Match): { x: number; z: number } {
  const inside = m.floor.rooms.filter((r) => r.id !== 'drive');
  const r = inside[Math.floor(m.random() * inside.length)]!;
  return { x: r.x0 + 1.5 + m.random() * (r.x1 - r.x0 - 3), z: r.z0 + 1.5 + m.random() * (r.z1 - r.z0 - 3) };
}

/** Mostly floats round the room it's in, and sometimes sets off for another. A thrower or a possessor goes looking for people. */
function wander(m: Match, g: Ghost): { x: number; z: number } {
  if ((g.kind === 'thrower' || g.kind === 'possessor') && m.random() < 0.6) {
    const [who] = byDistance(m.players, g);
    const angle = m.random() * Math.PI * 2;
    if (who) return { x: clamp(who.x + Math.sin(angle) * 5, -WIDE + 1, WIDE - 1), z: clamp(who.z + Math.cos(angle) * 5, FRONT + 1, BACK - 1) };
  }
  if (m.random() < 0.3) return somewhere(m);
  const angle = m.random() * Math.PI * 2;
  const far = 2 + m.random() * 4;
  return { x: clamp(g.x + Math.sin(angle) * far, -WIDE + 1, WIDE - 1), z: clamp(g.z + Math.cos(angle) * far, FRONT + 1, BACK - 1) };
}

/** The closest first. */
const byDistance = <T extends { x: number; z: number }>(list: readonly T[], from: { x: number; z: number }) =>
  [...list].sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
/** The closest of these people in plain sight. */
const inView = (m: Match, g: Ghost, people: readonly Person[], reach: number) =>
  byDistance(people, g).find((p) => Math.hypot(p.x - g.x, p.z - g.z) < reach && !m.floor.wallBetween(g.x, g.z, p.x, p.z));
/** How fast it goes by itself, at a speed a basic ghost would. */
const paceOf = (g: Ghost, speed: number) => speed * KIND_SPEED[g.kind] * (g.sleepy ? SLEEPY_SLOW : 1);

/** Heads for a spot. Returns how far is left. */
function drift(g: Ghost, to: { x: number; z: number }, speed: number): number {
  const dx = to.x - g.x;
  const dz = to.z - g.z;
  const far = Math.hypot(dx, dz);
  if (far > 0.01) {
    const step = Math.min(far, speed * DT);
    g.x += (dx / far) * step;
    g.z += (dz / far) * step;
    g.yaw += angleTo(g.yaw, Math.atan2(dx, dz)) * 0.2;
  }
  return Math.max(0, far - speed * DT);
}

/** One tick for one ghost. `held` are the people whose beams have hold of it. */
export function haunt(m: Match, g: Ghost, held: Person[]): void {
  if (!isLoose(g)) return;
  if (g.kind === 'boss') return grumble(m, g, held);
  if (held.length > 0) {
    struggle(m, g, held);
    return;
  }
  if (g.mode === 'inside') return ride(m, g);
  g.tired = Math.max(0, g.tired - DT / REST_SECONDS);
  if (g.tired === 0) g.sleepy = false;
  switch (g.mode) {
    case 'hidden': return lurk(m, g);
    case 'float': return float(m, g);
    case 'hiding':
      if (drift(g, middle(m.floor.places[g.hide]!), HIDE_SPEED) < 0.1) hideIn(m, g, g.hide);
      return;
    case 'flee':
      if (drift(g, g.goal, paceOf(g, FLEE_SPEED)) < 0.1 || m.now >= g.until) comeOut(m, g);
      return;
    case 'warn': return puffUp(m, g);
    case 'swoop': return swoop(m, g);
    case 'raid': return raid(m, g);
    case 'fetch': return fetchFood(m, g);
    case 'aim': return windUp(m, g);
  }
}

function lurk(m: Match, g: Ghost): void {
  const finders = m.players.filter((p) => m.shiningAt(p) === g.hide);
  const shining = finders.length;
  g.flush = shining > 0 ? g.flush + DT * shining : Math.max(0, g.flush - DT);
  if (g.flush >= FLUSH_SECONDS) {
    m.flushes++;
    for (const p of finders) p.tally.found++;
    if (isPretending(g, m.floor)) m.reveals++;
    g.flush = 0;
    flee(m, g, DART_SECONDS);
  } else if (m.now >= g.until) {
    comeOut(m, g);
  }
}

function float(m: Match, g: Ghost): void {
  if (drift(g, g.goal, paceOf(g, FLOAT_SPEED)) < 0.1) g.goal = wander(m, g);
  if (m.now >= g.until) {
    g.hide = pickHide(m, g);
    g.mode = 'hiding';
    return;
  }
  if (m.now < g.swoopAt || g.kind === 'little') return;
  if (g.kind === 'thrower') {
    const target = g.food > 0 ? inView(m, g, m.players, THROW_SIGHT) : undefined;
    if (!target) return;
    g.mode = 'aim';
    g.prey = target.id;
    g.until = m.now + THROW_WARNING[m.difficulty];
    return;
  }
  const prey = inView(m, g, m.players.filter((p) => canHit(m, g, p)), SWOOP_SIGHT);
  if (!prey) return;
  g.mode = 'warn';
  g.prey = prey.id;
  g.until = m.now + SWOOP_WARNING[m.difficulty];
}

/** Somewhere nobody else is hiding. A pretender picks an empty nook, and not right under someone's nose. */
function pickHide(m: Match, g: Ghost): number {
  const { hides, nooks, places } = m.floor;
  const taken = new Set(m.ghosts.filter((o) => o.mode === 'hidden' || o.mode === 'hiding').map((o) => o.hide));
  for (const p of m.decor) taken.add(hides.length + p.nook);
  if (g.kind === 'pretender') {
    const empty = nooks.map((_, i) => hides.length + i).filter((i) => {
      const { x, z } = middle(places[i]!);
      return !taken.has(i) && m.players.every((p) => Math.hypot(p.x - x, p.z - z) > SETTLE_AWAY);
    });
    if (empty.length > 0) return empty[Math.floor(m.random() * empty.length)]!;
  }
  const free = hides.map((_, i) => i).filter((i) => !taken.has(i));
  return free[Math.floor(m.random() * free.length)]!;
}

/** Whether a swoop from this ghost would do anything to them. */
const canHit = (m: Match, g: Ghost, p: Person) => (g.kind === 'possessor' ? m.canPossess(p) : m.canSlime(p));

/** Off to the kitchen for an armful of pies and plates. */
function fetchFood(m: Match, g: Ghost): void {
  if (!m.floor.larder) return comeOut(m, g);
  if (drift(g, m.floor.larder, paceOf(g, RAID_SPEED)) > 0.7) return;
  g.loaded += DT;
  if (g.loaded < LOAD_SECONDS) return;
  g.food = ARMFUL;
  g.loaded = 0;
  comeOut(m, g);
}

/** About to throw something: it goes wherever they are when it lets go. */
function windUp(m: Match, g: Ghost): void {
  const prey = g.prey === null ? undefined : m.find(g.prey);
  if (!prey) return comeOut(m, g);
  g.yaw = Math.atan2(prey.x - g.x, prey.z - g.z);
  if (m.now < g.until) return;
  g.food--;
  m.toss(g);
  comeOut(m, g);
}

/** Along for the ride, until it's had enough. */
function ride(m: Match, g: Ghost): void {
  const host = g.prey === null ? undefined : m.find(g.prey);
  if (!host) return comeOut(m, g);
  g.x = host.x;
  g.z = host.z;
  if (m.now >= g.until) m.expel(host, false);
}

function puffUp(m: Match, g: Ghost): void {
  const prey = g.prey === null ? undefined : m.find(g.prey);
  if (!prey) return comeOut(m, g);
  g.yaw = Math.atan2(prey.x - g.x, prey.z - g.z);
  if (m.now < g.until) return;
  g.mode = 'swoop';
  g.until = m.now + SWOOP_SECONDS;
}

function swoop(m: Match, g: Ghost): void {
  const prey = g.prey === null ? undefined : m.find(g.prey);
  if (prey) g.yaw += clamp(angleTo(g.yaw, Math.atan2(prey.x - g.x, prey.z - g.z)), -SWOOP_TURN * DT, SWOOP_TURN * DT);
  g.x = clamp(g.x + Math.sin(g.yaw) * SWOOP_SPEED * DT, -WIDE + 0.7, WIDE - 0.7);
  g.z = clamp(g.z + Math.cos(g.yaw) * SWOOP_SPEED * DT, FRONT + 0.7, BACK - 0.7);
  const reach = g.kind === 'splitter' ? SWOOP_HIT * 1.35 : SWOOP_HIT;
  const hit = m.players.find((p) => canHit(m, g, p) && Math.hypot(p.x - g.x, p.z - g.z) < reach);
  if (hit && g.kind === 'possessor') return m.possess(g, hit);
  if (hit) m.slime(hit);
  if (hit || m.now >= g.until) flee(m, g, FLEE_SECONDS * 0.6);
}

/** Off to let a friend out of a full trap that's been left on the floor. */
function raid(m: Match, g: Ghost): void {
  const trap = m.traps.find((t) => t.raider === g.id);
  if (!trap) return comeOut(m, g);
  if (drift(g, trap, paceOf(g, RAID_SPEED)) > 0.7) return;
  g.fiddled += DT;
  if (g.fiddled >= RAID_SECONDS) m.breakOut(trap, g);
}

/** Sets a ghost after a full trap. Any loose one will do, but not one that's being held. */
export function sendRaider(m: Match, trap: Trap): void {
  const raider = m.ghosts
    .filter((g) => isLoose(g) && g.kind !== 'boss' && g.mode !== 'raid' && g.mode !== 'inside' && g.slipperyUntil <= m.now && m.holding(g).length === 0)
    .sort((a, b) => Math.hypot(a.x - trap.x, a.z - trap.z) - Math.hypot(b.x - trap.x, b.z - trap.z))[0];
  if (!raider) return;
  raider.mode = 'raid';
  raider.prey = null;
  raider.fiddled = 0;
  trap.raider = raider.id;
}

/** Turns a splitter into three little ones, which all run for it. */
export function burst(m: Match, g: Ghost): void {
  for (const p of m.holding(g)) p.lock = null;
  Object.assign(g, { kind: 'little', tired: 0, sleepy: false });
  const others = Array.from({ length: LITTLE_ONES - 1 }, (_, i) => Object.assign(newGhost(m.ghosts.length + i, 'little'), { x: g.x, z: g.z, brushing: g.brushing }));
  m.ghosts.push(...others);
  m.bursts++;
  for (const little of [g, ...others]) slipAway(m, little);
}

/** Whether these beams can drag it, rather than only slow it down. */
export const canDrag = (g: Ghost, beams: number) => beams >= 2 || (beams === 1 && g.sleepy);

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** The open trap that's tugging at a held ghost, if one is. A trap is only open while there's room in it. One beam can't budge a splitter, so nor can a trap. */
function tugger(m: Match, g: Ghost, beams: number): Trap | undefined {
  if (g.kind === 'splitter' && beams < 2) return undefined;
  return byDistance(m.traps.filter((t) => t.state === 'open'), g)
    .find((t) => apart(t, g) <= TUG_REACH && !m.floor.wallBetween(g.x, g.z, t.x, t.z));
}

/** Held by a beam: pulling away, tiring, wriggling free, or being dragged. */
function struggle(m: Match, g: Ghost, held: Person[]): void {
  if (g.kind === 'splitter') {
    // One beam does nothing but slow it down.
    if (held.length >= 2) g.tired = Math.min(1, g.tired + DT / BURST_SECONDS);
    const overTrap = m.traps.some((t) => t.state === 'open' && Math.hypot(t.x - g.x, t.z - g.z) <= BURST_REACH);
    if (g.tired >= 1 - 1e-6 || (held.length >= 2 && overTrap)) return burst(m, g);
  } else {
    const faster = g.kind === 'little' ? LITTLE_TIRES : 1;
    g.tired = Math.min(1, g.tired + (DT * faster * Math.min(2, held.length)) / TIRE_SECONDS);
    if (g.tired >= 1) g.sleepy = true;
  }
  // A worn-out ghost hasn't the strength to wriggle.
  if (!g.sleepy && m.now >= g.wriggleAt) {
    m.wriggles++;
    m.release(g);
    return;
  }
  const middleOf = (pick: (p: Person) => number) => held.reduce((sum, p) => sum + pick(p), 0) / held.length;
  const trap = tugger(m, g, held.length);
  const { yaw } = g;
  if (canDrag(g, held.length)) {
    // Where the beams meet: in front of each person, the way they point.
    const reel = (p: Person) => clamp(Math.hypot(g.x - p.x, g.z - p.z), HOLD_NEAR, HOLD_FAR);
    const goal = { x: middleOf((p) => p.x + Math.sin(p.aim) * reel(p)), z: middleOf((p) => p.z + Math.cos(p.aim) * reel(p)) };
    const from = { x: g.x, z: g.z };
    drift(g, goal, (held.length >= 2 ? DRAG_SPEED : TIRED_DRAG_SPEED) * STRONGER_PULL[m.upgrades.pull]);
    // Pointing close to an open trap is near enough: the beams don't hold it back from there. Point further off to pull it away.
    if (trap && apart(goal, trap) <= TUG_REACH && apart(g, trap) > apart(from, trap)) Object.assign(g, from);
  } else {
    // Straining away from them, swinging from side to side.
    const away = Math.atan2(g.x - middleOf((p) => p.x), g.z - middleOf((p) => p.z)) + Math.sin(m.now * 2.3 + g.id * 2) * 1.1;
    g.x += Math.sin(away) * PULL_SPEED * DT;
    g.z += Math.cos(away) * PULL_SPEED * DT;
  }
  if (trap) drift(g, trap, TUG_SPEED);
  g.yaw = yaw;
  m.floor.pushOutOfWalls(g);
  g.yaw += angleTo(g.yaw, Math.atan2(middleOf((p) => p.x) - g.x, middleOf((p) => p.z) - g.z)) * 0.2;
}

/** A beam has just locked on. */
export function grabbed(m: Match, g: Ghost): void {
  // The boss takes no notice.
  if (g.kind === 'boss') return;
  g.mode = 'float';
  g.prey = null;
  g.fiddled = 0;
  g.wriggleAt = m.now + between(m, WRIGGLE);
}

/** Every beam has let go, so it runs for it. */
export function slipAway(m: Match, g: Ghost): void {
  // The boss is too big to run from anyone.
  if (g.kind === 'boss') return;
  g.slipperyUntil = m.now + SLIPPERY;
  flee(m, g, FLEE_SECONDS);
}
