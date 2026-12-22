import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { AWAY, Bot, NOBODY_FREE, PATIENCE } from '../src/bot.ts';
import { first } from '../src/floors.ts';
import type { Ghost } from '../src/ghosts.ts';
import { Match } from '../src/match.ts';
import { stepsTo, walkSteps } from '../src/paths.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { ROUNDS } from '../src/tuning.ts';
import { PEOPLE, playGame, seeded } from './helpers.ts';

function crew(people: string[], bots: string[], seed = 7) {
  const m = new Match([...people, ...bots], 'normal', seeded(seed), bots);
  return { m, bots: bots.map((id, i) => new Bot(id, seeded(seed * 31 + i))) };
}
function playing(people: string[], bots: string[], seed = 7) {
  const made = crew(people, bots, seed);
  while (made.m.phase === 'ready') made.m.tick();
  for (const g of made.m.ghosts) g.until = Infinity;
  return made;
}
function out(m: Match, id: number, x: number, z: number): Ghost {
  const g = m.ghosts[id]!;
  Object.assign(g, { mode: 'float', x, z, goal: { x, z }, until: Infinity, swoopAt: Infinity, slipperyUntil: 0, wriggleAt: Infinity, brushing: -1 });
  return g;
}
/** Plays on, checking every tick, until `until` says so. Returns how many seconds that took. */
function play(m: Match, bots: Bot[], seconds: number, until: () => boolean = () => false, each: () => void = () => {}): number {
  const from = m.now;
  while (m.now - from < seconds && !until()) {
    each();
    for (const bot of bots) bot.think(m, bots);
    m.tick();
  }
  return m.now - from;
}

test('a bot finds a hidden ghost with its scanner and beams it', () => {
  const { m, bots } = playing([], ['x'], 3);
  play(m, bots, 60, () => m.find('x')!.lock !== null);
  assert.ok(m.flushes > 0 && m.find('x')!.lock);
});

test('a bot joins in on a ghost someone is holding, without crossing beams', () => {
  const { m, bots } = playing(['a'], ['x']);
  Object.assign(m.find('a')!, { x: 0, z: -14 });
  Object.assign(m.find('x')!, { x: 4, z: -13 });
  const g = out(m, 0, 0, -8);
  play(m, bots, 4, () => m.holding(g).length === 2, () => m.steer('a', 0, 0, 0, true, 0));
  assert.equal(m.holding(g).length, 2);
  assert.equal(m.blast.n, 0);
});

test('a bot cleans the slime off a teammate', () => {
  const { m, bots } = playing(['a'], ['x']);
  Object.assign(m.find('a')!, { x: 0, z: -14 });
  Object.assign(m.find('x')!, { x: 5, z: -10 });
  m.slime(m.find('a')!);
  play(m, bots, 5, () => m.find('a')!.cleans > 0);
  assert.equal(m.find('a')!.cleans, 1);
});

test('a bot pulls its beam away from one it is crossing, long before most blasts', () => {
  let blasts = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { m, bots } = playing(['a'], ['x'], seed);
    Object.assign(m.find('a')!, { x: -3, z: -14, aim: Math.atan2(6, 6) });
    Object.assign(m.find('x')!, { x: 3, z: -14, aim: Math.atan2(-6, 6) });
    out(m, 0, 3, -8);
    // Already beaming across the person's beam.
    m.find('x')!.lock = out(m, 1, -3, -8);
    m.steer('x', 0, 0, Math.atan2(-6, 6), true, 0);
    play(m, bots, 1.6, () => false, () => m.steer('a', 0, 0, Math.atan2(6, 6), true, 0));
    blasts += m.blast.n;
  }
  assert.ok(blasts <= 6, `${blasts} blasts in 20 tries`);
});

/** A bot holding a ghost beside a shut trap that someone dropped, and a person who does `each` every tick. Returns how long the trap stays shut. */
function untilOpened(each: (m: Match) => void): number {
  const { m, bots } = playing(['a'], ['x', 'y']);
  Object.assign(m.traps[0]!, { x: 0, z: -11, home: false });
  Object.assign(m.find('a')!, { x: 6, z: -14 });
  Object.assign(m.find('x')!, { x: 0, z: -14 });
  Object.assign(m.find('y')!, { x: -2, z: -14 });
  const g = out(m, 0, 0, -9);
  return play(m, bots, 40, () => m.traps[0]!.state !== 'closed', () => {
    g.wriggleAt = Infinity;
    each(m);
  });
}

test('bots leave a trap to someone who is free, for a while', () => {
  const walking = untilOpened((m) => m.steer('a', Math.sin(m.now * 3) * 0.2, 0, 0, false, 0));
  assert.ok(walking >= PATIENCE, `opened after ${walking}`);
});

test('bots see to a trap themselves when nobody is free: slimed, or away', () => {
  const slimed = untilOpened((m) => { m.find('a')!.slimedUntil = m.now + 1; });
  assert.ok(slimed >= NOBODY_FREE && slimed < PATIENCE, `slimed: ${slimed}`);
  const away = untilOpened((m) => { m.find('a')!.activeAt = m.now - AWAY - 1; });
  assert.ok(away >= NOBODY_FREE && away < PATIENCE, `away: ${away}`);
});

test('a bot sets a trap with two presses: it fetches one, slides it near the ghost, and leaves it to open', () => {
  const { m, bots } = playing([], ['x', 'y']);
  Object.assign(m.find('x')!, { x: 0, z: -14 });
  Object.assign(m.find('y')!, { x: -2, z: -14 });
  const g = out(m, 0, 0, -9);
  const done: string[] = [];
  const use = m.use.bind(m);
  m.use = (id, aim) => {
    const before = m.traps.map((t) => t.carrier);
    const { opens, slides } = m;
    use(id, aim);
    if (m.opens > opens) done.push('open');
    else if (m.slides > slides) done.push('slide');
    else if (m.traps.some((t, i) => t.carrier !== before[i])) done.push('pick up');
  };
  play(m, bots, 40, () => m.catches > 0, () => { g.wriggleAt = Infinity; });
  assert.deepEqual(done, ['pick up', 'slide']);
  assert.equal(m.opens, 1);
  assert.equal(m.catches, 1);
});

test('the way to a spot by a wall never ends on the other side of the wall', () => {
  // Just inside the lobby, by the hallway's wall.
  const steps = stepsTo(first, 6.8, -3.7, 2);
  assert.ok(walkSteps({ x: 6.8, z: -2 }, steps) > 5);
  assert.ok(Number.isFinite(walkSteps({ x: 6.8, z: -2 }, steps)));
});

test('one person with bots can win, and the bots hardly ever cross beams', () => {
  for (const count of [1, 2, 3]) {
    let won = 0;
    let blasts = 0;
    let crossing = 0;
    let seconds = 0;
    for (const seed of [77, 154, 231, 308]) {
      const { m, bots } = crew(['a'], ['x', 'y', 'z'].slice(0, count), seed);
      const tick = m.tick.bind(m);
      m.tick = () => {
        tick();
        if (m.phase !== 'play') return;
        seconds += 0.05;
        if (m.view('a').sparks.length > 0) crossing += 0.05;
      };
      playGame(m, PEOPLE, bots);
      assert.equal(m.finished, true, `with ${count} bots, seed ${seed}`);
      won += m.won ? 1 : 0;
      blasts += m.blast.n;
    }
    assert.ok(won >= 3, `won ${won} of 4 with ${count} bots`);
    assert.ok(blasts <= 6, `${blasts} blasts in 4 games with ${count} bots`);
    assert.ok(crossing < seconds * 0.05, `crossing for ${crossing.toFixed(1)} of ${seconds.toFixed(0)} s with ${count} bots`);
  }
});

test('bots carry on and finish the game when the person only watches', () => {
  const { m, bots } = crew(['a'], ['x', 'y', 'z'], 77);
  play(m, bots, 1500, () => m.finished);
  assert.equal(m.finished, true);
  assert.equal(m.round, ROUNDS);
});

test('the server plays for the bots', () => {
  let tick = () => {};
  const ctx = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'bot-1', name: 'Bolt', color: '#0f0', isBot: true }],
    hostId: 'a', testOptions: {}, options: { difficulty: 'normal' },
    sync() {}, after: () => () => {}, every(_ms: number, fn: () => void) { tick = fn; return () => {}; }, finish() {},
  } satisfies GameContext;
  const realNow = performance.now;
  let now = realNow.call(performance);
  performance.now = () => now;
  try {
    const live = game.create(ctx);
    const where = () => (live.view('a') as State).players[1]!;
    const from = where();
    for (let i = 0; i < 200; i++) {
      now += 50;
      tick();
    }
    assert.equal((live.view('a') as State).phase, 'play');
    assert.ok(Math.hypot(where().x - from.x, where().z - from.z) > 3, 'off to look for ghosts');
  } finally {
    performance.now = realNow;
  }
});
