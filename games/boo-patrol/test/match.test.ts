import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { hideIn, isLoose } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';
import { first } from '../src/floors.ts';
import { trapHomes, vanDistance } from '../src/hotel.ts';
import { manifest } from '../src/manifest.ts';
import { Match } from '../src/match.ts';
import type { Trap } from '../src/match.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import {
  BANK_RELIEF, BOSS_FRIGHT, BOSS_GRIT, BOT_CALM, BREAKOUT_SECONDS, CATCH_REACH, COOL_SECONDS, CROSS_SECONDS, DROP_SECONDS, FLUSH_SECONDS, FRIGHT_RATE, GHOSTS, JUST_OPENED,
  LOSSES, LOST_SECONDS, OVER_SECONDS, RAID_SECONDS, REST_SECONDS, ROUNDS, SLIME_SECONDS, SMASH_CHANCE, SPECIALS, SPIT_WARNING, SWOOP_AFTER, SWOOP_WARNING, THROW_WARNING,
  TIRE_SECONDS, TUG_REACH, WRIGGLE,
} from '../src/tuning.ts';
import type { Difficulty } from '../src/tuning.ts';
import { whatUse } from '../src/use.ts';
import { PEOPLE, playGame, run, seeded } from './helpers.ts';

const { hides } = first;
const SOUTH = Math.PI;
const EAST = Math.PI / 2;

/** A match in play. Every ghost stays hidden for good unless a test brings it out, so nothing surprises it. */
function playing(...ids: string[]) {
  const match = new Match(ids, 'normal', seeded(7));
  while (match.phase === 'ready') match.tick();
  for (const g of match.ghosts) g.until = Infinity;
  return match;
}
/** Puts a ghost out in the open, drifting nowhere. */
function out(match: Match, id: number, x: number, z: number): Ghost {
  const g = match.ghosts[id]!;
  Object.assign(g, { mode: 'float', x, z, goal: { x, z }, until: Infinity, swoopAt: Infinity, slipperyUntil: 0, tired: 0, sleepy: false });
  return g;
}
function put(match: Match, id: string, x: number, z: number, aim = 0) {
  Object.assign(match.find(id)!, { x, z, yaw: aim, aim });
}
/** Holds the controls for a while, as a browser would by sending them now and then. */
function hold(match: Match, seconds: number, ...who: { id: string; aim?: number; beam?: boolean; move?: [number, number] }[]) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const { id, aim, beam = true, move = [0, 0] as [number, number] } of who) match.steer(id, move[0], move[1], aim ?? match.find(id)!.aim, beam, 0);
    match.tick();
  }
}
const pointAt = (match: Match, id: string, to: { x: number; z: number }) => {
  const p = match.find(id)!;
  return Math.atan2(to.x - p.x, to.z - p.z);
};
/** Keeps everyone's beam cool, for tests about something else that take longer than a beam lasts. */
const keepCool = (match: Match) => { for (const p of match.players) p.heat = 0; };
/** A ghost that never wriggles free by itself. */
const calm = (g: Ghost) => { g.wriggleAt = Infinity; };
function placeTrap(match: Match, id: number, x: number, z: number, state: 'closed' | 'open' = 'open'): Trap {
  Object.assign(match.traps[id]!, { x, z, state, home: false, carrier: null, slide: [0, 0], left: 0 });
  return match.traps[id]!;
}
/** Puts a ghost straight into a trap. */
function fill(match: Match, trapId: number, ghostId: number, x: number, z: number): Trap {
  const trap = placeTrap(match, trapId, x, z);
  const g = match.ghosts[ghostId]!;
  g.mode = 'trapped';
  trap.state = 'full';
  trap.ghosts = [g];
  return trap;
}

/** Puts a shut trap in someone's hands. */
function carry(match: Match, id: string): Trap {
  return Object.assign(match.traps[0]!, { carrier: id, home: false });
}
/** Waits for a trap to stop sliding, and returns how long that took. */
function slideOut(match: Match, trap: Trap): number {
  const from = match.now;
  while (trap.slide[0] || trap.slide[1]) match.tick();
  return match.now - from;
}
/** What someone's Use button says, from what their browser is sent. */
function useOf(match: Match, id: string) {
  const { players, traps } = match.view(id);
  const people = players.map((p) => ({ ...p, slimed: p.slimed > 0, possessed: p.possessed > 0 }));
  return whatUse({ ...people.find((p) => p.id === id)!, locked: false }, people, traps);
}

// --- Beams ---

test('a beam locks on to a ghost you point at roughly, and not behind you or through a wall', () => {
  const m = playing('a');
  put(m, 'a', 0, -12);
  const g = out(m, 0, 1, -6);
  hold(m, 0.1, { id: 'a', aim: 0 });
  assert.equal(m.find('a')!.lock, g, 'about 10 degrees off still locks on');
  assert.equal(m.view('a').players[0]!.beam?.ghost, 0);

  const behind = playing('a');
  put(behind, 'a', 0, -12);
  out(behind, 0, 1, -6);
  hold(behind, 0.3, { id: 'a', aim: SOUTH });
  assert.equal(behind.find('a')!.lock, null);
  assert.ok(behind.view('a').players[0]!.beam, 'the beam is on, but not on a ghost');

  const wall = playing('a');
  put(wall, 'a', -6, -12);
  out(wall, 0, -10, -13);
  hold(wall, 0.3, { id: 'a', aim: -EAST });
  assert.equal(wall.find('a')!.lock, null);
});

test('one beam slows a ghost but cannot drag it, and it pulls away', () => {
  const m = playing('a');
  put(m, 'a', 0, -13);
  const g = out(m, 0, 0, -9);
  hold(m, 0.05, { id: 'a', aim: 0 });
  calm(g);
  hold(m, 1, { id: 'a', aim: 0 });
  assert.equal(m.find('a')!.lock, g);
  const far = Math.hypot(g.x, g.z + 13);
  assert.ok(far > 4.1, `it should pull away, but is ${far} m off`);
  assert.ok(far < 6, 'slowly');
});

test('a fresh ghost wriggles free of one beam, runs, and is slippery for a moment', () => {
  const m = playing('a');
  put(m, 'a', 0, -13);
  const g = out(m, 0, 0, -9);
  hold(m, 0.05, { id: 'a', aim: 0 });
  assert.ok(g.wriggleAt >= m.now + WRIGGLE[0] - 0.1 && g.wriggleAt <= m.now + WRIGGLE[1]);
  g.wriggleAt = m.now + 1;
  hold(m, 0.9, { id: 'a' });
  assert.equal(m.find('a')!.lock, g);
  hold(m, 0.15, { id: 'a' });
  assert.equal(m.find('a')!.lock, null);
  assert.equal(m.wriggles, 1);
  assert.equal(g.mode, 'flee');
  assert.ok(g.tired > 0, 'it stays a bit tired');
});

test('two beams drag a fresh ghost to where they point', () => {
  const m = playing('a', 'b');
  put(m, 'a', -1, -14);
  put(m, 'b', 1, -14);
  const g = out(m, 0, 0, -6);
  hold(m, 0.05, { id: 'a', aim: 0 }, { id: 'b', aim: 0 });
  assert.equal(m.holding(g).length, 2);
  hold(m, 1.5, { id: 'a', aim: 0 }, { id: 'b', aim: 0 });
  assert.ok(g.z < -9, `reeled in, but at ${g.z}`);
});

test('a ghost held long enough by one beam gets tired, stops wriggling, and one person drags it slowly', () => {
  const m = playing('a');
  put(m, 'a', 0, -14);
  const g = out(m, 0, 0, -8);
  hold(m, 0.05, { id: 'a', aim: 0 });
  calm(g);
  hold(m, TIRE_SECONDS / 2, { id: 'a' });
  keepCool(m);
  const half = m.view('a').ghosts[0]!;
  assert.ok(half.tired > 0.4 && half.tired < 0.6 && !half.sleepy, 'half tired, and shown');
  hold(m, TIRE_SECONDS / 2, { id: 'a' });
  assert.equal(g.sleepy, true);
  g.wriggleAt = m.now;
  const before = Math.hypot(g.x, g.z + 14);
  hold(m, 1, { id: 'a' });
  const after = Math.hypot(g.x, g.z + 14);
  assert.equal(m.find('a')!.lock, g, 'too tired to wriggle');
  assert.ok(after < before - 1, `dragged from ${before} to ${after}`);
  // Slower than two people would.
  assert.ok(before - after < 2.5);
  // Let go, and it gets its strength back.
  hold(m, REST_SECONDS + 0.5, { id: 'a', beam: false });
  assert.equal(g.sleepy, false);
});

test('a dragged ghost cannot be pulled through a wall, and a beam through a wall slips off', () => {
  const m = playing('a', 'b');
  put(m, 'a', -5, -12);
  put(m, 'b', -5, -14);
  const g = out(m, 0, -7, -13);
  hold(m, 0.05, { id: 'a', aim: -EAST }, { id: 'b', aim: -EAST });
  hold(m, 2, { id: 'a', aim: -EAST }, { id: 'b', aim: -EAST });
  assert.ok(g.x > -8, 'still in the lobby');
  Object.assign(g, { x: -10 });
  hold(m, 1, { id: 'a' }, { id: 'b' });
  assert.equal(m.holding(g).length, 0);
});

test('letting go of the button lets the ghost go', () => {
  const m = playing('a');
  put(m, 'a', 0, -13);
  const g = out(m, 0, 0, -9);
  hold(m, 0.5, { id: 'a', aim: 0 });
  hold(m, 0.05, { id: 'a', beam: false });
  assert.equal(m.find('a')!.lock, null);
  assert.equal(g.mode, 'flee');
});

test('shining at the furniture flushes out the ghost inside, and not one in other furniture', () => {
  const m = playing('a');
  const sofa = hides.findIndex((s) => s.kind === 'sofa');
  const g = m.ghosts[0]!;
  for (const o of m.ghosts) if (o.hide === sofa) hideIn(m, o, hides.length - 1);
  hideIn(m, g, sofa);
  g.until = Infinity;
  put(m, 'a', -15, -13);
  hold(m, FLUSH_SECONDS / 2, { id: 'a', aim: 0 });
  assert.deepEqual(m.view('a').shaking, [sofa]);
  assert.equal(m.view('a').ghosts.length, 0, 'still hidden');
  hold(m, FLUSH_SECONDS / 2 + 0.1, { id: 'a', aim: 0 });
  assert.equal(m.flushes, 1);
  assert.notEqual(g.mode, 'hidden');
  assert.equal(m.find('a')!.lock, g, 'and the same beam locks on');
  assert.equal(m.ghosts.filter((o) => o.mode === 'hidden').length, m.ghosts.length - 1);
});

// --- Crossed beams ---

/** Two people on different ghosts, with their beams making an X. */
function crossed() {
  const m = playing('a', 'b');
  put(m, 'a', -3, -14);
  put(m, 'b', 3, -14);
  const [g, h] = [out(m, 0, 3, -8), out(m, 1, -3, -8)];
  hold(m, 0.05, { id: 'a', aim: pointAt(m, 'a', g) }, { id: 'b', aim: pointAt(m, 'b', h) });
  calm(g);
  calm(h);
  return { m, g, h };
}

test('crossed beams spark for about a second, then blast both people back', () => {
  const { m, g, h } = crossed();
  hold(m, CROSS_SECONDS * 0.7, { id: 'a' }, { id: 'b' });
  const warning = m.view('a').sparks;
  assert.equal(warning.length, 1);
  assert.ok(warning[0]!.heat > 0.5 && warning[0]!.heat < 1);
  assert.equal(m.blast.n, 0);
  hold(m, CROSS_SECONDS * 0.4, { id: 'a' }, { id: 'b' });
  assert.equal(m.blast.n, 1);
  assert.equal(m.holding(g).length + m.holding(h).length, 0, 'their ghosts are free');
  const [a, b] = [m.find('a')!, m.find('b')!];
  const apart = b.x - a.x;
  hold(m, 0.5, { id: 'a' }, { id: 'b' });
  assert.ok(m.find('b')!.x - m.find('a')!.x > apart + 1, 'knocked away from each other');
  assert.equal(m.beamOf(a), null);
  assert.equal(m.beamOf(b), null);
  assert.equal(m.view('a').players[0]!.hot, true, 'the blast overheated them');
  hold(m, COOL_SECONDS, { id: 'a' }, { id: 'b', beam: false });
  assert.ok(m.beamOf(a), 'and the beam works again');
});

test('uncrossing in time calms the sparks', () => {
  const { m } = crossed();
  hold(m, CROSS_SECONDS * 0.7, { id: 'a' }, { id: 'b' });
  hold(m, 0.6, { id: 'a' }, { id: 'b', beam: false });
  assert.equal(m.blast.n, 0);
  assert.equal(m.view('a').sparks.length, 0);
});

test('beams on the same ghost, or shining at the same furniture, never count as crossed', () => {
  const m = playing('a', 'b', 'c', 'd');
  const g = out(m, 0, 0, -9);
  const at: [string, number, number][] = [['a', -3, -13], ['b', 3, -13], ['c', -3, -6], ['d', 2, -5]];
  for (const [id, x, z] of at) put(m, id, x, z);
  for (let i = 0; i < 80; i++) hold(m, 0.05, ...at.map(([id]) => ({ id, aim: pointAt(m, id, g) })));
  assert.equal(m.phase, 'play');
  assert.equal(m.holding(g).length, 4);
  assert.equal(m.blast.n, 0);

  const sofa = playing('a', 'b');
  put(sofa, 'a', -18, -5);
  put(sofa, 'b', -12, -5);
  const mid = { x: -15, z: -8.5 };
  hold(sofa, 3, { id: 'a', aim: pointAt(sofa, 'a', mid) }, { id: 'b', aim: pointAt(sofa, 'b', mid) });
  assert.equal(sofa.blast.n, 0);
});

// --- Traps ---

test('two presses set a trap: Use picks it up and slides it, it opens once it stops, and a held ghost over it is caught', () => {
  const m = playing('a');
  const p = m.find('a')!;
  put(m, 'a', trapHomes[0]!.x + 1, trapHomes[0]!.z);
  m.use('a', 0);
  const trap = m.carriedBy(p)!;
  assert.equal(trap.id, 0);
  assert.equal(trap.home, false);
  put(m, 'a', 0, -14);
  run(m, 0.05);
  m.use('a', 0);
  assert.equal(trap.carrier, null);
  slideOut(m, trap);
  assert.ok(trap.z > -12 && trap.z < -9, `slid along the floor to ${trap.z}`);
  assert.equal(trap.state, 'open');
  assert.equal(m.opens, 1, 'with the sound it makes');
  run(m, 2);
  assert.equal(m.opens, 1);

  put(m, 'a', 0, trap.z - 1.5);
  // A loose ghost floats right over.
  const g = out(m, 0, trap.x, trap.z);
  run(m, 0.5);
  assert.equal(trap.state, 'open');
  hold(m, 0.1, { id: 'a', aim: 0 });
  assert.equal(trap.state, 'full');
  assert.equal(g.mode, 'trapped');
  assert.equal(m.catches, 1);
  assert.equal(p.lock, null);
  assert.equal(m.view('a').ghosts.length, 0);
});

test('a trap opens as soon as a wall or furniture stops it', () => {
  const m = playing('a');
  put(m, 'a', -6.6, -13);
  const trap = carry(m, 'a');
  m.use('a', -EAST);
  const seconds = slideOut(m, trap);
  assert.ok(trap.x > -8 && trap.x < -7);
  assert.equal(trap.state, 'open');
  assert.ok(seconds < 0.4, `right away, not after ${seconds} s`);

  const sofa = hides.find((h) => h.kind === 'sofa')!;
  const south = playing('a');
  put(south, 'a', (sofa.x0 + sofa.x1) / 2, sofa.z0 - 1.5);
  const other = carry(south, 'a');
  south.use('a', 0);
  assert.ok(slideOut(south, other) < 0.5);
  assert.ok(other.z < sofa.z0);
  assert.equal(other.state, 'open');
});

test('a full trap stays shut when it is slid', () => {
  const m = playing('a');
  const trap = fill(m, 0, 0, 0, -14);
  put(m, 'a', 0, -15);
  m.use('a', 0);
  assert.equal(trap.carrier, 'a');
  assert.deepEqual(useOf(m, 'a'), { does: 'slide', opens: false });
  m.use('a', 0);
  slideOut(m, trap);
  run(m, 1);
  assert.equal(trap.state, 'full');
  assert.equal(m.opens, 0);
});

test('a trap dropped by someone leaving stays shut, and Use opens it', () => {
  const m = playing('a', 'b');
  put(m, 'a', 3, -10);
  const trap = carry(m, 'a');
  run(m, 0.05);
  m.leave('a');
  run(m, 2);
  assert.equal(trap.carrier, null);
  assert.equal(trap.state, 'closed');
  assert.equal(m.opens, 0);
  put(m, 'b', 3, -11.5);
  assert.deepEqual(useOf(m, 'b'), { does: 'open', trap: 0 });
  m.use('b', 0);
  assert.equal(trap.state, 'open');
  m.use('b', 0);
  assert.equal(trap.state, 'open', 'and one press too many leaves it open');
  assert.equal(trap.carrier, null);
});

test('for a second after a trap opens, and while it slides, Use will not pick it up or shut it', () => {
  const m = playing('a');
  put(m, 'a', 0, -14);
  const trap = carry(m, 'a');
  assert.deepEqual(useOf(m, 'a'), { does: 'slide', opens: true });
  m.use('a', 0);
  while (trap.slide[1] !== 0) {
    put(m, 'a', trap.x, trap.z - 1);
    assert.equal(useOf(m, 'a'), null, 'and the button says so');
    m.use('a', 0);
    m.tick();
    assert.equal(trap.carrier, null);
  }
  assert.equal(trap.state, 'open');
  put(m, 'a', trap.x, trap.z - 1);
  const opened = m.now;
  while (m.now - opened < JUST_OPENED - 0.06) {
    m.use('a', 0);
    assert.equal(trap.state, 'open');
    assert.equal(trap.carrier, null);
    m.tick();
  }
  run(m, 0.1);
  assert.deepEqual(useOf(m, 'a'), { does: 'pickUp', trap: 0 });
  m.use('a', 0);
  assert.equal(trap.carrier, 'a');
  assert.equal(trap.state, 'closed');
});

test('a closed trap catches nothing, and a full one holds only one ghost', () => {
  const m = playing('a');
  put(m, 'a', 0, -14);
  placeTrap(m, 0, 0, -11, 'closed');
  const g = out(m, 0, 0, -11);
  hold(m, 0.1, { id: 'a', aim: 0 });
  assert.equal(m.find('a')!.lock, g);
  assert.equal(m.catches, 0);
  fill(m, 0, 1, 0, -11);
  hold(m, 0.2, { id: 'a', aim: 0 });
  assert.equal(m.catches, 0);
  assert.equal(m.find('a')!.lock, g);
});

/** Someone holding a worn-out ghost still, 4 m in front of them, with a trap `off` to the side of it. */
function besideTrap(off: number, state: 'closed' | 'open' = 'open') {
  const m = playing('a');
  put(m, 'a', 0, -14);
  const trap = placeTrap(m, 0, off, -10, state);
  const g = out(m, 0, 0, -10);
  Object.assign(g, { tired: 1, sleepy: true });
  return { m, g, trap };
}

test('an open trap tugs a held ghost in from close by, but only catches it inside the ring', () => {
  const { m, g, trap } = besideTrap(TUG_REACH - 0.1);
  hold(m, 0.5, { id: 'a', aim: 0 });
  assert.ok(g.x > 0.3 && g.x < 0.7, `gently: ${g.x} m so far`);
  let last = 0;
  while (g.mode !== 'trapped' && m.catches === 0 && m.now < 60) {
    last = Math.hypot(g.x - trap.x, g.z - trap.z);
    assert.ok(last > CATCH_REACH);
    hold(m, 0.05, { id: 'a', aim: 0 });
  }
  assert.equal(trap.state, 'full');
  assert.ok(last < CATCH_REACH + 0.1);

  const far = besideTrap(TUG_REACH + 0.2);
  hold(far.m, 3, { id: 'a', aim: 0 });
  assert.ok(Math.abs(far.g.x) < 0.05, 'not from further off');
});

test('pointing well away from an open trap still drags a ghost away from it', () => {
  const { m, g, trap } = besideTrap(1.5);
  hold(m, 0.05, { id: 'a', aim: 0 });
  hold(m, 4, { id: 'a', aim: -0.9 });
  assert.equal(m.find('a')!.lock, g);
  assert.equal(m.catches, 0);
  assert.ok(Math.hypot(g.x - trap.x, g.z - trap.z) > TUG_REACH + 1);
});

test('a trap only tugs at a ghost that is held, and only while it is open with room inside', () => {
  // Loose, it wanders just the same whether the trap's open or not.
  const [loose, same] = [besideTrap(2), besideTrap(2, 'closed')];
  run(loose.m, 2);
  run(same.m, 2);
  assert.equal(loose.m.catches, 0);
  assert.deepEqual([loose.g.x, loose.g.z], [same.g.x, same.g.z]);
  const shut = besideTrap(2, 'closed');
  hold(shut.m, 1, { id: 'a', aim: 0 });
  assert.ok(Math.abs(shut.g.x) < 0.05);
  const full = besideTrap(2);
  fill(full.m, 0, 1, 2, -10);
  hold(full.m, 1, { id: 'a', aim: 0 });
  assert.equal(full.m.find('a')!.lock, full.g);
  assert.ok(Math.abs(full.g.x) < 0.05);
});

test('a trap does not tug through a wall', () => {
  const m = playing('a');
  put(m, 'a', -6.8, -10.5, SOUTH);
  const g = out(m, 0, -6.8, -14);
  Object.assign(g, { tired: 1, sleepy: true });
  placeTrap(m, 0, -9, -14);
  assert.ok(m.floor.wallBetween(g.x, g.z, -9, -14));
  hold(m, 1, { id: 'a' });
  assert.equal(m.find('a')!.lock, g);
  assert.ok(Math.abs(g.x + 6.8) < 0.05, `${g.x}`);
});

test('a full trap is banked at the van: the fright meter drops and the empty trap goes back', () => {
  const m = playing('a');
  const trap = fill(m, 0, 0, 0, -14);
  put(m, 'a', 0, -15);
  m.use('a', 0);
  assert.equal(trap.carrier, 'a');
  m.fright = 50;
  put(m, 'a', -2, -21);
  assert.ok(vanDistance(m.find('a')!) < 1);
  m.use('a', 0);
  assert.equal(m.view('a').banked, 1);
  assert.ok(m.fright < 50);
  assert.equal(trap.state, 'closed');
  assert.equal(trap.home, true);
  assert.deepEqual([trap.x, trap.z], [trapHomes[0]!.x, trapHomes[0]!.z]);
});

test('there is no beam while carrying, and picking a trap up lets go of the beam', () => {
  const m = playing('a');
  put(m, 'a', 0, -14);
  out(m, 0, 0, -9);
  m.traps[0]!.carrier = 'a';
  hold(m, 0.5, { id: 'a', aim: 0 });
  assert.equal(m.find('a')!.lock, null);
  assert.equal(m.view('a').players[0]!.beam, null);
  // With a ghost in the beam, Use won't pick up a trap by mistake.
  const at = { id: 'a', x: 0, z: 0, slimed: false, possessed: false };
  const open = { id: 0, x: 0, z: 1, state: 'open' as const, ghosts: 0, home: false, carrier: null, settling: false };
  assert.equal(whatUse({ ...at, locked: true }, [], [open]), null);
  assert.deepEqual(whatUse({ ...at, locked: false }, [], [open]), { does: 'pickUp', trap: 0 });
});

test('a trap slid at a wall stays on this side of it', () => {
  const m = playing('a');
  put(m, 'a', -7.1, -13);
  m.traps[0]!.carrier = 'a';
  m.traps[0]!.home = false;
  m.use('a', -EAST);
  run(m, 2);
  assert.ok(m.traps[0]!.x > -8);
});

test('a player who leaves while carrying a trap drops it, and lets go of their ghost', () => {
  const m = playing('a', 'b');
  const trap = fill(m, 0, 0, 3, -10);
  put(m, 'a', 3, -10);
  m.use('a', 0);
  assert.equal(trap.carrier, 'a');
  m.leave('a');
  assert.equal(trap.carrier, null);
  assert.equal(trap.state, 'full');
  assert.ok(Math.hypot(trap.x - 3, trap.z + 10) < 1);
  put(m, 'b', 3, -11.5);
  m.use('b', 0);
  assert.equal(trap.carrier, 'b', 'and a teammate can take it');
  m.traps[0]!.carrier = null;
  const g = out(m, 1, 3, -8);
  hold(m, 0.1, { id: 'b', aim: 0 });
  assert.equal(m.holding(g).length, 1);
  m.leave('b');
  assert.equal(m.holding(g).length, 0);
  run(m, 1);
});

// --- Breakouts ---

test('a full trap left on the floor is opened by another ghost, after a warning', () => {
  const m = playing('a');
  const trap = fill(m, 0, 0, 0, -10);
  const other = out(m, 1, 0, -6);
  for (const g of m.ghosts.slice(2)) g.mode = 'banked';
  run(m, BREAKOUT_SECONDS - 0.5);
  assert.equal(m.view('a').traps[0]!.raid, null);
  assert.equal(trap.state, 'full');
  run(m, 1);
  assert.notEqual(m.view('a').traps[0]!.raid, null, 'a warning');
  assert.equal(other.mode, 'raid');
  assert.equal(trap.state, 'full');
  run(m, 4 + RAID_SECONDS);
  assert.equal(m.breakouts, 1);
  assert.equal(trap.state, 'closed');
  assert.equal(isLoose(m.ghosts[0]!), true, 'the ghost is loose again');
});

test('picking the trap up, or beaming the ghost that came, stops a breakout', () => {
  const m = playing('a');
  fill(m, 0, 0, 0, -10);
  const other = out(m, 1, 0, -6);
  for (const g of m.ghosts.slice(2)) g.mode = 'banked';
  run(m, BREAKOUT_SECONDS + 0.5);
  assert.equal(other.mode, 'raid');
  put(m, 'a', 0, -11);
  m.use('a', 0);
  assert.notEqual(other.mode, 'raid');
  hold(m, 5, { id: 'a', beam: false });
  assert.equal(m.breakouts, 0);

  const beamed = playing('a');
  fill(beamed, 0, 0, 0, -10);
  const raider = out(beamed, 1, 0, -6);
  // The others are tucked up in the van.
  for (const g of beamed.ghosts.slice(2)) g.mode = 'banked';
  put(beamed, 'a', 0, -14);
  run(beamed, BREAKOUT_SECONDS + 0.5);
  assert.equal(raider.mode, 'raid');
  Object.assign(raider, { x: 0, z: -9 });
  hold(beamed, 0.1, { id: 'a', aim: 0 });
  assert.equal(beamed.find('a')!.lock, raider);
  calm(raider);
  hold(beamed, RAID_SECONDS + 1, { id: 'a' });
  assert.equal(beamed.breakouts, 0);
});

test('with no other ghost loose, a full trap is safe on the floor', () => {
  const m = playing('a');
  fill(m, 0, 0, 0, -10);
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  run(m, 40);
  assert.equal(m.breakouts, 0);
  assert.equal(m.fright, 0, 'and with none loose, the meter stops');
});

// --- Slime ---

test('a ghost warns before it swoops, and slimes someone who stands still', () => {
  const m = playing('a');
  put(m, 'a', 0, -12);
  const g = out(m, 0, 0, -6);
  g.swoopAt = m.now;
  run(m, 0.05);
  assert.equal(m.view('a').ghosts[0]!.mood, 'warn');
  run(m, SWOOP_WARNING.normal - 0.15);
  assert.equal(m.view('a').ghosts[0]!.mood, 'warn');
  assert.equal(m.isSlimed(m.find('a')!), false);
  run(m, 1.2);
  assert.equal(m.isSlimed(m.find('a')!), true);
});

test('running sideways dodges a swoop, and beaming the ghost stops it', () => {
  const m = playing('a');
  put(m, 'a', -5, -12);
  out(m, 0, -5, -5.5).swoopAt = m.now;
  run(m, SWOOP_WARNING.normal);
  hold(m, 1.5, { id: 'a', beam: false, move: [1, 0] });
  assert.equal(m.find('a')!.slimes, 0);

  const beamed = playing('a');
  put(beamed, 'a', 0, -12);
  const g = out(beamed, 0, 0, -6);
  g.swoopAt = beamed.now;
  run(beamed, 0.5);
  hold(beamed, 0.05, { id: 'a', aim: 0 });
  calm(g);
  hold(beamed, 2, { id: 'a' });
  assert.equal(beamed.find('a')!.slimes, 0);
});

test('slime stops your beam until it wears off', () => {
  const m = playing('a');
  put(m, 'a', 0, -14);
  out(m, 0, 0, -9);
  m.slime(m.find('a')!);
  hold(m, SLIME_SECONDS - 0.2, { id: 'a', aim: 0 });
  assert.equal(m.view('a').players[0]!.beam, null);
  hold(m, 0.4, { id: 'a', aim: 0 });
  assert.notEqual(m.view('a').players[0]!.beam, null);
});

test('a teammate standing close blows the slime off, but not from across the room, and not your own', () => {
  const m = playing('a', 'b');
  put(m, 'a', 0, -14);
  put(m, 'b', 0, -8);
  const a = m.find('a')!;
  m.slime(a);
  m.use('a', 0);
  m.use('b', 0);
  assert.equal(m.isSlimed(a), true);
  put(m, 'b', 0, -12.2);
  m.use('b', 0);
  assert.equal(m.isSlimed(a), false);
  assert.equal(a.cleans, 1);
  assert.equal(m.canSlime(a), false, 'safe for a moment');
});

// --- The fright meter, winning and losing ---

test('the fright meter rises while ghosts are loose, and a full one loses the round, once', () => {
  const m = playing('a');
  const { length } = m.ghosts;
  const before = m.fright;
  run(m, 10);
  assert.ok(Math.abs(m.fright - before - FRIGHT_RATE.normal[0][0] * 10) < 0.1);
  m.fright = 99.99;
  run(m, 0.1);
  assert.equal(m.phase, 'lost');
  assert.equal(m.losses, 1);
  run(m, LOST_SECONDS + 0.1);
  assert.equal(m.phase, 'ready');
  assert.equal(m.view('a').retry, true);
  assert.equal(m.round, 1, 'the same round again');
  assert.equal(m.fright, 0);
  assert.equal(m.ghosts.length, length);
  assert.ok(m.ghosts.every((g) => g.mode === 'hidden'), 'every ghost is hiding again');
  while (m.phase === 'ready') m.tick();
  m.fright = 99.99;
  run(m, 0.1);
  assert.equal(m.phase, 'over', 'no third try');
  assert.equal(m.losses, LOSSES);
  assert.equal(m.won, false);
  assert.deepEqual(m.winners, []);
  run(m, OVER_SECONDS + 0.1);
  assert.equal(m.finished, true);
});

test('banking the last ghost of a floor clears it, and nobody has won until the last floor', () => {
  const m = playing('a', 'b');
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  fill(m, 0, 0, 0, -14);
  m.traps[0]!.carrier = 'b';
  put(m, 'b', -2, -21);
  run(m, 0.05);
  m.use('b', 0);
  assert.equal(m.phase, 'vote');
  assert.equal(m.won, false);
  assert.ok(m.round < ROUNDS);
  assert.deepEqual(m.winners, []);
});

test('difficulty and the size of the crew set how many ghosts there are', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    let last = 0;
    for (let crew = 1; crew <= 4; crew++) {
      const m = new Match(['a', 'b', 'c', 'd'].slice(0, crew), difficulty, seeded(crew));
      assert.equal(m.ghosts.length, GHOSTS[difficulty][0][crew - 1]);
      assert.ok(m.ghosts.length > last, 'bigger crews get more');
      last = m.ghosts.length;
      assert.equal(new Set(m.ghosts.map((g) => g.hide)).size, m.ghosts.length, 'each in its own hiding place');
    }
  }
  GHOSTS.easy.forEach((crews, round) => crews.forEach((n, i) => assert.ok(n < GHOSTS.normal[round]![i]!)));
  for (const [first, second] of Object.values(GHOSTS)) assert.ok(second.every((n, i) => n > first[i]!), 'the second round has more');
});

/** Every number in a list of lists, in order. */
const flat = (list: unknown[]) => list.flat(Infinity) as number[];

test('each difficulty is tougher than the one before, on every floor and for every crew', () => {
  const crews = [0, 1, 2, 3];
  for (const [mild, tough] of [['easy', 'normal'], ['normal', 'hard']] as const) {
    const milder = (name: string, a: number[], b: number[]) => a.forEach((n, i) => assert.ok(n < b[i]!, `${name}, ${mild} to ${tough}: ${n} and ${b[i]}`));
    milder('fright', flat(FRIGHT_RATE[mild]), flat(FRIGHT_RATE[tough]));
    milder('boss fright', BOSS_FRIGHT[mild], BOSS_FRIGHT[tough]);
    milder('boss grit', BOSS_GRIT[mild], BOSS_GRIT[tough]);
    milder('smashing', [SMASH_CHANCE[mild]], [SMASH_CHANCE[tough]]);
    // Banking takes less off, and there's less warning.
    milder('banking', [BANK_RELIEF[tough]], [BANK_RELIEF[mild]]);
    for (const [name, warning] of Object.entries({ SWOOP_WARNING, THROW_WARNING, SPIT_WARNING, DROP_SECONDS })) milder(name, [warning[tough]], [warning[mild]]);
    milder('swooping', SWOOP_AFTER[tough], SWOOP_AFTER[mild]);
  }
  for (const round of [1, 2]) {
    for (const crew of crews) {
      const count = (d: Difficulty) => SPECIALS[d][round]![crew]!.length;
      assert.ok(count('easy') <= count('normal') && count('normal') < count('hard'), `special ghosts on floor ${round + 1} for a crew of ${crew + 1}`);
    }
  }
  // The first floor is the warm-up.
  for (const rates of [FRIGHT_RATE.normal, FRIGHT_RATE.hard]) for (const crew of crews) assert.ok(rates[0][crew]! < Math.min(rates[1][crew]!, rates[2][crew]!));
});

test('the fright meter goes by the difficulty, the crew and how many of them are bots', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    for (const [people, bots] of [[1, 0], [3, 0], [1, 3]] as const) {
      const ids = ['a', 'b', 'c', 'd'].slice(0, people + bots);
      const m = new Match(ids, difficulty, seeded(5), ids.slice(people));
      while (m.phase === 'ready') m.tick();
      for (const g of m.ghosts) g.until = Infinity;
      const before = m.fright;
      run(m, 10);
      const rate = FRIGHT_RATE[difficulty][0][ids.length - 1]! * (1 - BOT_CALM * bots);
      assert.ok(Math.abs(m.fright - before - rate * 10) < 0.1, `${difficulty}, ${people} and ${bots} bots`);
      // And banking a ghost takes its share off.
      m.fright = 50;
      fill(m, 0, 0, 0, -14);
      m.traps[0]!.carrier = 'a';
      put(m, 'a', -2, -21);
      m.use('a', 0);
      assert.ok(Math.abs(m.fright - (50 - BANK_RELIEF[difficulty] / m.ghosts.length)) < 0.01);
    }
  }
});

test('ghosts hide somewhere different each game', () => {
  const spots = (seed: number) => new Match(['a'], 'normal', seeded(seed)).ghosts.map((g) => g.hide).join();
  assert.ok(new Set([1, 2, 3, 4, 5].map(spots)).size > 1);
});

// --- The scanner ---

test('the scanner grows stronger close to a hidden ghost, is weaker through a wall, and never says where', () => {
  const m = playing('a', 'b');
  const sofa = hides.findIndex((s) => s.kind === 'sofa');
  hideIn(m, m.ghosts[0]!, sofa);
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  put(m, 'a', -15, -11);
  put(m, 'b', -10, -5);
  const [near, far] = [m.view('a').scan, m.view('b').scan];
  assert.ok(near > far && far > 0);
  put(m, 'b', -6.5, -5);
  assert.ok(m.view('b').scan < far * 0.6, 'behind the wall');
  put(m, 'b', 15, 10);
  assert.equal(m.view('b').scan, 0);
  assert.deepEqual(m.view('a').ghosts, []);
});

// --- Whole games ---

test('one person alone can win, with every step done through the controls', () => {
  for (const seed of [77, 154, 231]) {
    const m = new Match(['a'], 'easy', seeded(seed));
    playGame(m, PEOPLE);
    assert.equal(m.finished, true);
    assert.equal(m.won, true);
  }
});

test('crews of 2, 3 and 4 can win', () => {
  for (const crew of [2, 3, 4]) {
    const m = new Match(['a', 'b', 'c', 'd'].slice(0, crew), 'easy', seeded(crew * 77));
    playGame(m, PEOPLE);
    assert.equal(m.won, true, `a crew of ${crew}`);
    assert.equal(m.winners.length, crew);
  }
});

test('a crew that does nothing loses twice and the game ends', () => {
  const m = new Match(['a', 'b'], 'normal', seeded(3));
  while (!m.finished && m.now < 900) m.tick();
  assert.equal(m.finished, true);
  assert.equal(m.won, false);
  assert.equal(m.losses, LOSSES);
});

// --- The server half ---

test('the server plays Hard when the lobby picks it, and Normal when it picks nothing it knows', () => {
  const pick = (difficulty: string) => (game.create({
    players: [{ id: 'a', name: 'A', color: '#f00' }], hostId: 'a', testOptions: {}, options: { difficulty },
    sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
  } satisfies GameContext).view('a') as State).difficulty;
  assert.deepEqual(['easy', 'normal', 'hard', 'silly'].map(pick), ['easy', 'normal', 'hard', 'normal']);
});

test('the server reads the difficulty, takes only sensible actions, and drops people who leave', () => {
  let tick = () => {};
  const ctx = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#0f0' }],
    hostId: 'a', testOptions: {}, options: { difficulty: 'easy' },
    sync() {}, after: () => () => {}, every(_ms: number, fn: () => void) { tick = fn; return () => {}; }, finish() {},
  } satisfies GameContext;
  const live = game.create(ctx);
  tick();
  const view = () => live.view('a') as State;
  assert.equal(view().difficulty, 'easy');
  assert.equal(view().ghostsTotal, GHOSTS.easy[0][1]);
  for (const junk of [null, 5, 'use', {}, { move: 'x' }, { move: [NaN, 1], aim: 0 }, { move: [1, 0], aim: 'up' }, { press: 'grab' }, { press: 'use' }, { vote: 1.5 }, { vote: 'beams' }, { vote: 99 }]) {
    live.onAction('a', junk);
  }
  live.onAction('stranger', { move: [1, 0], aim: 0, beam: true, n: 1 });
  live.onAction('a', { move: [1, 0], aim: 0, beam: true, n: 3 });
  assert.equal(view().players[0]!.seen, 3);
  live.onPlayerLeave!('b');
  assert.deepEqual(view().players.map((p) => p.id), ['a']);
});

test('the manifest offers Normal first, for 1 to 4 people, under test tools', () => {
  assert.equal(manifest.testOnly, true);
  assert.equal(manifest.coop, true);
  assert.deepEqual([manifest.minPlayers, manifest.maxPlayers], [1, 4]);
  assert.deepEqual(manifest.options?.[0]?.choices.map((c) => c.value), ['normal', 'easy', 'hard']);
  assert.equal(manifest.testOptions, undefined);
  assert.equal(manifest.bots, true);
});
