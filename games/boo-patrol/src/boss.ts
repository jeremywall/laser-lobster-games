/**
 * Old Grumblewick, the hotel's oldest guest: a giant ghost in a nightcap who never checked out, and
 * never got a wink of sleep with all this racket. He gets up once the third floor's ghosts are in the
 * van, and roams the rooftop.
 *
 * - **Awake,** he drifts about, spits slime, and bangs on the roof so that furniture falls out of the
 *   sky. Beams only wear him out: he can't be dragged, but he never wriggles free or runs either.
 * - **Worn out,** he sits down in a daze, and even one beam can drag him, slowly. With both traps open
 *   beside him, he goes into the two of them at once, half in each. Leave him too long and he gets up again.
 */
import { angleTo, clamp } from './hotel.ts';
import type { Ghost } from './ghosts.ts';
import type { Match, Person } from './match.ts';
import {
  BOSS_ALONE, BOSS_CROSS, BOSS_EVERY, BOSS_GRIT, BOSS_HEAVY, BOSS_HELD, BOSS_REACH, BOSS_SPEED, DAZE_KEEPS, DAZE_SCARE, DAZE_SECONDS, DRAG_SPEED, DROP_EXTRAS,
  EASY_DAZE, HOLD_FAR, HOLD_NEAR, SLAM_WARNING, SPIT_SIGHT, SPIT_SPREAD, SPIT_WARNING, STRONGER_PULL, TICK_MS, TIRED_DRAG_SPEED, WAKE_SECONDS,
} from './tuning.ts';

const DT = TICK_MS / 1000;

export const BOSS_NAME = 'Old Grumblewick';

/** Furniture that falls out of the sky. */
export type DropKind = 'sofa' | 'armchair' | 'tub' | 'wardrobe' | 'drum' | 'toybox';
export const DROP_KINDS: readonly DropKind[] = ['sofa', 'armchair', 'tub', 'wardrobe', 'drum', 'toybox'];

const between = (m: Match, [low, high]: readonly [number, number]) => low + m.random() * (high - low);
const seat = (m: Match) => clamp(m.players.length, 1, 4) - 1;
const lairOf = (m: Match) => m.floor.lair!;
/** Everyone he can see, closest first. */
const inSight = (m: Match, g: Ghost): Person[] => m.players
  .filter((p) => Math.hypot(p.x - g.x, p.z - g.z) < SPIT_SIGHT && !m.floor.wallBetween(g.x, g.z, p.x, p.z))
  .sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z));
const stayHome = (m: Match, at: { x: number; z: number }) => {
  const { x0, x1, z0, z1 } = lairOf(m);
  at.x = clamp(at.x, x0, x1);
  at.z = clamp(at.z, z0, z1);
};

/** Up he gets, in the middle of the roof. Beams catch on him already, so they don't run past him and cross, but don't wear him out yet. */
export function wake(m: Match, g: Ghost): void {
  const { x0, x1, z0, z1 } = lairOf(m);
  Object.assign(g, { mode: 'wake', x: (x0 + x1) / 2, z: (z0 + z1) / 2, yaw: Math.PI, until: m.now + WAKE_SECONDS });
}

/** One tick of him. `held` are the people whose beams are on him. */
export function grumble(m: Match, g: Ghost, held: Person[]): void {
  if (g.mode === 'wake') {
    if (m.now >= g.until) carryOn(m, g);
    return;
  }
  if (g.mode === 'dazed') return daze(m, g, held);
  for (const p of held) p.tally.wore += DT;
  g.tired = Math.min(1, g.tired + (held.length * DT) / BOSS_GRIT[m.difficulty][seat(m)]!);
  if (g.tired >= 1 - 1e-6) {
    g.mode = 'dazed';
    g.sleepy = true;
    g.until = m.now + DAZE_SECONDS[seat(m)]! + (m.difficulty === 'easy' ? EASY_DAZE : 0);
    m.dazes++;
    return;
  }
  const near = inSight(m, g);
  if (near[0]) g.yaw += angleTo(g.yaw, Math.atan2(near[0].x - g.x, near[0].z - g.z)) * 0.12;
  if (g.mode === 'spit' || g.mode === 'slam') {
    if (m.now < g.until) return;
    if (g.mode === 'spit') spit(m, g, near);
    else slam(m, near);
    return carryOn(m, g);
  }
  drift(m, g, held.length > 0 ? BOSS_HELD : 1);
  // With nobody up here to pick on, he only grumbles about.
  if (m.now < g.swoopAt || near.length === 0) return;
  // Never the same thing three times in a row.
  const spits = g.streak >= 2 ? false : g.streak <= -2 ? true : m.random() < 0.55;
  g.streak = spits ? Math.max(1, g.streak + 1) : Math.min(-1, g.streak - 1);
  g.mode = spits ? 'spit' : 'slam';
  g.until = m.now + (spits ? SPIT_WARNING[m.difficulty] : SLAM_WARNING);
}

/** Back to drifting about, until he thinks of something else nasty to do. */
function carryOn(m: Match, g: Ghost): void {
  g.mode = 'float';
  g.swoopAt = m.now + between(m, BOSS_EVERY) * (g.tired > 0.5 ? BOSS_CROSS : 1) * (m.players.length === 1 ? BOSS_ALONE : 1);
}

function drift(m: Match, g: Ghost, share: number): void {
  const dx = g.goal.x - g.x;
  const dz = g.goal.z - g.z;
  const far = Math.hypot(dx, dz);
  if (far < 0.3 || (g.goal.x === 0 && g.goal.z === 0)) {
    const { x0, x1, z0, z1 } = lairOf(m);
    g.goal = { x: x0 + m.random() * (x1 - x0), z: z0 + m.random() * (z1 - z0) };
    return;
  }
  const step = Math.min(far, BOSS_SPEED * share * DT);
  g.x += (dx / far) * step;
  g.z += (dz / far) * step;
}

/** Three blobs at whoever's closest, and one at everyone else. */
function spit(m: Match, g: Ghost, near: readonly Person[]): void {
  const blob = (angle: number) => m.fling(g, angle);
  near.forEach((p, i) => {
    const angle = Math.atan2(p.x - g.x, p.z - g.z);
    for (const off of i === 0 ? [-SPIT_SPREAD, 0, SPIT_SPREAD] : [0]) blob(angle + off);
  });
}

/** A shadow under everyone on the roof, and a few more round about. */
function slam(m: Match, near: readonly Person[]): void {
  m.slams++;
  for (const p of near) m.dropOn(p);
  for (let i = 0; i < DROP_EXTRAS && near.length > 0; i++) {
    const p = near[Math.floor(m.random() * near.length)]!;
    const angle = m.random() * Math.PI * 2;
    const far = 2.6 + m.random() * 3;
    m.dropOn({ x: p.x + Math.sin(angle) * far, z: p.z + Math.cos(angle) * far });
  }
}

/** Sat down in a daze. Beams drag him, and two open traps beside him are the end of him. */
function daze(m: Match, g: Ghost, held: Person[]): void {
  if (held.length > 0) {
    const ready = m.traps.every((t) => t.state === 'open' && t.carrier === null && t.ghosts.length === 0 && Math.hypot(t.x - g.x, t.z - g.z) <= BOSS_REACH);
    if (ready) return m.catchBoss(g, held);
    const reel = (p: Person) => clamp(Math.hypot(g.x - p.x, g.z - p.z), HOLD_NEAR, HOLD_FAR);
    const mean = (pick: (p: Person) => number) => held.reduce((sum, p) => sum + pick(p), 0) / held.length;
    const dx = mean((p) => p.x + Math.sin(p.aim) * reel(p)) - g.x;
    const dz = mean((p) => p.z + Math.cos(p.aim) * reel(p)) - g.z;
    const far = Math.hypot(dx, dz);
    const speed = (held.length >= 2 ? DRAG_SPEED : TIRED_DRAG_SPEED) * BOSS_HEAVY * STRONGER_PULL[m.upgrades.pull];
    if (far > 0.01) {
      const step = Math.min(far, speed * DT);
      g.x += (dx / far) * step;
      g.z += (dz / far) * step;
    }
    stayHome(m, g);
  }
  if (m.now < g.until) return;
  // He's had his rest.
  g.sleepy = false;
  g.tired = DAZE_KEEPS;
  m.scareBy(DAZE_SCARE);
  m.recoveries++;
  carryOn(m, g);
}
