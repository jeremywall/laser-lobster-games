import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, wayRound } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { Person } from '../src/match.ts';
import { EDGE_X, EDGE_Z, PLACE_IDS, places, pushOut } from '../src/places.ts';
import type { PlaceId } from '../src/places.ts';
import { TICK_MS } from '../src/shared.ts';
import type { TimeOfDay } from '../src/shared.ts';
import { gapTo, inShade, playerShadow } from '../src/sun.ts';
import { CLOUD_LASTS, FIRST_READY_SECONDS, FOOT_REACH, ROUND_SECONDS, SHADE_SECONDS } from '../src/tuning.ts';

const DT = TICK_MS / 1000;
/** The same "random" numbers every run. */
function dice(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
function run(match: Match, bots: Bot[], seconds: number, each?: () => void) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    for (const bot of bots) bot.think(match);
    match.madeAt += TICK_MS;
    match.tick();
    each?.();
  }
}
/** In play, with no power-ups or clouds, in the park unless told otherwise. At sunset (unless told otherwise), so shadows are long and point left. */
function playing(ids: string[], time: TimeOfDay = 'sunset', seed = 1, place: PlaceId = 'park') {
  const match = new Match(ids, { time, place, random: dice(seed) });
  run(match, [], FIRST_READY_SECONDS);
  match.clouds = [];
  match.nextPowerAt = Infinity;
  return match;
}
const put = (match: Match, id: string, x: number, z: number) => Object.assign(match.find(id)!, { x, z, past: [] });

test('a bot runs to a shadow and stomps on it', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const match = playing(['bot', 'b'], 'sunset', seed);
    put(match, 'b', 6, 8);
    put(match, 'bot', -8, -2);
    run(match, [new Bot('bot', dice(seed))], 8);
    assert.ok(match.find('bot')!.score >= 1, `seed ${seed}`);
  }
});

test('a bot goes round the wall and the playhouse to get to a shadow', () => {
  // Straight through the wall, and from one side of the playhouse to the other.
  for (const [from, to] of [[{ x: 1.8, z: 3.3 }, { x: 9.5, z: 3.3 }], [{ x: -9.5, z: -8.5 }, { x: 2, z: -8.5 }], [{ x: 2, z: -8.5 }, { x: -9, z: -8.5 }]] as const) {
    const match = playing(['bot', 'b']);
    put(match, 'bot', from.x, from.z);
    put(match, 'b', to.x, to.z);
    run(match, [new Bot('bot', dice(4))], 10);
    assert.ok(match.find('bot')!.score >= 1, `${from.x} to ${to.x}`);
  }
  assert.deepEqual(wayRound({ x: 0, z: 0 }, { x: -2, z: 3 }, places.park), { x: -2, z: 3 }, 'straight there when nothing’s in the way');
});

test('minding its shadow gets a bot stomped far less', () => {
  const stomped = (careful: boolean) => {
    let count = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const ids = ['a', 'b', 'c', 'd'];
      const match = playing(ids, 'normal', seed);
      const bots = ids.map((id, i) => new Bot(id, dice(seed * 10 + i)));
      // One bot always minds its shadow, or never does.
      Object.defineProperty(bots[0], 'careful', { get: () => careful, set() {} });
      run(match, bots, ROUND_SECONDS - 1);
      count += match.find('a')!.stomped;
    }
    return count;
  };
  const [careful, careless] = [stomped(true), stomped(false)];
  assert.ok(careful < careless * 0.6, `${careful} and ${careless}`);
});

test('a careful bot turns its shadow away from someone right by it', () => {
  const match = playing(['bot', 'b']);
  put(match, 'bot', 0, 8);
  // Just off the tip of its shadow.
  put(match, 'b', -5.3, 8);
  const bot = new Bot('bot', () => 0.9);
  const gap = () => gapTo(playerShadow(match.find('bot')!, match.sun), match.find('b')!) - FOOT_REACH;
  const before = gap();
  run(match, [bot], 0.6);
  assert.ok(gap() > before + 0.5, `${before} to ${gap()}`);
});

test('bots use shade for a moment, but don’t live in it', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const match = playing(ids, 'normal', 7);
  const bots = ids.map((id, i) => new Bot(id, dice(i + 1)));
  let shaded = 0;
  let glowing = 0;
  let ticks = 0;
  run(match, bots, ROUND_SECONDS - 1, () => {
    for (const p of match.players) {
      ticks++;
      if (!inShade(match.shade, p)) continue;
      shaded++;
      if (p.usedUp) glowing++;
      assert.ok(p.shade <= SHADE_SECONDS);
    }
  });
  assert.ok(shaded > ticks * 0.05 && shaded < ticks * 0.6, `${shaded} of ${ticks}`);
  assert.ok(glowing < ticks * 0.15, `${glowing} of ${ticks} glowing`);
});

test('bots fetch power-ups', () => {
  let taken = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const match = playing(['bot', 'b'], 'sunset', seed);
    put(match, 'bot', -7, 2);
    put(match, 'b', 11, -3);
    match.powerUp = { kind: 'shoes', x: -11.2, z: 8 };
    run(match, [new Bot('bot', dice(seed))], 5);
    if (match.find('bot')!.power) taken++;
  }
  assert.ok(taken >= 3, `${taken} of 10`);
});

test('bots land plenty of stomps, miss some, never freeze, and can be beaten', () => {
  let stomps = 0;
  let hits = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const ids = ['a', 'b', 'c'];
    const match = playing(ids, 'normal', seed);
    const bots = ids.map((id, i) => new Bot(id, dice(seed * 10 + i)));
    run(match, bots, ROUND_SECONDS - 1);
    for (const p of match.players) {
      assert.ok(p.score >= 3, `${p.score} in a round`);
      stomps += p.stomps;
      hits += p.score;
    }
  }
  assert.ok(hits / stomps > 0.2 && hits / stomps < 0.8, `${hits} of ${stomps}`);
  // Nobody's screen is instant: a bot doesn't stomp the moment it's on a shadow.
  const match = playing(['bot', 'b']);
  put(match, 'b', 0, 8);
  put(match, 'bot', -3, 8);
  run(match, [new Bot('bot', dice(1))], 0.2);
  assert.equal(match.find('bot')!.landsAt, null);
});

test('bots stand still outside play, and there’s no harm in one that’s gone', () => {
  const match = new Match(['a', 'b', 'c'], { time: 'sunset', random: dice(1) });
  const bots = ['a', 'b', 'c'].map((id) => new Bot(id, dice(2)));
  const before = match.players.map(({ x, z }) => ({ x, z }));
  run(match, bots, FIRST_READY_SECONDS - 1);
  assert.deepEqual(match.players.map(({ x, z }) => ({ x, z })), before);
  run(match, bots, 3);
  match.leave('b');
  run(match, bots, 3);
  assert.equal(match.phase, 'play');
});

test('the way round never leads into something solid', () => {
  const random = dice(9);
  for (const id of PLACE_IDS) {
    for (let i = 0; i < 2000; i++) {
      const spot = () => {
        const s = { x: (random() - 0.5) * EDGE_X * 2, z: (random() - 0.5) * EDGE_Z * 2 };
        pushOut(s, places[id]);
        return s;
      };
      const next = wayRound(spot(), spot(), places[id]);
      const clear = { ...next };
      pushOut(clear, places[id]);
      assert.ok(Math.hypot(clear.x - next.x, clear.z - next.z) < 1e-6, `${id} ${next.x}, ${next.z}`);
    }
  }
});

test('bots can get from anywhere to anywhere in every place', () => {
  const random = dice(5);
  for (const id of PLACE_IDS) {
    for (let i = 0; i < 150; i++) {
      const match = playing(['bot', 'b'], 'noon', i + 1, id);
      const spot = () => ({ x: (random() - 0.5) * EDGE_X * 2, z: (random() - 0.5) * EDGE_Z * 2 });
      const [from, to] = [spot(), spot()];
      for (const s of [from, to]) pushOut(s, places[id]);
      put(match, 'bot', from.x, from.z);
      put(match, 'b', to.x, to.z);
      // At noon a careful bot may circle someone for a while, so it's getting there that counts.
      let nearest = Infinity;
      run(match, [new Bot('bot', dice(i + 1))], 14, () => {
        const [bot, b] = match.players as [Person, Person];
        nearest = Math.min(nearest, Math.hypot(bot.x - b.x, bot.z - b.z));
      });
      assert.ok(nearest < 4, `${id}: ${from.x}, ${from.z} to ${to.x}, ${to.z}`);
    }
  }
});

test('bots don’t stomp under a cloud, and carry on after it', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const match = playing(ids, 'normal', 3);
  const bots = ids.map((id, i) => new Bot(id, dice(i + 1)));
  match.clouds = [match.now + 5];
  const total = () => match.players.reduce((sum, p) => sum + p.stomps, 0);
  // A press just before the cloud can still land just after.
  run(match, bots, 5 + 1);
  const before = total();
  run(match, bots, CLOUD_LASTS - 1.1);
  assert.equal(total(), before);
  run(match, bots, 10);
  assert.ok(total() > before);
});
