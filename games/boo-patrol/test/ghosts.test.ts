import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { floorOf, second, third } from '../src/floors.ts';
import { hideIn, kindsFor } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';
import { middle } from '../src/hotel.ts';
import { Match } from '../src/match.ts';
import {
  ARMFUL, BURST_SECONDS, FLUSH_SECONDS, GHOST_PAY, LITTLE_ONES, PLATE, POSSESS_SAFE, POSSESS_SECONDS, PROPS, SLIME_SECONDS, SPECIALS,
  SWOOP_WARNING, TIRE_SECONDS, VOTED_SECONDS, WALK_SPEED,
} from '../src/tuning.ts';
import type { GhostKind } from '../src/tuning.ts';
import { run, seeded } from './helpers.ts';

/** In play on the second floor, with every ghost hidden in the furniture for good unless a test brings it out. */
function upstairs(ids: string[], { bots = [], seed = 7 }: { bots?: string[]; seed?: number } = {}) {
  const m = new Match([...ids, ...bots], 'normal', seeded(seed), bots);
  Object.assign(m, { round: 2, phase: 'lost', phaseEnds: m.now });
  m.tick();
  while (m.phase === 'ready') m.tick();
  m.ghosts.forEach((g, i) => {
    hideIn(m, g, i);
    g.until = Infinity;
  });
  return m;
}
/** Puts a ghost of some kind out in the open, drifting nowhere. */
function out(m: Match, id: number, kind: GhostKind, x: number, z: number): Ghost {
  return Object.assign(m.ghosts[id]!, {
    kind, mode: 'float', x, z, goal: { x, z }, until: Infinity, swoopAt: Infinity, slipperyUntil: 0, wriggleAt: Infinity, tired: 0, sleepy: false,
    brushing: -1, food: 0,
  });
}
const put = (m: Match, id: string, x: number, z: number, aim = 0) => Object.assign(m.find(id)!, { x, z, yaw: aim, aim });
/** Everyone named holds their beam on a ghost, or wherever they're pointing. */
function hold(m: Match, seconds: number, ids: string[], g?: Ghost) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const id of ids) {
      const p = m.find(id)!;
      p.heat = 0;
      m.steer(id, 0, 0, g ? Math.atan2(g.x - p.x, g.z - p.z) : p.aim, true, 0);
    }
    if (g) g.wriggleAt = Infinity;
    m.tick();
  }
}
const thrower = (m: Match, x: number, z: number, food = ARMFUL) => Object.assign(out(m, 0, 'thrower', x, z), { food, swoopAt: m.now });
/** Lets go of one pie or plate, straight up the ballroom at someone standing south of it. */
function toss(m: Match, kind: 'pie' | 'plate', x = 1, z = -4) {
  const g = Object.assign(out(m, 0, 'thrower', x, z), { yaw: Math.PI });
  m.toss(g);
  hideIn(m, g, 0);
  g.until = Infinity;
  m.food.at(-1)!.kind = kind;
}

// --- Which ghosts there are ---

test('the first floor has only basic ghosts, and a crew on the second meets all four new kinds', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    for (const crew of [1, 2, 3, 4]) {
      assert.deepEqual([...new Set(kindsFor(difficulty, 1, crew))], ['basic']);
      const kinds = new Set(kindsFor(difficulty, 2, crew));
      assert.ok(kinds.has('thrower') && kinds.has('pretender'));
      if (crew > 1) assert.ok(kinds.has('possessor') && kinds.has('splitter'));
    }
  }
});

test('nobody on their own gets a possessor or a splitter, but one person with a bot does', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    for (const floor of SPECIALS[difficulty]) assert.ok(!floor[0].includes('possessor') && !floor[0].includes('splitter'));
  }
  assert.ok(!upstairs(['a']).ghosts.some((g) => g.kind === 'possessor' || g.kind === 'splitter'));
  const kinds = upstairs(['a'], { bots: ['x'] }).ghosts.map((g) => g.kind);
  assert.ok(kinds.includes('possessor') && kinds.includes('splitter'));
});

test('when everyone else leaves, the possessor lets go, and it and the splitter turn into basic ghosts', () => {
  const m = upstairs(['a', 'b']);
  const possessor = m.ghosts.find((g) => g.kind === 'possessor')!;
  m.possess(possessor, m.find('a')!);
  m.leave('b');
  assert.equal(m.find('a')!.possessed, null);
  assert.equal(m.view('a').ghosts.length, 1, 'out in the open');
  assert.ok(!m.ghosts.some((g) => g.kind === 'possessor' || g.kind === 'splitter'));
});

// --- The food thrower ---

test('a thrower with nothing to throw raids the kitchen first', () => {
  const m = upstairs(['a']);
  put(m, 'a', 0, -20);
  const g = out(m, 0, 'thrower', 0, -6);
  g.until = m.now;
  hideIn(m, g, 0);
  g.until = m.now;
  m.tick();
  assert.equal(g.mode, 'fetch');
  let loading = false;
  for (let i = 0; i < 400 && g.food === 0; i++) {
    m.tick();
    loading ||= m.view('a').ghosts[0]?.mood === 'load';
  }
  assert.ok(loading, 'people can see it helping itself');
  assert.equal(m.view('a').ghosts[0]!.food, ARMFUL);
  assert.equal(m.floor.roomAt(g.x, g.z).id, 'kitchen');
});

test('it winds up and then throws at someone in sight, until it runs out and goes back for more', () => {
  const m = upstairs(['a']);
  put(m, 'a', 1, -12);
  const g = thrower(m, 1, -5, 2);
  m.tick();
  assert.equal(m.view('a').ghosts[0]!.mood, 'aim');
  run(m, 0.5);
  assert.equal(m.view('a').food.length, 0, 'a moment to dodge');
  run(m, 0.5);
  assert.equal(m.view('a').food.length, 1);
  assert.equal(g.food, 1);
  // Nudged back into view, it throws the last one.
  Object.assign(g, { x: 1, z: -5, goal: { x: 1, z: -5 }, swoopAt: m.now });
  run(m, 1);
  assert.equal(g.food, 0);
  assert.equal(g.mode, 'fetch');
});

test('it never throws through a wall, and a beam on it stops the throw', () => {
  const m = upstairs(['a']);
  put(m, 'a', -9, -5);
  thrower(m, -4, -4);
  run(m, 0.5);
  assert.notEqual(m.ghosts[0]!.mode, 'aim');

  const beamed = upstairs(['a']);
  put(beamed, 'a', 1, -12);
  const g = thrower(beamed, 1, -6);
  beamed.tick();
  assert.equal(g.mode, 'aim');
  hold(beamed, 2, ['a'], g);
  assert.equal(beamed.find('a')!.lock, g);
  assert.equal(g.food, ARMFUL);
});

test('a pie slimes whoever it hits, and one that lands on the floor does nothing', () => {
  const m = upstairs(['a']);
  put(m, 'a', 1, -9);
  toss(m, 'pie');
  run(m, 0.7);
  assert.equal(m.isSlimed(m.find('a')!), true);
  assert.equal(m.view('a').food[0]!.down, true, 'splat');
  assert.equal(m.pay().damage, 0);
  run(m, SLIME_SECONDS);
  assert.equal(m.isSlimed(m.find('a')!), false);
  assert.equal(m.view('a').food.length, 0);

  const dodged = upstairs(['a']);
  put(dodged, 'a', 1, -9);
  toss(dodged, 'pie');
  for (let i = 0; i < 30; i++) {
    dodged.steer('a', 1, 0, 0, false, 0);
    dodged.tick();
  }
  assert.equal(dodged.find('a')!.slimes, 0, 'stepping aside dodges it');
});

test('a plate always breaks: on a person, who lets go of their ghost, or on a wall', () => {
  const m = upstairs(['a']);
  put(m, 'a', 1, -9);
  const g = out(m, 1, 'basic', 1, -13);
  hold(m, 0.1, ['a'], g);
  assert.equal(m.find('a')!.lock, g);
  toss(m, 'plate');
  const { fright } = m;
  for (let i = 0; i < 14 && m.plates === 0; i++) hold(m, 0.05, ['a'], g);
  assert.equal(m.plates, 1);
  assert.equal(m.find('a')!.lock, null);
  assert.equal(m.isSlimed(m.find('a')!), false);
  assert.ok(m.fright > fright + PLATE.scare - 0.01);
  assert.equal(m.pay().damage, PLATE.cost);
  assert.equal(m.view('a').plates, 1);

  const wall = upstairs(['a']);
  put(wall, 'a', 1, -20);
  Object.assign(out(wall, 0, 'thrower', -4, -4), { yaw: -Math.PI / 2 });
  wall.toss(wall.ghosts[0]!);
  wall.food[0]!.kind = 'plate';
  run(wall, 0.6);
  assert.equal(wall.plates, 1);
  assert.ok(wall.food[0]!.x > -7, 'this side of the wall');
});

// --- The pretender ---

test('a pretender starts out standing in a nook, among real lamps, chairs and plants', () => {
  for (let seed = 1; seed < 10; seed++) {
    const m = new Match(['a', 'b', 'c', 'd'], 'normal', seeded(seed));
    Object.assign(m, { round: 2, phase: 'lost', phaseEnds: m.now });
    m.tick();
    const { props } = m.view('a');
    assert.equal(props.filter((p) => p.odd).length, m.ghosts.filter((g) => g.kind === 'pretender').length);
    assert.equal(props.filter((p) => !p.odd).length, PROPS);
    assert.equal(new Set(props.map((p) => p.nook)).size, props.length, 'one to a nook');
  }
  assert.deepEqual(new Match(['a'], 'normal', seeded(1)).view('a').props, [], 'none on the first floor');
});

test('the scanner gives a pretender away, a beam flushes it out, and later it settles somewhere else', () => {
  const m = upstairs(['a']);
  const nook = 7;
  m.decor = [];
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  const g = m.ghosts[0]!;
  g.kind = 'pretender';
  hideIn(m, g, second.hides.length + nook);
  const at = middle(second.nooks[nook]!);
  put(m, 'a', at.x + 3, at.z, -Math.PI / 2);
  run(m, 60);
  assert.equal(g.mode, 'hidden', 'it never gives itself away');
  assert.ok(m.view('a').scan > 0.8);
  assert.deepEqual(m.view('a').props, [{ nook, kind: g.disguise, odd: true }]);
  assert.equal(m.view('a').ghosts.length, 0);
  hold(m, FLUSH_SECONDS / 2, ['a']);
  assert.deepEqual(m.view('a').shaking, [second.hides.length + nook]);
  hold(m, FLUSH_SECONDS / 2 + 0.1, ['a']);
  assert.equal(m.reveals, 1);
  assert.deepEqual(m.view('a').props, []);
  assert.equal(m.view('a').ghosts[0]!.kind, 'pretender');
  // Left alone, it finds itself another nook.
  put(m, 'a', 0, -20);
  for (let i = 0; i < 1200 && m.props.length === 0; i++) {
    m.steer('a', 0, 0, 0, false, 0);
    m.fright = 0;
    m.tick();
  }
  assert.equal(m.view('a').props.length, 1);
});

test('shining at a real lamp, chair or plant finds nothing', () => {
  const m = upstairs(['a']);
  m.decor = [{ nook: 7, kind: 'chair' }];
  const at = middle(second.nooks[7]!);
  put(m, 'a', at.x + 3, at.z, -Math.PI / 2);
  hold(m, 1.5, ['a']);
  assert.equal(m.shiningAt(m.find('a')!), second.hides.length + 7);
  assert.equal(m.flushes, 0);
});

// --- The possessor ---

/** A ghost inside `a`, with `b` across the room. */
function possessed() {
  const m = upstairs(['a', 'b']);
  put(m, 'a', 1, -10);
  put(m, 'b', 1, -5);
  const g = out(m, 0, 'possessor', 1, -12);
  m.possess(g, m.find('a')!);
  return { m, g, a: m.find('a')!, b: m.find('b')! };
}

test('a possessor puffs up, swoops and jumps into someone, instead of sliming them', () => {
  const m = upstairs(['a', 'b']);
  put(m, 'a', 1, -12);
  put(m, 'b', 1, -20);
  const g = out(m, 0, 'possessor', 1, -6);
  g.swoopAt = m.now;
  run(m, 0.1);
  assert.equal(m.view('b').ghosts[0]!.mood, 'warn');
  run(m, SWOOP_WARNING.normal + 1.2);
  assert.equal(m.find('a')!.possessed, 0);
  assert.equal(m.find('a')!.slimes, 0);
  const seen = m.view('b');
  assert.ok(seen.players[0]!.possessed > 0, 'everyone can tell who');
  assert.equal(seen.ghosts.length, 0, 'and the ghost is out of sight');
});

test('someone possessed walks backward until it comes out by itself after about 8 seconds', () => {
  const { m, g, a } = possessed();
  const walk = (seconds: number) => {
    const { x } = a;
    for (let i = 0; i < seconds * 20; i++) {
      m.steer('a', 1, 0, 0, false, 0);
      m.tick();
    }
    return a.x - x;
  };
  assert.ok(Math.abs(walk(0.5) + WALK_SPEED * 0.5) < 0.01, 'right is left');
  m.steer('a', 0, 0, 0, false, 0);
  run(m, POSSESS_SECONDS - 0.7);
  assert.equal(a.possessed, 0);
  run(m, 0.4);
  assert.equal(a.possessed, null);
  assert.equal(g.mode, 'flee');
  assert.equal(g.tired, 0);
  assert.ok(walk(0.3) > 1, 'and right is right again');
  assert.equal(m.canPossess(a), false, 'safe for a while');
  g.mode = 'banked';
  run(m, POSSESS_SAFE);
  assert.equal(m.canPossess(a), true);
});

test('a teammate blows the possessor out with the hair dryer, and it comes out half worn out', () => {
  const { m, g, a } = possessed();
  m.use('b', 0);
  assert.equal(a.possessed, 0, 'too far away');
  m.use('a', 0);
  assert.equal(a.possessed, 0, 'not by yourself');
  put(m, 'b', 1, -8.5);
  m.use('b', 0);
  assert.equal(a.possessed, null);
  assert.equal(a.cleans, 1);
  assert.equal(m.view('b').ghosts.length, 1);
  assert.ok(g.tired >= 0.5);
});

test('it only possesses someone when another person or bot is free to help', () => {
  const { m, a, b } = possessed();
  assert.equal(m.canPossess(a), false);
  assert.equal(m.canPossess(b), false, 'then nobody could help either of them');
  const alone = upstairs(['a']);
  assert.equal(alone.canPossess(alone.find('a')!), false);
  put(alone, 'a', 1, -12);
  out(alone, 0, 'possessor', 1, -6).swoopAt = alone.now;
  run(alone, 4);
  assert.equal(alone.find('a')!.possessed, null);
  const withBot = upstairs(['a'], { bots: ['x'] });
  assert.equal(withBot.canPossess(withBot.find('a')!), true);
});

test('being possessed makes you let go of your ghost, and ends with the round', () => {
  const m = upstairs(['a', 'b']);
  put(m, 'a', 1, -12);
  put(m, 'b', 6, -20);
  const held = out(m, 1, 'basic', 1, -7);
  hold(m, 0.1, ['a'], held);
  m.possess(out(m, 0, 'possessor', 0, -12), m.find('a')!);
  assert.equal(m.holding(held).length, 0);
  m.fright = 100;
  m.tick();
  assert.equal(m.phase, 'lost');
  assert.equal(m.view('a').players[0]!.possessed, 0);
});

// --- The splitter ---

test('one beam never wears a splitter out or drags it, but two burst it into three little ones', () => {
  const m = upstairs(['a', 'b']);
  put(m, 'a', 0, -13);
  put(m, 'b', 2, -13);
  const g = out(m, 0, 'splitter', 1, -8);
  hold(m, TIRE_SECONDS + 2, ['a'], g);
  assert.equal(m.find('a')!.lock, g);
  assert.equal(g.tired, 0);
  assert.ok(g.z > -9);
  const total = m.ghosts.length;
  Object.assign(g, { x: 1, z: -8 });
  hold(m, BURST_SECONDS - 0.5, ['a', 'b'], g);
  assert.equal(m.bursts, 0);
  assert.ok(m.view('a').ghosts[0]!.tired > 0.7, 'and everyone can see it coming');
  hold(m, 0.6, ['a', 'b'], g);
  assert.equal(m.bursts, 1);
  assert.equal(m.ghosts.length, total + LITTLE_ONES - 1);
  assert.equal(m.view('a').ghostsTotal, total + LITTLE_ONES - 1);
  const little = m.view('a').ghosts;
  assert.deepEqual(little.map((o) => o.kind), ['little', 'little', 'little']);
  assert.equal(new Set(m.ghosts.map((o) => o.id)).size, m.ghosts.length);
  m.ghosts.forEach((o, i) => assert.equal(o.id, i));
});

test('dragged to an open trap, a splitter bursts just before it can be caught', () => {
  const m = upstairs(['a', 'b']);
  put(m, 'a', 0, -13);
  put(m, 'b', 2, -13);
  const trap = Object.assign(m.traps[0]!, { x: 1, z: -9, state: 'open', home: false });
  const g = out(m, 0, 'splitter', 1, -9);
  hold(m, 0.1, ['a'], g);
  assert.equal(m.catches, 0, 'one beam holding it there does nothing');
  hold(m, 0.1, ['a', 'b'], g);
  assert.equal(m.bursts, 1);
  assert.equal(trap.ghosts.length, 0);
});

test('one person can wear out and drag a little one, quicker than a basic ghost', () => {
  const m = upstairs(['a']);
  put(m, 'a', 1, -13);
  const g = out(m, 0, 'little', 1, -8);
  hold(m, TIRE_SECONDS / 2 + 0.1, ['a'], g);
  assert.equal(g.sleepy, true);
  const { z } = g;
  hold(m, 1, ['a'], g);
  assert.ok(g.z < z - 1);
});

test('every little one has to be banked, and pays, before the floor is cleared', () => {
  const m = upstairs(['a', 'b']);
  const splitter = m.ghosts.find((g) => g.kind === 'splitter')!;
  put(m, 'a', 0, -13);
  put(m, 'b', 2, -13);
  out(m, splitter.id, 'splitter', 1, -8);
  hold(m, BURST_SECONDS + 0.1, ['a', 'b'], splitter);
  const last = m.ghosts.at(-1)!;
  for (const g of m.ghosts) if (g !== last) g.mode = 'banked';
  run(m, 0.5);
  assert.equal(m.phase, 'play');
  last.mode = 'trapped';
  Object.assign(m.traps[0]!, { state: 'full', ghosts: [last], home: false, carrier: 'a' });
  put(m, 'a', -2, -21);
  m.use('a', 0);
  assert.equal(m.phase, 'vote');
  assert.equal(m.pay().ghosts, m.ghosts.length * GHOST_PAY);
});

// --- Up the stairs ---

test('clearing the first floor moves everyone to the second, by the van, with their upgrade', () => {
  const m = new Match(['a', 'b'], 'normal', seeded(5));
  while (m.phase === 'ready') m.tick();
  assert.equal(m.floor.name, 'First floor');
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  m.ghosts[0]!.mode = 'trapped';
  Object.assign(m.traps[0]!, { state: 'full', ghosts: [m.ghosts[0]], home: false, carrier: 'a' });
  put(m, 'a', -2, -21);
  m.use('a', 0);
  const chosen = m.offers[1]!;
  m.vote('a', 1);
  m.vote('b', 1);
  run(m, VOTED_SECONDS + 0.1);
  assert.equal(m.phase, 'ready');
  assert.equal(m.floor, second);
  assert.equal(floorOf(m.view('a').round), second);
  assert.equal(m.upgrades[chosen.id], chosen.level);
  assert.ok(m.players.every((p) => m.floor.roomAt(p.x, p.z).id === 'drive'));
  assert.ok(m.traps.every((t) => t.home));
  while (m.phase === 'ready') m.tick();
  // A retry is on the same floor, and keeps the upgrade.
  m.fright = 100;
  m.tick();
  while (m.phase !== 'play') m.tick();
  assert.equal(m.floor, second);
  assert.equal(m.upgrades[chosen.id], chosen.level);
  // And on to the third, with that one and another.
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  m.ghosts[0]!.mode = 'trapped';
  Object.assign(m.traps[0]!, { state: 'full', ghosts: [m.ghosts[0]], home: false, carrier: 'a' });
  put(m, 'a', -2, -21);
  m.use('a', 0);
  assert.equal(m.phase, 'vote');
  const next = m.offers[0]!;
  m.vote('a', 0);
  m.vote('b', 0);
  run(m, VOTED_SECONDS + 0.1);
  assert.equal(m.floor, third);
  assert.equal(m.upgrades[next.id], next.level);
  if (next.id !== chosen.id) assert.equal(m.upgrades[chosen.id], chosen.level);
});

// --- Bots ---

function crewOf(m: Match) {
  return m.players.filter((p) => p.bot).map((p, i) => new Bot(p.id, seeded(100 + i)));
}
/** Plays on with the bots until `until` says so. Returns how many seconds that took. */
function play(m: Match, bots: Bot[], seconds: number, until: () => boolean, each: () => void = () => {}): number {
  const from = m.now;
  while (m.now - from < seconds && !until()) {
    each();
    for (const bot of bots) bot.think(m, bots);
    m.tick();
  }
  return m.now - from;
}

test('a bot runs to blow a possessor out of someone, even from another room', () => {
  const m = upstairs(['a'], { bots: ['x'] });
  put(m, 'a', 1, -10);
  put(m, 'x', -14, -9.2);
  m.possess(out(m, 0, 'possessor', 1, -10), m.find('a')!);
  const took = play(m, crewOf(m), POSSESS_SECONDS, () => m.find('a')!.possessed === null);
  assert.equal(m.find('a')!.cleans, 1);
  assert.ok(took < 5, `${took} s`);
});

test('a possessed bot holds still until someone helps', () => {
  const m = upstairs(['a'], { bots: ['x'] });
  put(m, 'a', 6, -20);
  put(m, 'x', 1, -10);
  m.possess(out(m, 0, 'possessor', 1, -10), m.find('x')!);
  play(m, crewOf(m), 3, () => false);
  assert.ok(Math.hypot(m.find('x')!.x - 1, m.find('x')!.z + 10) < 0.1);
});

test('bots gang up on a splitter, and leave it alone with nobody to help', () => {
  const m = upstairs([], { bots: ['x', 'y'] });
  put(m, 'x', 0, -13);
  put(m, 'y', 4, -13);
  out(m, 0, 'splitter', 1, -7);
  play(m, crewOf(m), 40, () => m.bursts > 0);
  assert.equal(m.bursts, 1);

  const idle = upstairs(['a'], { bots: ['x'] });
  put(idle, 'x', 0, -13);
  put(idle, 'a', 4, -20);
  idle.find('a')!.activeAt = -100;
  const big = out(idle, 0, 'splitter', 1, -7);
  play(idle, crewOf(idle), 5, () => idle.find('x')!.lock === big);
  assert.notEqual(idle.find('x')!.lock, big);
});

test('a bot finds a pretender with its scanner', () => {
  const m = upstairs([], { bots: ['x'] });
  for (const g of m.ghosts.slice(1)) g.mode = 'banked';
  const g = m.ghosts[0]!;
  g.kind = 'pretender';
  m.decor = [{ nook: 0, kind: 'plant' }];
  hideIn(m, g, second.hides.length + 8);
  play(m, crewOf(m), 90, () => m.reveals > 0);
  assert.equal(m.reveals, 1);
});

test('bots step out of the way of food about half the time', () => {
  let ducked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const m = upstairs([], { bots: ['x'], seed });
    put(m, 'x', 1.2, -10, 0);
    toss(m, 'pie');
    run(m, 0.2);
    new Bot('x', seeded(seed * 7919)).think(m);
    // Sideways, away from the side it's coming past on.
    const [x, z] = m.find('x')!.move;
    if (x > 0.99 && Math.abs(z) < 0.01) ducked++;
  }
  assert.ok(ducked > 10 && ducked < 32, `${ducked} of 40`);
});
