/**
 * Ghosts: players who are knocked out come back as a see-through cartoon ghost in their own
 * color, and float about until the game ends. They can't be hurt, never count as standing, and
 * can't pick anything up. Every GIFT_COOLDOWN they can drop a gift, a surprise that always opens
 * with whatever its finder needs most (see `giftFor`), and they chase
 * players to slime them: flying into someone splats green slime across their screen for a moment.
 * Slime never hurts. With teams (teams.ts), they only slime the others, and their gifts are worth more to their own.
 * The server works out the touches (see `touches`), so every screen agrees.
 *
 * The server and your own browser both move ghosts with `floatGhost`, so yours answers the
 * controls straight away.
 */
import { groundAt, HALF, isFree, isInside, nearestFree, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { SPRINT_SPEED } from './sprint.ts';

// Change these to tune ghosts. Times are in seconds, distances in units.
/** How long after the puff of smoke you come back as a ghost. Until then you watch whoever knocked you out. */
export const GHOST_DELAY = 1.5;
/**
 * How fast a ghost floats across the ground: a bit faster than sprinting, so it slowly gains on a
 * sprinter and easily catches a walker. It follows SPRINT_SPEED (sprint.ts), staying just above it.
 */
export const GHOST_SPEED = SPRINT_SPEED * 1.1;
/** How fast it floats up or down. */
export const GHOST_RISE = 10;
/** The lowest and highest it floats, over the ground. It starts at the lowest, low enough to fly into someone standing. */
export const GHOST_LOW = 1;
export const GHOST_HIGH = 40;
/** How far past the shore a ghost can float out over the Island's sea. */
export const GHOST_SEA = 20;
/** A ghost can drop a gift this often. */
export const GIFT_COOLDOWN = 20;
/** How much health a ghost's gift gives someone hurt (a normal health pack gives 40). */
export const GIFT_HEAL = 20;
/** How much shield it gives someone at full health. */
export const GIFT_SHIELD = 20;
/** How much armor it gives someone at full health and shield. */
export const GIFT_ARMOR = 20;
/** Someone full on everything gets a sugar rush instead: a full sprint bar, and free sprinting for this long. */
export const GIFT_RUSH = 5;
/** How wide a spot a gift needs to land on: clear of walls, buildings and tree trunks, so anyone can walk to it. */
export const GIFT_ROOM = 0.6;
/** After sliming someone, a ghost waits this long before it can slime anyone again. */
export const SLIME_COOLDOWN = 5;
/** How long the slime covers your screen and blurs your view, before it drips off. */
export const SLIME_SPLAT = 1.5;
/** Nobody can be slimed again, by any ghost, for this long after being slimed. Ghosts pass through them meanwhile. */
export const SLIME_AGAIN = 8;
/** How long a slimed player's body drips green, for others to see. */
export const SLIME_DRIP = 2;
/** A ghost's body, for touching: this wide round its middle, and this tall from where it floats. */
export const GHOST_RADIUS = 0.6;
export const GHOST_TALL = 1.6;
/** How high a ghost's eyes are over where it floats. */
export const GHOST_EYE = 1.2;

/** What's inside a gift: 0 health, 1 shield, 2 armor, 3 a sugar rush. */
export type GiftKind = 0 | 1 | 2 | 3;

/**
 * What a gift holds for whoever opens it, from what they need, in this order: health if they're
 * hurt, else shield if it's not full, else armor if it's not full, else a sugar rush.
 */
export function giftFor(p: { hp: number; shield: number; armor: number }, maxHp: number, maxShield: number, maxArmor: number): GiftKind {
  if (p.hp < maxHp) return 0;
  if (p.shield < maxShield) return 1;
  if (p.armor < maxArmor) return 2;
  return 3;
}

/** What the toast says to whoever opens a gift, from what was inside and the name of the ghost who dropped it. A teammate's is worth `much` more (TEAM_GIFT in teams.ts). */
export function giftToast(inside: number, from: string, much = 1): string {
  const what = inside === 0 ? `+${GIFT_HEAL * much} health` : inside === 1 ? `+${GIFT_SHIELD * much} shield` : inside === 2 ? `+${GIFT_ARMOR * much} armor`
    : `Sugar rush! Free sprinting for ${GIFT_RUSH * much} s`;
  return `🎁 ${what}, from ${from}'s ghost!`;
}

/**
 * Where a gift dropped by a ghost over (x, z) lands, across the ground: right below, unless that's
 * inside a building, wall or tree trunk, or out over the Island's sea, when it's the nearest open
 * spot on dry land. It falls through roofs and tree tops to the ground (see match.ts).
 */
export function giftSpot(arena: Arena, x: number, z: number): { x: number; z: number } {
  if (isInside(arena, x, z, 2) && isFree(arena, x, z, GIFT_ROOM + 0.3)) return { x, z };
  return nearestFree(arena, x, z, GIFT_ROOM);
}

export interface Floating {
  x: number;
  y: number;
  z: number;
}

/**
 * Floats a ghost for `dt` seconds. `move` is [x, z] across the ground, never longer than 1, and
 * `rise` is -1 (down) to 1 (up). It goes straight through walls and buildings, keeps between
 * GHOST_LOW and GHOST_HIGH over the ground, and stays over the map.
 */
export function floatGhost(arena: Arena, g: Floating, move: readonly [number, number], rise: number, dt: number): void {
  const over = g.y - groundAt(arena, g.x, g.z);
  let x = g.x + move[0] * GHOST_SPEED * dt;
  let z = g.z + move[1] * GHOST_SPEED * dt;
  if (arena.round) {
    const far = Math.hypot(x, z);
    const edge = SHORE + GHOST_SEA;
    if (far > edge) {
      x *= edge / far;
      z *= edge / far;
    }
  } else {
    x = Math.max(-HALF, Math.min(HALF, x));
    z = Math.max(-HALF, Math.min(HALF, z));
  }
  const high = Math.max(GHOST_LOW, Math.min(GHOST_HIGH, over + Math.max(-1, Math.min(1, rise)) * GHOST_RISE * dt));
  g.x = x;
  g.z = z;
  g.y = groundAt(arena, x, z) + high;
}

/** Where a ghost first floats: where they went out, at least GHOST_LOW over the ground. */
export function ghostStart(arena: Arena, at: Floating): Floating {
  const over = at.y - groundAt(arena, at.x, at.z);
  const high = Math.max(GHOST_LOW, Math.min(GHOST_HIGH, over));
  return { x: at.x, y: groundAt(arena, at.x, at.z) + high, z: at.z };
}

/**
 * Whether a ghost floating at `g` touches a player standing at `p` (`radius` round, `height`
 * tall): the ghost's body overlaps theirs, across the ground and up and down. Both heights are
 * measured over the ground under each one, so a ghost uphill or downhill of someone on a slope
 * (whose ground is higher or lower than theirs) reaches them as easily as on flat ground.
 */
export function touches(arena: Arena, g: Floating, p: Floating, radius: number, height: number): boolean {
  if (Math.hypot(g.x - p.x, g.z - p.z) > GHOST_RADIUS + radius) return false;
  const ghostOver = g.y - groundAt(arena, g.x, g.z);
  const playerOver = p.y - groundAt(arena, p.x, p.z);
  return ghostOver < playerOver + height && ghostOver + GHOST_TALL > playerOver;
}

/**
 * Whether a press of Swap, Jump or Fire may switch who you're watching. Ghosts never watch, and in a
 * game with others, someone just knocked out in play (a ghost is on its way, GHOST_DELAY) stays on
 * whoever got them. Anyone else who's out (a solo player, or once the round is over) can watch.
 */
export function mayWatch(isGhost: boolean, solo: boolean, phase: string): boolean {
  return !isGhost && (solo || phase !== 'play');
}

/** How far through its recharge a ghost's slime is, 0 (just used) to 1 (ready), from the seconds left. */
export function slimeCharge(left: number): number {
  return Math.max(0, Math.min(1, 1 - left / SLIME_COOLDOWN));
}
