/**
 * What the ghosts do. A ghost hides in the furniture, comes out to float about for a while, maybe
 * swoops at someone, and goes back to hide somewhere else. Loose ghosts drift through walls; one
 * held by a beam can't. The match says who's beaming it.
 */
import { angleTo, BACK, clamp, fragiles, FRONT, hides, middle, pushOutOfWalls, rooms, wallBetween, WIDE } from './hotel.ts';
import type { Match, Person, Trap } from './match.ts';
import {
  DART_SECONDS, DRAG_SPEED, FLEE_SECONDS, FLEE_SPEED, FLOAT_SPEED, FLUSH_SECONDS, HIDDEN_FOR, HIDE_SPEED, HOLD_FAR, HOLD_NEAR,
  OUT_FOR, PULL_SPEED, RAID_SECONDS, RAID_SPEED, REST_SECONDS, SLEEPY_SLOW, SLIPPERY, SMASH_REACH, STRONGER_PULL, SWOOP_AFTER, SWOOP_HIT, SWOOP_SECONDS, SWOOP_SIGHT,
  SWOOP_SPEED, SWOOP_TURN, SWOOP_WARNING, TICK_MS, TIRE_SECONDS, TIRED_DRAG_SPEED, WRIGGLE,
} from './tuning.ts';

const DT = TICK_MS / 1000;

export type Mode =
  /** Inside the furniture, on its way there, or floating about. */
  | 'hidden' | 'hiding' | 'float'
  | 'flee' | 'warn' | 'swoop' | 'raid'
  /** In a lunchbox, or safely in the van. */
  | 'trapped' | 'banked';

export interface Ghost {
  id: number;
  mode: Mode;
  x: number;
  z: number;
  yaw: number;
  /** The furniture it's in, or heading for. */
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
  prey: string | null;
  /** How long a beam has been shining on its hiding place. */
  flush: number;
  /** How long it's been fiddling with a trap's catch. */
  fiddled: number;
  /** The breakable thing it's right beside, by its number in `fragiles`, or -1. */
  brushing: number;
}

export function newGhost(id: number): Ghost {
  return {
    id, mode: 'hidden', x: 0, z: 0, yaw: 0, hide: 0, until: 0, goal: { x: 0, z: 0 }, tired: 0, sleepy: false,
    slipperyUntil: 0, wriggleAt: 0, swoopAt: 0, prey: null, flush: 0, fiddled: 0,
    brushing: -1,
  };
}

/** Not in a trap or the van, so it's making the hotel scarier. */
export const isLoose = (g: Ghost) => g.mode !== 'trapped' && g.mode !== 'banked';
/** Out where people can see it. */
export const isOut = (g: Ghost) => isLoose(g) && g.mode !== 'hidden';

const between = (m: Match, [low, high]: readonly [number, number]) => low + m.random() * (high - low);

export function hideIn(m: Match, g: Ghost, hide: number): void {
  g.mode = 'hidden';
  g.hide = hide;
  Object.assign(g, middle(hides[hide]!));
  g.until = m.now + between(m, HIDDEN_FOR);
  g.flush = 0;
  g.prey = null;
  g.brushing = nearestFragile(g);
}

/** Whatever breakable thing it's right beside, or -1. */
export const nearestFragile = (g: { x: number; z: number }) =>
  fragiles.findIndex((f) => Math.hypot(f.x - g.x, f.z - g.z) < SMASH_REACH);

function comeOut(m: Match, g: Ghost): void {
  g.mode = 'float';
  g.until = m.now + between(m, OUT_FOR);
  g.swoopAt = m.now + between(m, SWOOP_AFTER);
  g.goal = wander(m, g);
  g.prey = null;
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
  const inside = rooms.filter((r) => r.id !== 'drive');
  const r = inside[Math.floor(m.random() * inside.length)]!;
  return { x: r.x0 + 1.5 + m.random() * (r.x1 - r.x0 - 3), z: r.z0 + 1.5 + m.random() * (r.z1 - r.z0 - 3) };
}

/** Mostly floats round the room it's in, and sometimes sets off for another. */
function wander(m: Match, g: Ghost): { x: number; z: number } {
  if (m.random() < 0.3) return somewhere(m);
  const angle = m.random() * Math.PI * 2;
  const far = 2 + m.random() * 4;
  return { x: clamp(g.x + Math.sin(angle) * far, -WIDE + 1, WIDE - 1), z: clamp(g.z + Math.cos(angle) * far, FRONT + 1, BACK - 1) };
}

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
  if (held.length > 0) {
    struggle(m, g, held);
    return;
  }
  g.tired = Math.max(0, g.tired - DT / REST_SECONDS);
  if (g.tired === 0) g.sleepy = false;
  switch (g.mode) {
    case 'hidden': return lurk(m, g);
    case 'float': return float(m, g);
    case 'hiding':
      if (drift(g, middle(hides[g.hide]!), HIDE_SPEED) < 0.1) hideIn(m, g, g.hide);
      return;
    case 'flee':
      if (drift(g, g.goal, FLEE_SPEED * (g.sleepy ? SLEEPY_SLOW : 1)) < 0.1 || m.now >= g.until) comeOut(m, g);
      return;
    case 'warn': return puffUp(m, g);
    case 'swoop': return swoop(m, g);
    case 'raid': return raid(m, g);
  }
}

function lurk(m: Match, g: Ghost): void {
  const shining = m.players.filter((p) => m.shiningAt(p) === g.hide).length;
  g.flush = shining > 0 ? g.flush + DT * shining : Math.max(0, g.flush - DT);
  if (g.flush >= FLUSH_SECONDS) {
    m.flushes++;
    g.flush = 0;
    flee(m, g, DART_SECONDS);
  } else if (m.now >= g.until) {
    comeOut(m, g);
  }
}

function float(m: Match, g: Ghost): void {
  if (drift(g, g.goal, FLOAT_SPEED * (g.sleepy ? SLEEPY_SLOW : 1)) < 0.1) g.goal = wander(m, g);
  if (m.now >= g.until) {
    // Off to hide somewhere nobody else is hiding, and not right under someone's nose.
    const taken = new Set(m.ghosts.filter((o) => o.mode === 'hidden' || o.mode === 'hiding').map((o) => o.hide));
    const free = hides.map((_, i) => i).filter((i) => !taken.has(i));
    g.hide = free[Math.floor(m.random() * free.length)]!;
    g.mode = 'hiding';
    return;
  }
  if (m.now < g.swoopAt) return;
  const prey = m.players
    .filter((p) => m.canSlime(p) && Math.hypot(p.x - g.x, p.z - g.z) < SWOOP_SIGHT && !wallBetween(g.x, g.z, p.x, p.z))
    .sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0];
  if (!prey) return;
  g.mode = 'warn';
  g.prey = prey.id;
  g.until = m.now + SWOOP_WARNING[m.difficulty];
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
  const hit = m.players.find((p) => m.canSlime(p) && Math.hypot(p.x - g.x, p.z - g.z) < SWOOP_HIT);
  if (hit) m.slime(hit);
  if (hit || m.now >= g.until) flee(m, g, FLEE_SECONDS * 0.6);
}

/** Off to let a friend out of a full trap that's been left on the floor. */
function raid(m: Match, g: Ghost): void {
  const trap = m.traps.find((t) => t.raider === g.id);
  if (!trap) return comeOut(m, g);
  if (drift(g, trap, RAID_SPEED) > 0.7) return;
  g.fiddled += DT;
  if (g.fiddled >= RAID_SECONDS) m.breakOut(trap, g);
}

/** Sets a ghost after a full trap. Any loose one will do, but not one that's being held. */
export function sendRaider(m: Match, trap: Trap): void {
  const raider = m.ghosts
    .filter((g) => isLoose(g) && g.mode !== 'raid' && g.slipperyUntil <= m.now && m.holding(g).length === 0)
    .sort((a, b) => Math.hypot(a.x - trap.x, a.z - trap.z) - Math.hypot(b.x - trap.x, b.z - trap.z))[0];
  if (!raider) return;
  raider.mode = 'raid';
  raider.prey = null;
  raider.fiddled = 0;
  trap.raider = raider.id;
}

/** Whether these beams can drag it, rather than only slow it down. */
export const canDrag = (g: Ghost, beams: number) => beams >= 2 || (beams === 1 && g.sleepy);

/** Held by a beam: pulling away, tiring, wriggling free, or being dragged. */
function struggle(m: Match, g: Ghost, held: Person[]): void {
  g.tired = Math.min(1, g.tired + (DT * Math.min(2, held.length)) / TIRE_SECONDS);
  if (g.tired >= 1) g.sleepy = true;
  // A worn-out ghost hasn't the strength to wriggle.
  if (!g.sleepy && m.now >= g.wriggleAt) {
    m.wriggles++;
    m.release(g);
    return;
  }
  const middleOf = (pick: (p: Person) => number) => held.reduce((sum, p) => sum + pick(p), 0) / held.length;
  if (canDrag(g, held.length)) {
    // Where the beams meet: in front of each person, the way they point.
    const reel = (p: Person) => clamp(Math.hypot(g.x - p.x, g.z - p.z), HOLD_NEAR, HOLD_FAR);
    const goal = { x: middleOf((p) => p.x + Math.sin(p.aim) * reel(p)), z: middleOf((p) => p.z + Math.cos(p.aim) * reel(p)) };
    const { yaw } = g;
    drift(g, goal, (held.length >= 2 ? DRAG_SPEED : TIRED_DRAG_SPEED) * STRONGER_PULL[m.upgrades.pull]);
    g.yaw = yaw;
  } else {
    // Straining away from them, swinging from side to side.
    const away = Math.atan2(g.x - middleOf((p) => p.x), g.z - middleOf((p) => p.z)) + Math.sin(m.now * 2.3 + g.id * 2) * 1.1;
    g.x += Math.sin(away) * PULL_SPEED * DT;
    g.z += Math.cos(away) * PULL_SPEED * DT;
  }
  pushOutOfWalls(g);
  g.yaw += angleTo(g.yaw, Math.atan2(middleOf((p) => p.x) - g.x, middleOf((p) => p.z) - g.z)) * 0.2;
}

/** A beam has just locked on. */
export function grabbed(m: Match, g: Ghost): void {
  g.mode = 'float';
  g.prey = null;
  g.fiddled = 0;
  g.wriggleAt = m.now + between(m, WRIGGLE);
}

/** Every beam has let go, so it runs for it. */
export function slipAway(m: Match, g: Ghost): void {
  g.slipperyUntil = m.now + SLIPPERY;
  flee(m, g, FLEE_SECONDS);
}
