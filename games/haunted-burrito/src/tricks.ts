import { ceilingAt, ceilingIn, downIn, floorIn, hasCeiling } from './burrito.ts';
import type { Match, Person } from './match.ts';
import { onGround } from './physics.ts';
import type { Side, Trick } from './shared.ts';
import { clamp } from './shared.ts';
import {
  BURN_COST, BURN_JUMP, BURN_LOOSE, BURN_REACH, DECOYS, FLOAT_JUMP, JUICE_BACK, JUICE_HIGH, JUICE_REACH, JUICE_SPEED, RADIUS, REEL_END, REEL_SPEED,
  SLIME_SECONDS, SLIME_SIZE, STRETCH_REACH, TRICK_SECONDS, TUG,
} from './tuning.ts';

/** What each trick does, for the server. How rolling, floating and slime feel underfoot is in physics.ts, which the browser uses too. */

export function startTrick(match: Match, p: Person, kind: Trick): void {
  p.doing = kind;
  p.doingUntil = match.now + TRICK_SECONDS[kind];
  STARTS[kind](match, p);
}

const others = (match: Match, p: Person) => match.players.filter((o) => o !== p && o.mode === 'in');

/** Someone who's holding on doesn't budge, but it tires them. */
function tug(p: Person): void {
  p.grip = Math.max(0, p.grip - TUG);
}

const STARTS: Record<Trick, (match: Match, p: Person) => void> = {
  bean: (match, p) => match.letGo(p),
  cheese(match, p) {
    // Holding on, it reaches for someone and pulls them over. If not, it swings itself along the ceiling.
    if (p.stuck) {
      const who = others(match, p)
        .filter((o) => match.now >= o.shakenUntil && (o.x - p.x) * p.face > 0 && Math.hypot(o.x - p.x, o.y - p.y) <= STRETCH_REACH)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
      if (who?.stuck) tug(who);
      if (who) {
        p.reel = { who, x: who.x, y: who.y };
        return;
      }
    }
    match.letGo(p);
    const { left, right } = match.tube;
    const x = clamp(p.x + p.face * STRETCH_REACH, left + RADIUS, right - RADIUS);
    // Along whatever's on top right now: the ceiling, a taco's rim, or the floor while it's upside down.
    const roof = hasCeiling(match.tube) ? ceilingIn(match.tube, x) : ceilingAt(x, match.tube.meal);
    p.reel = { who: null, x, y: downIn(match.tube) === 1 ? roof + RADIUS : floorIn(match.tube, x) - RADIUS };
  },
  avocado(match, p) {
    slime(match, p);
  },
  jalapeno(match, p) {
    for (const o of others(match, p)) {
      if (Math.hypot(o.x - p.x, o.y - p.y) > BURN_REACH) continue;
      if (o.stuck || o.holds) match.slip(o, BURN_LOOSE);
      else o.looseUntil = Math.max(o.looseUntil, match.now + BURN_LOOSE);
      match.fling(o, (o.x > p.x ? 1 : -1) * BURN_JUMP[0], -BURN_JUMP[1]);
    }
    match.decoys = match.decoys.filter((d) => d.owner === p || Math.hypot(d.x - p.x, d.y - p.y) > BURN_REACH);
    p.grip = Math.max(0, p.grip - BURN_COST);
  },
  tomato(match, p) {
    const hit = (o: { x: number; y: number }) => (o.x - p.x) * p.face > 0 && Math.abs(o.x - p.x) <= JUICE_REACH && Math.abs(o.y - p.y) <= JUICE_HIGH;
    for (const o of others(match, p).filter(hit)) {
      if (o.stuck) tug(o);
      else match.fling(o, p.face * JUICE_SPEED[0], -JUICE_SPEED[1]);
    }
    for (const f of [...match.filling, ...match.decoys].filter(hit)) f.vx += p.face * JUICE_SPEED[0];
    if (!p.stuck) match.fling(p, -p.face * JUICE_BACK, 0);
  },
  rice(match, p) {
    match.freeFrom(p);
    p.shakenUntil = Math.max(p.shakenUntil, p.doingUntil);
    for (let i = 0; i < DECOYS; i++) {
      const face: Side = i % 2 === 0 ? 1 : -1;
      match.decoys.push({
        n: match.made++, owner: p, x: p.x + face * 0.4, y: p.y, vx: face * (9 + i * 5), vy: -i * 8 * downIn(match.tube), size: RADIUS, give: 1, air: p.air, face,
        turnsAt: match.now + 0.4 + match.random() * 0.4, until: p.doingUntil,
      });
    }
  },
  lettuce(match, p) {
    match.letGo(p);
    p.vy = -FLOAT_JUMP * downIn(match.tube);
    p.air = 1;
    p.flung += 1;
  },
};

/** Once a tick: ends the tricks that are over, and leaves the avocados' slime. */
export function carryOn(match: Match): void {
  for (const p of match.players) {
    // A lettuce is done as soon as it's down.
    const landed = p.doing === 'lettuce' && onGround(p);
    if (p.doing && (match.now >= p.doingUntil || landed)) {
      p.doing = null;
      p.reel = null;
    }
    if (p.doing === 'avocado' && Math.abs(p.x - p.slimeAt) >= SLIME_SIZE) slime(match, p);
  }
  match.slime = match.slime.filter((s) => match.now < s.until);
  match.decoys = match.decoys.filter((d) => match.now < d.until);
}

function slime(match: Match, p: Person): void {
  p.slimeAt = p.x;
  match.slime.push({ n: match.made++, owner: p.id, x: p.x, until: match.now + SLIME_SECONDS });
}

/** Pulls along a cheese, or whoever it's got hold of. Returns whether it's the cheese that's moving. */
export function reelIn(match: Match, p: Person, dt: number): boolean {
  if (!p.reel) return false;
  const { who } = p.reel;
  const [moves, to] = who ? [who, p] : [p, p.reel];
  if (who && (!p.stuck || who.mode !== 'in')) {
    p.reel = null;
    return false;
  }
  const [dx, dy] = [to.x - moves.x, to.y - moves.y];
  const far = Math.hypot(dx, dy) || 1;
  const near = who ? RADIUS * 2 + 0.3 : 0.8;
  if (far <= near) {
    p.reel = null;
    p.doing = null;
    // Now it's got them for as long as it likes.
    if (who) p.holds = who;
    moves.vx = Math.sign(dx) * Math.min(Math.abs(moves.vx), REEL_END);
    moves.vy = 0;
    return false;
  }
  if (moves.stuck) return false;
  moves.vx = (dx / far) * REEL_SPEED;
  moves.vy = (dy / far) * REEL_SPEED;
  if (who) return false;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  return true;
}
