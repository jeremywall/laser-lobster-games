import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kindsFor } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';
import { first } from '../src/floors.ts';
import { trapHomes } from '../src/hotel.ts';
import { Match } from '../src/match.ts';
import { speedOf } from '../src/physics.ts';
import type { Fragile } from '../src/tuning.ts';
import {
  COOL_SECONDS, COOLER_BEAMS, FASTER_SHOES, FRAGILE, GHOST_PAY, GHOSTS, GOOD_PAY, LOST_SECONDS, OFFERS, OVERHEAT_SECONDS, RAINCOATS, ROUNDS,
  SHARED_HEAT, SLIME_SAFE, STRONGER_PULL, VOTE_SECONDS, VOTED_SECONDS, WALK_SPEED,
} from '../src/tuning.ts';
import { nameOfUpgrade, UPGRADES, whatItDoes } from '../src/upgrades.ts';
import type { Level, Upgrade } from '../src/upgrades.ts';
import { run, seeded } from './helpers.ts';

const { fragiles } = first;

/** A match in play, with every ghost hidden for good unless a test brings it out. */
function playing(ids: string[], { upgrades = {}, bots = [], seed = 7 }: { upgrades?: Partial<Record<Upgrade, Level>>; bots?: string[]; seed?: number } = {}) {
  const m = new Match([...ids, ...bots], 'normal', seeded(seed), bots);
  Object.assign(m.upgrades, upgrades);
  // Start the round again, now that they have their upgrades.
  Object.assign(m, { phase: 'lost', phaseEnds: m.now });
  m.tick();
  getReady(m);
  for (const g of m.ghosts) g.until = Infinity;
  return m;
}
/** Waits out the start of a round. */
function getReady(m: Match) {
  while (m.phase === 'ready') m.tick();
}
function out(m: Match, id: number, x: number, z: number): Ghost {
  const g = m.ghosts[id]!;
  Object.assign(g, {
    mode: 'float', x, z, goal: { x, z }, until: Infinity, swoopAt: Infinity, slipperyUntil: 0, wriggleAt: Infinity, tired: 0, sleepy: false,
    brushing: -1,
  });
  return g;
}
const put = (m: Match, id: string, x: number, z: number, aim = 0) => Object.assign(m.find(id)!, { x, z, yaw: aim, aim });
function hold(m: Match, seconds: number, ...ids: string[]) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const id of ids) m.steer(id, 0, 0, m.find(id)!.aim, true, 0);
    m.tick();
  }
}
const numberOf = (kind: Fragile) => fragiles.findIndex((f) => f.kind === kind);
/** Banks everything, breaking these on the way, and stops at the vote. */
function clearRound(m: Match, broken: number[] = []) {
  for (const i of broken) m.smash(i);
  const [last, ...rest] = m.ghosts;
  for (const g of rest) g.mode = 'banked';
  last!.mode = 'trapped';
  const who = m.players[0]!;
  Object.assign(m.traps[0]!, { state: 'full', ghosts: [last], home: false, carrier: who.id });
  Object.assign(who, { x: -2, z: -21 });
  m.use(who.id, 0);
}

// --- Overheating ---

test('a beam overheats after about 10 seconds of steady use, and takes 3 to cool down', () => {
  assert.deepEqual([OVERHEAT_SECONDS, COOL_SECONDS], [10, 3]);
  const m = playing(['a']);
  put(m, 'a', 0, -14);
  const g = out(m, 0, 0, -8);
  hold(m, OVERHEAT_SECONDS - 0.2, 'a');
  const p = m.find('a')!;
  assert.equal(p.lock, g);
  assert.ok(m.view('a').players[0]!.heat > 0.9, 'and it shows');
  hold(m, 0.25, 'a');
  assert.equal(p.hot, true);
  assert.equal(p.overheats, 1);
  assert.equal(p.lock, null, 'the ghost is loose');
  assert.equal(m.view('a').players[0]!.beam, null);
  hold(m, COOL_SECONDS - 0.3, 'a');
  assert.equal(m.view('a').players[0]!.beam, null, 'still cooling, button held or not');
  hold(m, 0.4, 'a');
  assert.notEqual(m.view('a').players[0]!.beam, null);
});

test('letting go early lets a beam cool without overheating', () => {
  const m = playing(['a']);
  put(m, 'a', 0, -14);
  hold(m, OVERHEAT_SECONDS * 0.8, 'a');
  m.steer('a', 0, 0, 0, false, 0);
  run(m, COOL_SECONDS * 0.8 + 0.1);
  assert.equal(m.find('a')!.heat, 0);
  hold(m, OVERHEAT_SECONDS * 0.8, 'a');
  assert.equal(m.find('a')!.overheats, 0);
});

test('a worn-out ghost gets away slowly, so one person can catch it again once their beam cools', () => {
  const m = playing(['a']);
  put(m, 'a', 0, -14);
  const g = out(m, 0, 0, -9);
  hold(m, OVERHEAT_SECONDS + 0.1, 'a');
  assert.equal(g.sleepy, true);
  const from = { x: g.x, z: g.z };
  run(m, COOL_SECONDS);
  assert.equal(g.sleepy, true, 'still worn out');
  assert.ok(Math.hypot(g.x - from.x, g.z - from.z) < 5);
});

test('one person can tire a fresh ghost and drag it a good way before their beam overheats', () => {
  const m = playing(['a']);
  // In the hallway, with plenty of room to back away once it's worn out, no faster than it can be dragged.
  put(m, 'a', 8, 0, Math.PI / 2);
  const g = out(m, 0, 13, 0);
  const p = m.find('a')!;
  let dragged = 0;
  while (!p.hot) {
    m.steer('a', g.sleepy ? -0.5 : 0, 0, Math.PI / 2, true, 0);
    const from = g.x;
    m.tick();
    if (g.sleepy) dragged += from - g.x;
  }
  assert.ok(dragged > 8, `${dragged.toFixed(1)} m`);
});

/** How much hotter each of these people's beams gets in a second of holding on. */
function heatIn1(m: Match, ...ids: string[]): number[] {
  const before = ids.map((id) => m.find(id)!.heat);
  hold(m, 1, ...ids);
  return ids.map((id, i) => m.find(id)!.heat - before[i]!);
}
const near = (n: number, want: number) => assert.ok(Math.abs(n - want) < 0.01, `${n}, not ${want}`);

test('two beams on one ghost heat up half as fast, until one of them lets go', () => {
  const m = playing(['a', 'b']);
  put(m, 'a', -1, -14);
  put(m, 'b', 1, -14);
  const g = out(m, 0, 0, -10);
  hold(m, 0.1, 'a', 'b');
  assert.equal(m.holding(g).length, 2);
  const usual = 1 / OVERHEAT_SECONDS;
  for (const n of heatIn1(m, 'a', 'b')) near(n, usual * SHARED_HEAT);
  m.steer('b', 0, 0, 0, false, 0);
  m.tick();
  assert.equal(m.holding(g).length, 1);
  near(heatIn1(m, 'a')[0]!, usual);
});

test('beams on different ghosts, or on none, heat up as fast as ever', () => {
  const m = playing(['a', 'b']);
  put(m, 'a', -4, -14);
  put(m, 'b', 4, -14);
  out(m, 0, -4, -10);
  out(m, 1, 4, -10);
  hold(m, 0.1, 'a', 'b');
  assert.ok(m.find('a')!.lock && m.find('b')!.lock && m.find('a')!.lock !== m.find('b')!.lock);
  for (const n of heatIn1(m, 'a', 'b')) near(n, 1 / OVERHEAT_SECONDS);
  const none = playing(['a', 'b']);
  put(none, 'a', -1, -14);
  put(none, 'b', 1, -14);
  for (const n of heatIn1(none, 'a', 'b')) near(n, 1 / OVERHEAT_SECONDS);
});

// --- Things that break ---

test('something that breaks raises the fright meter a little, once, and comes out of the pay', () => {
  const m = playing(['a']);
  m.ghosts[0]!.mode = 'banked';
  const vase = numberOf('vase');
  m.fright = 10;
  m.smash(vase);
  m.smash(vase);
  assert.equal(m.fright, 10 + FRAGILE.vase.scare);
  assert.deepEqual(m.view('a').broken, [vase]);
  assert.deepEqual(m.pay(), { ghosts: GHOST_PAY, damage: FRAGILE.vase.cost, total: GHOST_PAY - FRAGILE.vase.cost });
  m.smash(numberOf('chandelier'));
  assert.equal(m.pay().total, 0, 'never less than nothing');
});

test('a ghost dragged into something smashes it, and one floating by does not', () => {
  const m = playing(['a', 'b']);
  // Pull a ghost across the lobby, right under the chandelier.
  put(m, 'a', -4, -9.5, Math.PI / 2);
  put(m, 'b', -4, -8.3, Math.PI / 2);
  const g = out(m, 0, 3, -9.5);
  const chandelier = numberOf('chandelier');
  hold(m, 3, 'a', 'b');
  assert.ok(g.x < 0.8, `dragged to ${g.x}`);
  assert.ok(m.broken.has(chandelier));

  const calm = playing(['a']);
  const floater = out(calm, 0, 3, -9.5);
  floater.goal = { x: -3, z: -9.5 };
  put(calm, 'a', 6, 10);
  run(calm, 4);
  assert.ok(floater.x < -1);
  assert.equal(calm.broken.size, 0);
});

test('a ghost rushing past sometimes knocks things over', () => {
  let broke = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const m = playing(['a'], { seed });
    Object.assign(out(m, 0, 3, -9.5), { mode: 'flee', goal: { x: -3, z: -9.5 }, until: Infinity });
    run(m, 1);
    broke += m.broken.size;
  }
  assert.ok(broke > 5 && broke < 35, `${broke} of 40`);
});

test('a crossed-beams blast smashes what is near it, but not through a wall', () => {
  const m = playing(['a', 'b']);
  put(m, 'a', -3, -14);
  put(m, 'b', 3, -14);
  out(m, 0, 3, -8);
  out(m, 1, -3, -8);
  m.find('a')!.aim = Math.atan2(6, 6);
  m.find('b')!.aim = Math.atan2(-6, 6);
  hold(m, 1.2, 'a', 'b');
  assert.equal(m.blast.n, 1);
  assert.ok(m.broken.has(numberOf('chandelier')));
  assert.ok(m.find('a')!.hot && m.find('b')!.hot, 'both beams overheat');
  for (const i of m.broken) assert.ok(!first.wallBetween(m.blast.x, m.blast.z, fragiles[i]!.x, fragiles[i]!.z));
});

test('breaking the last straw loses the round', () => {
  const m = playing(['a']);
  m.fright = 97;
  m.smash(numberOf('chandelier'));
  m.tick();
  assert.equal(m.phase, 'lost');
});

// --- Pay, the vote and rounds ---

test('clearing the first round pays the crew, and offers three different upgrades', () => {
  const m = playing(['a']);
  clearRound(m, [numberOf('plates')]);
  assert.equal(m.phase, 'vote');
  const view = m.view('a');
  const full = GHOSTS.normal[0][0] * GHOST_PAY;
  assert.deepEqual(view.pay, { ghosts: full, damage: FRAGILE.plates.cost, total: full - FRAGILE.plates.cost });
  assert.equal(view.earned, view.pay.total);
  assert.equal(view.offers.length, OFFERS);
  assert.equal(new Set(view.offers.map((o) => o.id)).size, OFFERS);
  assert.ok(view.offers.every((o) => nameOfUpgrade(o) && whatItDoes(o)));
});

test('better pay offers better upgrades', () => {
  const tidy = playing(['a']);
  clearRound(tidy);
  assert.ok(tidy.offers.every((o) => o.level === 2));
  const clumsy = playing(['a']);
  clearRound(clumsy, [numberOf('chandelier')]);
  assert.ok(clumsy.pay().total < GOOD_PAY * clumsy.pay().ghosts);
  assert.ok(clumsy.offers.every((o) => o.level === 1));
});

test('upgrades the crew has already are not offered again, unless they are better', () => {
  for (let seed = 1; seed < 12; seed++) {
    const m = playing(['a'], { seed, upgrades: { beams: 1, shoes: 2 } });
    clearRound(m, [numberOf('chandelier')]);
    assert.ok(!m.offers.some((o) => o.id === 'beams' || o.id === 'shoes'));
    const better = playing(['a'], { seed, upgrades: { beams: 1, shoes: 2, pull: 2, coats: 2 } });
    clearRound(better);
    assert.deepEqual(better.offers.map((o) => o.id).sort(), ['beams', 'trap']);
  }
});

test('the most votes wins, and the second round has more ghosts, everything mended, and the upgrade', () => {
  const m = playing(['a', 'b', 'c']);
  clearRound(m, [numberOf('vase')]);
  const [first, second] = m.offers;
  m.vote('a', 0);
  m.vote('b', 1);
  m.vote('c', 0);
  m.vote('c', 1);
  assert.equal(m.view('a').players[2]!.vote, 1, 'changed their mind');
  run(m, VOTED_SECONDS + 0.1);
  assert.equal(m.phase, 'ready', 'no waiting once everyone has voted');
  assert.equal(m.upgrades[second!.id], second!.level);
  assert.equal(m.upgrades[first!.id], 0);
  assert.deepEqual(m.picked, { ...second!, tie: false });
  assert.equal(m.round, 2);
  assert.equal(m.view('a').retry, false);
  assert.deepEqual(m.ghosts.map((g) => g.kind), kindsFor('normal', 2, 3));
  assert.equal(m.broken.size, 0);
  assert.equal(m.fright, 0);
});

test('a tie is settled at random, between the ones that tied', () => {
  const won = new Set<number>();
  for (let seed = 1; seed <= 30; seed++) {
    const m = playing(['a', 'b'], { seed });
    clearRound(m);
    const offers = [...m.offers];
    m.vote('a', 0);
    m.vote('b', 2);
    run(m, VOTED_SECONDS + 0.1);
    assert.equal(m.picked!.tie, true);
    won.add(offers.findIndex((o) => o.id === m.picked!.id));
  }
  assert.deepEqual([...won].sort(), [0, 2]);
});

test('the vote runs out by itself, and with no votes one is picked at random', () => {
  const m = playing(['a', 'b']);
  clearRound(m);
  m.vote('a', 7);
  assert.equal(m.find('a')!.vote, null, 'there is no such upgrade');
  run(m, VOTE_SECONDS - 0.5);
  assert.equal(m.phase, 'vote');
  run(m, 0.6);
  assert.equal(m.phase, 'ready');
  assert.equal(Object.values(m.upgrades).filter((l) => l > 0).length, 1);
  assert.equal(m.picked!.tie, false);
});

test('bots leave the vote to people, and nobody waits for them or for someone who left', () => {
  const m = playing(['a', 'b'], { bots: ['x', 'y'] });
  clearRound(m);
  m.vote('x', 1);
  assert.equal(m.find('x')!.vote, null);
  m.vote('a', 0);
  assert.ok(m.phaseEnds - m.now > VOTED_SECONDS, 'waiting for b');
  m.leave('b');
  assert.ok(m.phaseEnds - m.now <= VOTED_SECONDS + 1e-6);
});

test('upgrades last through a retry of the second round, and a second loss ends the game', () => {
  const m = playing(['a']);
  m.losses = 0;
  clearRound(m);
  const { earned } = m;
  m.vote('a', 0);
  run(m, VOTED_SECONDS + 0.1);
  getReady(m);
  m.fright = 100;
  m.tick();
  assert.equal(m.phase, 'lost');
  run(m, LOST_SECONDS + 0.1);
  assert.equal(m.round, 2);
  assert.equal(m.view('a').retry, true);
  assert.equal(m.ghosts.length, GHOSTS.normal[1][0]);
  assert.equal(Object.values(m.upgrades).filter((l) => l > 0).length, 1);
  getReady(m);
  m.fright = 100;
  m.tick();
  assert.equal(m.phase, 'over');
  assert.equal(m.won, false);
  assert.equal(m.earned, earned, 'a lost round pays nothing');
});

test('there is a vote after every floor but the last, and the pay adds up', () => {
  const m = playing(['a']);
  for (const round of [1, 2]) {
    assert.equal(m.round, round);
    clearRound(m);
    assert.equal(m.phase, 'vote');
    m.vote('a', 0);
    run(m, VOTED_SECONDS + 0.1);
    getReady(m);
  }
  assert.equal(m.round, ROUNDS);
  assert.equal(m.view('a').earned, (GHOSTS.normal[0][0] + GHOSTS.normal[1][0]) * GHOST_PAY);
});

// --- What each upgrade does ---

test('every upgrade has a plain and a super kind', () => {
  assert.equal(Object.keys(UPGRADES).length, 5);
  for (const { name, what } of Object.values(UPGRADES)) assert.ok(name[0] !== name[1] && what[0] !== what[1]);
});

test('cooler beams last longer before they overheat', () => {
  for (const level of [1, 2] as const) {
    const m = playing(['a'], { upgrades: { beams: level } });
    put(m, 'a', 0, -14);
    hold(m, OVERHEAT_SECONDS * COOLER_BEAMS[level] - 0.1, 'a');
    assert.equal(m.find('a')!.hot, false);
    hold(m, 0.2, 'a');
    assert.equal(m.find('a')!.hot, true);
  }
});

test('a stronger pull drags ghosts faster', () => {
  const dragged = (pull: Level) => {
    const m = playing(['a', 'b'], { upgrades: { pull } });
    put(m, 'a', -3, -15);
    put(m, 'b', -4, -15);
    const g = out(m, 0, -3.5, -6);
    hold(m, 0.05, 'a', 'b');
    const from = g.z;
    hold(m, 0.8, 'a', 'b');
    return from - g.z;
  };
  const [plain, strong, stronger] = [dragged(0), dragged(1), dragged(2)];
  assert.ok(Math.abs(strong / plain - STRONGER_PULL[1]) < 0.1, `${plain} then ${strong}`);
  assert.ok(stronger > strong);
});

test('a double trap holds two ghosts, stays open for the second, and banks both at once', () => {
  const m = playing(['a'], { upgrades: { trap: 1 } });
  assert.deepEqual(m.traps.map((t) => t.room), [2, 1]);
  assert.deepEqual(playing(['a'], { upgrades: { trap: 2 } }).traps.map((t) => t.room), [2, 2]);
  const trap = m.traps[0]!;
  Object.assign(trap, { x: 0, z: -12, state: 'open', home: false });
  put(m, 'a', 0, -15);
  out(m, 0, 0, -12);
  hold(m, 0.1, 'a');
  assert.equal(trap.state, 'open');
  assert.equal(m.view('a').traps[0]!.ghosts, 1);
  // One can be banked by itself: pick it up, and it shuts.
  put(m, 'a', 0, -13);
  m.use('a', 0);
  assert.equal(trap.state, 'closed');
  m.use('a', 0);
  assert.equal(trap.carrier, null, 'slid back down');
  run(m, 2);
  assert.equal(trap.state, 'open', 'and open again by itself, for another');
  assert.equal(trap.ghosts.length, 1);
  put(m, 'a', trap.x, trap.z - 3);
  out(m, 1, trap.x, trap.z);
  hold(m, 0.1, 'a');
  assert.equal(trap.state, 'full');
  assert.equal(trap.ghosts.length, 2);
  put(m, 'a', trap.x, trap.z - 1);
  m.use('a', 0);
  put(m, 'a', -2, -21);
  m.use('a', 0);
  assert.equal(m.view('a').banked, 2);
  assert.deepEqual([trap.x, trap.z, trap.ghosts.length, trap.room], [trapHomes[0]!.x, trapHomes[0]!.z, 0, 2]);
});

test('a double trap with one ghost inside opens when a wall stops it, and stays shut once it has two', () => {
  const m = playing(['a'], { upgrades: { trap: 1 } });
  const trap = m.traps[0]!;
  const [g, h] = m.ghosts;
  g!.mode = h!.mode = 'trapped';
  const slideAtWall = () => {
    Object.assign(trap, { home: false, carrier: 'a' });
    put(m, 'a', -6.6, -13);
    m.use('a', -Math.PI / 2);
    assert.equal(trap.carrier, null);
    run(m, 0.5);
  };
  Object.assign(trap, { state: 'closed', ghosts: [g] });
  slideAtWall();
  assert.equal(trap.state, 'open');
  assert.equal(trap.ghosts.length, 1);
  Object.assign(trap, { state: 'full', ghosts: [g, h] });
  slideAtWall();
  assert.equal(trap.state, 'full');
});

test('a breakout lets both ghosts out of a double trap', () => {
  const m = playing(['a'], { upgrades: { trap: 1 } });
  const trap = m.traps[0]!;
  const [g, h, raider] = [m.ghosts[0]!, m.ghosts[1]!, out(m, 2, 0, -8)];
  g.mode = h.mode = 'trapped';
  Object.assign(trap, { x: 0, z: -12, state: 'full', home: false, ghosts: [g, h] });
  m.breakOut(trap, raider);
  assert.equal(m.view('a').ghosts.length, 3);
  assert.equal(trap.ghosts.length, 0);
});

test('faster shoes are faster, for walking, beaming and carrying', () => {
  for (const level of [1, 2] as const) {
    assert.ok(Math.abs(speedOf(false, false, level) - WALK_SPEED * FASTER_SHOES[level]) < 1e-9);
    assert.ok(speedOf(true, false, level) > speedOf(true, false, 0));
    assert.ok(speedOf(false, true, level) > speedOf(false, true, 0));
  }
  const m = playing(['a'], { upgrades: { shoes: 1 } });
  put(m, 'a', 0, -15);
  for (let i = 0; i < 20; i++) {
    m.steer('a', 0, 1, 0, false, 0);
    m.tick();
  }
  assert.ok(Math.abs(m.find('a')!.z + 15 - WALK_SPEED * FASTER_SHOES[1]) < 0.01);
});

test('raincoats shrug slime off: twice each a round, or always for the super kind', () => {
  const m = playing(['a'], { upgrades: { coats: 1 } });
  const p = m.find('a')!;
  for (let i = 0; i < RAINCOATS[1]; i++) {
    m.slime(p);
    assert.equal(m.isSlimed(p), false);
    assert.equal(m.canSlime(p), false, 'and safe for a moment');
    run(m, SLIME_SAFE + 0.1);
  }
  assert.equal(p.shrugs, RAINCOATS[1]);
  m.slime(p);
  assert.equal(m.isSlimed(p), true);

  const always = playing(['a'], { upgrades: { coats: 2 } });
  for (let i = 0; i < 20; i++) always.slime(always.find('a')!);
  assert.equal(always.find('a')!.slimes, 0);
});
