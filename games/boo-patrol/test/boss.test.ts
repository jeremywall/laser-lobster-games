import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, giveAwards, noTally } from '../src/awards.ts';
import type { Stat } from '../src/awards.ts';
import { Bot } from '../src/bot.ts';
import { third } from '../src/floors.ts';
import { hideIn } from '../src/ghosts.ts';
import type { Ghost } from '../src/ghosts.ts';
import { Match } from '../src/match.ts';
import {
  BOSS_CALM, BOSS_FRIGHT, BOSS_GRIT, BOSS_PAY, BOSS_REACH, DAZE_KEEPS, DAZE_SECONDS, DROP_SECONDS, GHOST_PAY, GHOSTS, LOST_SECONDS, OVER_SECONDS, OVERHEAT_SECONDS,
  ROUNDS, SLAM_WARNING, SPIT_WARNING, WAKE_SECONDS,
} from '../src/tuning.ts';
import { Kid, PEOPLE, run, seeded } from './helpers.ts';

const CREW = ['a', 'b', 'c', 'd'];

/** In play on the third floor, with every ghost hidden for good. */
function upTop(ids: string[], { bots = [], seed = 7 }: { bots?: string[]; seed?: number } = {}) {
  const m = new Match([...ids, ...bots], 'normal', seeded(seed), bots);
  Object.assign(m, { round: ROUNDS, phase: 'lost', phaseEnds: m.now });
  m.tick();
  while (m.phase === 'ready') m.tick();
  m.ghosts.forEach((g, i) => {
    hideIn(m, g, i);
    g.until = Infinity;
  });
  return m;
}
const put = (m: Match, id: string, x: number, z: number, aim = 0) => Object.assign(m.find(id)!, { x, z, yaw: aim, aim });
/** The last of the floor's own ghosts goes in the van. */
function bankTheRest(m: Match) {
  const [last, ...rest] = m.ghosts;
  for (const g of rest) g.mode = 'banked';
  last!.mode = 'trapped';
  const who = m.players[0]!;
  Object.assign(m.traps[0]!, { state: 'full', ghosts: [last], home: false, carrier: who.id });
  put(m, who.id, -2, -21);
  m.use(who.id, 0);
}
/** Up against the boss, who's awake but won't do anything unless a test says so. Everyone's south of him. */
function meet(ids: string[], options: Parameters<typeof upTop>[1] = {}) {
  const m = upTop(ids, options);
  bankTheRest(m);
  run(m, WAKE_SECONDS + 0.1);
  const boss = m.boss!;
  still(boss);
  m.players.forEach((p, i) => put(m, p.id, 5 + i * 1.5, 0));
  return { m, boss };
}
const still = (boss: Ghost) => Object.assign(boss, { x: 6, z: 7, goal: { x: 6.31, z: 7 }, swoopAt: Infinity });
/** These people beam the boss. Their beams never overheat, and he never fights back or drifts off. */
function beam(m: Match, seconds: number, ids: string[]) {
  const boss = m.boss!;
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    if (boss.mode === 'float') still(boss);
    for (const id of ids) {
      const p = m.find(id)!;
      p.heat = 0;
      m.steer(id, 0, 0, Math.atan2(boss.x - p.x, boss.z - p.z), true, 0);
    }
    m.tick();
  }
}
function openTraps(m: Match, ...spots: [number, number][]) {
  spots.forEach(([x, z], i) => Object.assign(m.traps[i]!, { x, z, state: 'open', home: false, carrier: null }));
}
/** Carries one full trap to the van. */
function bankOne(m: Match, id: string) {
  const trap = m.traps.find((t) => t.ghosts.length > 0)!;
  put(m, id, trap.x, trap.z - 1);
  m.use(id, 0);
  assert.equal(trap.carrier, id);
  put(m, id, -2, -21);
  m.use(id, 0);
}

// --- Turning up ---

test('the boss gets up once every other ghost on the third floor is in the van, and calms the meter down first', () => {
  const m = upTop(['a', 'b']);
  assert.equal(m.floor, third);
  assert.equal(m.ghosts.length, GHOSTS.normal[2][1]);
  assert.equal(m.view('a').boss, null);
  m.fright = 80;
  bankTheRest(m);
  assert.equal(m.phase, 'play', 'not over yet');
  assert.ok(m.fright <= BOSS_CALM.normal);
  const view = m.view('a');
  assert.deepEqual(view.boss, { daze: 0, caught: false });
  assert.equal(view.ghosts[0]!.mood, 'wake');
  assert.equal(view.ghostsTotal - view.banked, 1);
  assert.equal(m.floor.roomAt(m.boss!.x, m.boss!.z).id, 'roof');
  run(m, WAKE_SECONDS + 0.1);
  assert.equal(m.view('a').ghosts[0]!.mood, 'float');
  const before = m.fright;
  run(m, 5);
  assert.ok(Math.abs(m.fright - before - BOSS_FRIGHT.normal[1] * 5) < 0.1);
});

test('he only roams the roof, and leaves people alone until they come up', () => {
  const m = upTop(['a']);
  bankTheRest(m);
  run(m, 40);
  assert.equal(m.view('a').food.length + m.view('a').drops.length + m.slams, 0);
  const { x0, x1, z0, z1 } = third.lair!;
  for (let i = 0; i < 400; i++) {
    m.tick();
    const { x, z } = m.boss!;
    assert.ok(x >= x0 && x <= x1 && z >= z0 && z <= z1);
  }
  m.fright = 0;
  put(m, 'a', 6, 1);
  let busy = false;
  for (let i = 0; i < 200; i++) {
    m.tick();
    busy ||= m.view('a').food.length + m.view('a').drops.length > 0;
  }
  assert.ok(busy);
});

// --- His tricks ---

test('he puffs up before he spits, three blobs at the closest person and one at the others', () => {
  const { m, boss } = meet(['a', 'b']);
  put(m, 'a', 6, 1);
  put(m, 'b', 14, 7);
  Object.assign(boss, { mode: 'spit', until: m.now + SPIT_WARNING.normal });
  run(m, SPIT_WARNING.normal - 0.1);
  assert.equal(m.view('a').ghosts[0]!.mood, 'spit');
  assert.equal(m.food.length, 0);
  run(m, 0.2);
  assert.equal(m.food.length, 4);
  assert.ok(m.food.every((f) => f.kind === 'goo'));
  still(boss);
  const { fright } = m;
  run(m, 1.5);
  assert.equal(m.find('a')!.slimes, 1);
  assert.equal(m.find('b')!.slimes, 1);
  assert.ok(m.fright > fright + 2);
  assert.equal(m.plates, 0, 'slime breaks nothing');
});

test('one step to the side dodges the slime', () => {
  const { m, boss } = meet(['a']);
  put(m, 'a', 6, 1);
  Object.assign(boss, { mode: 'spit', until: m.now });
  m.tick();
  still(boss);
  for (let i = 0; i < 5; i++) {
    m.steer('a', 1, 0, 0, false, 0);
    m.tick();
  }
  m.steer('a', 0, 0, 0, false, 0);
  run(m, 2);
  assert.equal(m.find('a')!.slimes, 0);
});

test('a bang on the roof drops furniture on everyone, after its shadow has shown where', () => {
  const { m, boss } = meet(['a', 'b']);
  put(m, 'a', 6, 1);
  put(m, 'b', 12, 1);
  Object.assign(boss, { mode: 'slam', until: m.now + SLAM_WARNING.normal });
  run(m, SLAM_WARNING.normal + 0.05);
  still(boss);
  assert.equal(m.slams, 1);
  const { drops } = m.view('a');
  assert.ok(drops.length >= 2 && drops.every((d) => d.falls > DROP_SECONDS.normal - 0.2));
  assert.deepEqual([drops[0]!.x, drops[0]!.z].map(Math.round), [6, 1]);
  // One of them gets out of the way, and one of them is beaming away.
  const { fright } = m;
  for (let i = 0; i < Math.round(DROP_SECONDS.normal * 20) + 1; i++) {
    m.steer('a', i < 12 ? -1 : 0, 0, 0, false, 0);
    m.steer('b', 0, 0, Math.atan2(boss.x - m.find('b')!.x, boss.z - m.find('b')!.z), true, 0);
    if (i === 20) assert.equal(m.find('b')!.lock, boss);
    m.tick();
  }
  assert.equal(m.find('b')!.bonks, 1);
  assert.equal(m.find('b')!.tally.bonked, 1);
  assert.ok(m.fright > fright);
  assert.ok(Math.hypot(...m.find('b')!.fling) > 1, 'knocked away');
  assert.equal(m.find('a')!.bonks, 0);
  run(m, 1);
  assert.equal(m.view('a').drops.length, 0, 'and it is gone again');
});

// --- Wearing him out ---

test('beams wear him out, faster with more of them, and never drag him or lose him while he is awake', () => {
  const alone = meet(['a']);
  beam(alone.m, 5, ['a']);
  assert.ok(Math.abs(alone.boss.tired - 5 / BOSS_GRIT.normal[0]) < 0.02);
  assert.equal(alone.m.wriggles, 0);
  const { m, boss } = meet(['a', 'b']);
  beam(m, 5, ['a', 'b']);
  assert.ok(Math.abs(boss.tired - 10 / BOSS_GRIT.normal[1]) < 0.03);
  // Letting go doesn't undo it, or send him running.
  for (const p of m.players) m.steer(p.id, 0, 0, 0, false, 0);
  const { tired } = boss;
  run(m, 3);
  assert.equal(boss.tired, tired);
  assert.equal(boss.mode, 'float');
});

test('beams heat up as fast as ever on him, however many there are', () => {
  const { m, boss } = meet(['a', 'b']);
  for (let i = 0; i < 40; i++) {
    still(boss);
    for (const p of m.players) m.steer(p.id, 0, 0, Math.atan2(boss.x - p.x, boss.z - p.z), true, 0);
    m.tick();
  }
  assert.equal(m.holding(boss).length, 2);
  for (const p of m.players) assert.ok(Math.abs(p.heat - 2 / OVERHEAT_SECONDS) < 0.01, `${p.heat}`);
});

test('worn out, he sits in a daze, and gets up again if nobody catches him', () => {
  const { m, boss } = meet(['a']);
  beam(m, BOSS_GRIT.normal[0] + 0.2, ['a']);
  assert.equal(boss.mode, 'dazed');
  assert.ok(m.view('a').boss!.daze > DAZE_SECONDS[0] - 1);
  assert.equal(m.view('a').ghosts[0]!.sleepy, true);
  m.steer('a', 0, 0, 0, false, 0);
  run(m, DAZE_SECONDS[0]);
  assert.equal(m.recoveries, 1);
  assert.equal(m.view('a').boss!.daze, 0);
  assert.equal(boss.sleepy, false);
  assert.ok(Math.abs(boss.tired - DAZE_KEEPS) < 0.01, 'only part of it to do again');
});

test('one beam drags him in his daze, and two drag him faster', () => {
  const dragged = (ids: string[]) => {
    const { m, boss } = meet(ids);
    Object.assign(boss, { mode: 'dazed', sleepy: true, tired: 1, until: Infinity });
    for (const id of ids) put(m, id, 6, 0);
    const from = boss.z;
    beam(m, 1, ids);
    return from - boss.z;
  };
  const [one, two] = [dragged(['a']), dragged(['a', 'b'])];
  assert.ok(one > 0.8 && two > one * 1.5, `${one}, then ${two}`);
});

test('it takes both traps, open and close to him at once, with a beam on him', () => {
  const { m, boss } = meet(['a']);
  Object.assign(boss, { mode: 'dazed', sleepy: true, tired: 1, until: Infinity });
  put(m, 'a', 6, 3);
  openTraps(m, [5, 6]);
  beam(m, 0.3, ['a']);
  assert.equal(boss.mode, 'dazed', 'one is not enough');
  openTraps(m, [5, 6], [6, 6 + BOSS_REACH * 3]);
  beam(m, 0.3, ['a']);
  assert.equal(boss.mode, 'dazed', 'nor is one too far away');
  openTraps(m, [5, 6], [7.5, 7]);
  m.steer('a', 0, 0, Math.PI, false, 0);
  run(m, 0.3);
  assert.equal(boss.mode, 'dazed', 'nor are both, with nobody holding him');
  beam(m, 0.3, ['a']);
  assert.equal(boss.mode, 'trapped');
  assert.deepEqual(m.traps.map((t) => t.state), ['full', 'full']);
  assert.deepEqual(m.view('a').boss, { daze: 0, caught: true });
  const { fright } = m;
  run(m, 20);
  assert.equal(m.fright, fright, 'the hotel is quiet');
  assert.equal(m.breakouts, 0);
});

test('slid into place, both traps open by themselves, and he can be caught in them', () => {
  const { m, boss } = meet(['a']);
  Object.assign(boss, { mode: 'dazed', sleepy: true, tired: 1, until: Infinity });
  for (const [i, x] of [5, 7].entries()) {
    const trap = Object.assign(m.traps[i]!, { state: 'closed', home: false, carrier: 'a' });
    put(m, 'a', x, 2);
    m.use('a', 0);
    run(m, 1.5);
    assert.equal(trap.state, 'open');
  }
  put(m, 'a', 6, 2.5);
  beam(m, 0.3, ['a']);
  assert.equal(boss.mode, 'trapped');
  assert.deepEqual(m.traps.map((t) => t.state), ['full', 'full']);
});

test('awake, he takes no notice of the traps', () => {
  const { m, boss } = meet(['a']);
  openTraps(m, [5, 6], [7.5, 7]);
  beam(m, 1, ['a']);
  assert.equal(boss.mode, 'float');
  assert.ok(m.traps.every((t) => t.state === 'open'));
});

test('both halves of him go to the van, and then the crew has won, been paid and got its awards', () => {
  const { m, boss } = meet(['a', 'b']);
  Object.assign(boss, { mode: 'dazed', sleepy: true, tired: 1, until: Infinity });
  put(m, 'a', 6, 3);
  openTraps(m, [5, 6], [7.5, 7]);
  beam(m, 0.3, ['a']);
  bankOne(m, 'a');
  assert.equal(m.phase, 'play', 'half of him to go');
  assert.equal(m.view('a').ghostsTotal - m.view('a').banked, 1);
  bankOne(m, 'b');
  assert.equal(m.phase, 'over');
  assert.equal(m.won, true);
  assert.deepEqual(m.winners, ['a', 'b']);
  assert.equal(m.pay().ghosts, (m.ghosts.length - 1) * GHOST_PAY + BOSS_PAY);
  assert.deepEqual(m.view('a').awards.map((a) => a.who), ['a', 'b']);
  run(m, OVER_SECONDS + 0.1);
  assert.equal(m.finished, true);
});

// --- Losing to him ---

test('losing to the boss uses up the retry, which starts the third floor again, and losing twice ends the game', () => {
  const { m } = meet(['a', 'b']);
  assert.deepEqual(m.awards, []);
  m.fright = 100;
  m.tick();
  assert.equal(m.view('a').phase, 'lost');
  assert.deepEqual(m.awards, [], 'awards wait for the end');
  run(m, LOST_SECONDS + 0.1);
  assert.equal(m.round, ROUNDS);
  assert.equal(m.view('a').retry, true);
  assert.equal(m.boss, undefined, 'asleep again');
  assert.equal(m.ghosts.length, GHOSTS.normal[2][1]);
  while (m.phase === 'ready') m.tick();
  bankTheRest(m);
  assert.ok(m.boss);
  m.fright = 100;
  m.tick();
  assert.equal(m.phase, 'over');
  assert.equal(m.won, false);
  assert.equal(m.awards.length, 2, 'everyone gets an award, win or lose');
});

test('a crew that just stands about on the roof loses to him', () => {
  const { m, boss } = meet(CREW);
  boss.swoopAt = m.now;
  while (m.phase === 'play' && m.now < 600) m.tick();
  assert.equal(m.phase, 'lost');
  assert.ok(m.players.every((p) => p.bonks + p.slimes > 0));
});

test('when a teammate leaves, the boss is only as tough as the crew that is left', () => {
  const { m, boss } = meet(['a', 'b']);
  m.leave('b');
  assert.equal(boss.kind, 'boss');
  beam(m, BOSS_GRIT.normal[0] + 0.2, ['a']);
  assert.equal(boss.mode, 'dazed');
});

// --- The whole fight, through the controls ---

/** Plays the fight from the van with a scripted crew and bots. Returns how long it took. */
function fight(m: Match): number {
  bankTheRest(m);
  const kids = m.players.filter((p) => !p.bot).map((p, i) => new Kid(p.id, i, PEOPLE));
  const bots = m.players.filter((p) => p.bot).map((p, i) => new Bot(p.id, seeded(40 + i)));
  const from = m.now;
  while (m.phase === 'play' && m.now - from < 300) {
    for (const kid of kids) kid.think(m);
    for (const bot of bots) bot.think(m, bots);
    m.tick();
  }
  return m.now - from;
}
test('one person alone can beat the boss, and so can a crew of 4', () => {
  for (const crew of [1, 4]) {
    let won = 0;
    for (const seed of [3, 14, 25, 36, 47]) {
      const m = upTop(CREW.slice(0, crew), { seed });
      const seconds = fight(m);
      if (!m.won) continue;
      won++;
      assert.ok(seconds > 20 && seconds < 150, `${seconds.toFixed(0)} s for a crew of ${crew}`);
      assert.equal(m.awards.length, crew);
    }
    assert.ok(won >= 4, `a crew of ${crew} won ${won} of 5`);
  }
});

test('one person with bots can beat him, and the bots can manage by themselves', () => {
  for (const bots of [['x'], ['x', 'y', 'z']]) {
    const m = upTop(['a'], { bots });
    fight(m);
    assert.equal(m.won, true, `with ${bots.length} bots`);
  }
  const m = upTop([], { bots: ['x', 'y', 'z'] });
  fight(m);
  assert.equal(m.won, true);
});

// --- Awards ---

const person = (id: string, tally: Partial<Record<Stat, number>> = {}) => ({ id, tally: { ...noTally(), ...tally } });

test('awards go to whoever did the most of each thing', () => {
  const awards = giveAwards([person('a', { vases: 4, slimed: 1 }), person('b', { crossed: 3, vases: 1 }), person('c', { slimed: 9 })], seeded(1));
  assert.deepEqual(awards.map(({ who, id, n }) => [who, id, n]), [['a', 'vases', 4], ['b', 'crossed', 3], ['c', 'slimed', 9]]);
  assert.deepEqual(describe(awards[0]!), { emoji: '🏺', name: 'Most Vases Broken', why: '4 vases' });
});

test('everybody gets one, no two the same, even someone who did nothing at all', () => {
  for (let seed = 1; seed <= 20; seed++) {
    for (const crew of [
      CREW.map((id) => person(id)),
      CREW.map((id) => person(id, { slimed: 2, walked: 100 })),
      [person('a', { vases: 5, slimed: 5, hot: 30, walked: 4000 }), person('b'), person('c', { vases: 1 }), person('d', { walked: 3 })],
      [person('a')],
    ]) {
      const awards = giveAwards(crew, seeded(seed));
      assert.deepEqual(awards.map((a) => a.who), crew.map((p) => p.id));
      assert.equal(new Set(awards.map((a) => a.id)).size, crew.length);
      for (const a of awards) {
        const { emoji, name, why } = describe(a);
        assert.ok(emoji && name && why);
        // Nobody is told they did the most of something when somebody beat them.
        if (a.n > 0) assert.ok(crew.every((p) => p.tally[a.id as Stat] <= a.n));
      }
    }
  }
});

test('what people do is counted against the right name', () => {
  const m = upTop(['a', 'b']);
  const vase = third.fragiles.findIndex((f) => f.kind === 'vase');
  m.smash(vase, [m.find('b')!]);
  assert.equal(m.find('b')!.tally.vases, 1);
  assert.equal(m.find('a')!.tally.vases, 0);
  put(m, 'a', 0, -10);
  put(m, 'b', 1, -10);
  m.slime(m.find('a')!);
  m.use('b', 0);
  assert.equal(m.find('a')!.tally.slimed, 1);
  assert.equal(m.find('b')!.tally.helped, 1);
  for (let i = 0; i < 20; i++) {
    m.steer('b', 0, -1, 0, false, 0);
    m.tick();
  }
  assert.ok(m.find('b')!.tally.walked > 4);
});
